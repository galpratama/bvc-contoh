import Anthropic, { APIError } from "@anthropic-ai/sdk";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BATAS_JAWABAN, DAFTAR_POSISI, panjangJawaban } from "@/lib/interview";
import { AiGagal, buatPertanyaanPertama, nilaiJawaban, type RiwayatJawaban } from "@/lib/interview-ai";

// POST /api/interview
//   { aksi: "mulai", posisi }              -> pertanyaan 1
//   { aksi: "jawab", session_id, jawaban } -> feedback + pertanyaan berikut, atau ringkasan di jawaban ke-5
//
// User diverifikasi dari cookie sesi (publishable key). Penulisan ke DB memakai
// secret key karena RLS hanya mengizinkan user membaca; user_id selalu diambil
// dari sesi login, tidak pernah dari body.
// Kuota belum dicek di sini (tahap berikutnya, lihat PLAN.md).

const Body = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("mulai"), posisi: z.enum(DAFTAR_POSISI) }),
  z.object({ aksi: z.literal("jawab"), session_id: z.uuid(), jawaban: z.string() }),
]);

function balas(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

function gagalAi(e: unknown) {
  if (e instanceof AiGagal) {
    console.error("[interview] AI gagal:", e.message);
  } else if (e instanceof APIError) {
    console.error("[interview] Claude API error:", e.status, e.message);
  } else {
    console.error("[interview] error tak terduga:", e);
  }
  return balas(502, { kode: "AI_GAGAL", error: "AI sedang tidak bisa menjawab. Coba lagi sebentar." });
}

export async function POST(request: Request) {
  // 1. Wajib login.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return balas(401, { kode: "BELUM_LOGIN", error: "Silakan login dulu." });

  // 2. Validasi body.
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return balas(400, { kode: "BODY_TIDAK_VALID", error: "Body harus JSON." });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return balas(400, { kode: "BODY_TIDAK_VALID", error: "Permintaan tidak valid." });
  }
  const body = parsed.data;

  if (body.aksi === "jawab") {
    const jawaban = body.jawaban.trim();
    if (!jawaban) return balas(400, { kode: "JAWABAN_KOSONG", error: "Jawaban tidak boleh kosong." });
    if (panjangJawaban(jawaban) > BATAS_JAWABAN) {
      return balas(400, {
        kode: "JAWABAN_TERLALU_PANJANG",
        error: `Jawaban maksimal ${BATAS_JAWABAN.toLocaleString("id-ID")} karakter.`,
      });
    }
    body.jawaban = jawaban;
  }

  // 3. Konfigurasi AI. Key hanya dibaca di sini (server).
  const apiKey = process.env.ANTHROPIC_API_KEY;
  const model = process.env.ANTHROPIC_MODEL;
  if (!apiKey || !model) {
    console.error("[interview] ANTHROPIC_API_KEY atau ANTHROPIC_MODEL belum diisi");
    return balas(500, { kode: "KONFIGURASI", error: "Server belum dikonfigurasi." });
  }
  const ai = { client: new Anthropic({ apiKey, maxRetries: 1, timeout: 60_000 }), model };
  const db = createAdminClient();

  // ---------------------------------------------------------------- mulai
  if (body.aksi === "mulai") {
    const { data: sesi, error } = await db
      .from("sessions")
      .insert({ user_id: userId, posisi: body.posisi })
      .select("id")
      .single();
    if (error || !sesi) {
      console.error("[interview] gagal membuat sesi:", error);
      return balas(500, { kode: "DB", error: "Gagal membuat sesi." });
    }

    let pertanyaan: string;
    try {
      pertanyaan = await buatPertanyaanPertama(ai, body.posisi);
    } catch (e) {
      await db.from("sessions").delete().eq("id", sesi.id);
      return gagalAi(e);
    }

    const { error: errUpdate } = await db
      .from("sessions")
      .update({ pertanyaan_aktif: pertanyaan })
      .eq("id", sesi.id);
    if (errUpdate) {
      console.error("[interview] gagal menyimpan pertanyaan:", errUpdate);
      return balas(500, { kode: "DB", error: "Gagal menyimpan pertanyaan." });
    }

    return balas(200, { session_id: sesi.id, nomor: 1, pertanyaan, selesai: false });
  }

  // ---------------------------------------------------------------- jawab
  const { data: sesi, error: errSesi } = await db
    .from("sessions")
    .select("id, posisi, status, nomor_aktif, pertanyaan_aktif")
    .eq("id", body.session_id)
    .eq("user_id", userId)
    .maybeSingle();
  if (errSesi) {
    console.error("[interview] gagal membaca sesi:", errSesi);
    return balas(500, { kode: "DB", error: "Gagal membaca sesi." });
  }
  if (!sesi) return balas(404, { kode: "SESI_TIDAK_ADA", error: "Sesi tidak ditemukan." });
  if (sesi.status !== "berjalan" || !sesi.pertanyaan_aktif) {
    return balas(409, { kode: "SESI_SELESAI", error: "Sesi ini sudah selesai." });
  }

  const nomor: number = sesi.nomor_aktif;
  const pertanyaan: string = sesi.pertanyaan_aktif;

  const { data: riwayat, error: errRiwayat } = await db
    .from("answers")
    .select("nomor, pertanyaan, jawaban, feedback")
    .eq("session_id", sesi.id)
    .order("nomor", { ascending: true });
  if (errRiwayat) {
    console.error("[interview] gagal membaca riwayat:", errRiwayat);
    return balas(500, { kode: "DB", error: "Gagal membaca riwayat." });
  }

  // Simpan jawaban dulu: unique(session_id, nomor) mencegah submit ganda memanggil AI dua kali.
  const { data: answer, error: errInsert } = await db
    .from("answers")
    .insert({ session_id: sesi.id, user_id: userId, nomor, pertanyaan, jawaban: body.jawaban })
    .select("id")
    .single();
  if (errInsert || !answer) {
    if (errInsert?.code === "23505") {
      return balas(409, { kode: "SUDAH_DIJAWAB", error: "Pertanyaan ini sudah dijawab." });
    }
    console.error("[interview] gagal menyimpan jawaban:", errInsert);
    return balas(500, { kode: "DB", error: "Gagal menyimpan jawaban." });
  }

  let hasil;
  try {
    hasil = await nilaiJawaban(ai, {
      posisi: sesi.posisi,
      nomor,
      pertanyaan,
      jawaban: body.jawaban,
      riwayat: (riwayat ?? []) as RiwayatJawaban[],
    });
  } catch (e) {
    // Hapus jawaban supaya user bisa mengirim ulang.
    await db.from("answers").delete().eq("id", answer.id);
    return gagalAi(e);
  }

  await db.from("answers").update({ feedback: hasil.feedback }).eq("id", answer.id);

  if (!hasil.selesai) {
    await db
      .from("sessions")
      .update({ nomor_aktif: nomor + 1, pertanyaan_aktif: hasil.pertanyaanBerikut })
      .eq("id", sesi.id)
      .eq("nomor_aktif", nomor);
    return balas(200, {
      session_id: sesi.id,
      nomor_dijawab: nomor,
      feedback: hasil.feedback,
      nomor: nomor + 1,
      pertanyaan: hasil.pertanyaanBerikut,
      selesai: false,
    });
  }

  const ringkasan = hasil.ringkasan;
  await db
    .from("sessions")
    .update({ status: "selesai", pertanyaan_aktif: null, ringkasan })
    .eq("id", sesi.id)
    .eq("nomor_aktif", nomor);

  return balas(200, {
    session_id: sesi.id,
    nomor_dijawab: nomor,
    feedback: hasil.feedback,
    ringkasan,
    selesai: true,
  });
}
