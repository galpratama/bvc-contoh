import Anthropic, { APIError } from "@anthropic-ai/sdk";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { BATAS_JAWABAN, DAFTAR_POSISI, panjangJawaban } from "@/lib/interview";
import { AiGagal, buatPertanyaanPertama, nilaiJawaban, type RiwayatJawaban } from "@/lib/interview-ai";
import { kembalikanJatah, pakaiJatah } from "@/lib/jatah";

// POST /api/interview
//   { aksi: "mulai", posisi }              -> cek kuota, lalu pertanyaan 1
//   { aksi: "jawab", session_id, nomor, jawaban } -> feedback + pertanyaan berikut, atau ringkasan di jawaban ke-5
//
// User diverifikasi dari cookie sesi (publishable key). Penulisan ke DB memakai
// secret key karena RLS hanya mengizinkan user membaca; user_id selalu diambil
// dari sesi login, tidak pernah dari body.
// Kuota dipotong sekali per sesi, saat "mulai", sebelum AI dipanggil (src/lib/jatah.ts).
// Di dalam sesi, klaim_jawaban (0003_klaim_jawaban.sql) mengizinkan satu panggilan AI per nomor.

const Body = z.discriminatedUnion("aksi", [
  z.object({ aksi: z.literal("mulai"), posisi: z.enum(DAFTAR_POSISI) }),
  z.object({ aksi: z.literal("jawab"), session_id: z.uuid(), nomor: z.int(), jawaban: z.string() }),
]);

function balas(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

/** Pesan API saat batas belanja bulanan / saldo Console habis (menurut dokumentasi Console). */
const POLA_PESAN_BATAS_BELANJA = /usage limits?|credit balance/i;

/**
 * Error karena batas belanja bulanan atau saldo Console habis.
 *
 * Bentuk utama (dokumentasi Console): HTTP 400, tipe `invalid_request_error`, dan pesan
 * menyebut "usage limits" atau "credit balance". 400 lain (mis. parameter salah) BUKAN
 * batas belanja, jadi pesannya wajib cocok.
 *
 * Cadangan: sinyal terstruktur yang dikenal SDK (status 402, tipe `billing_error`,
 * error_code berisi "spend_limit").
 */
function kenaBatasBelanja(e: unknown): boolean {
  if (!(e instanceof APIError)) return false;

  if (e.status === 400) {
    return (
      e.type === "invalid_request_error" &&
      POLA_PESAN_BATAS_BELANJA.test(e.apiMessage ?? e.message)
    );
  }

  return (
    e.status === 402 || e.type === "billing_error" || (e.errorCode ?? "").includes("spend_limit")
  );
}

function gagalAi(e: unknown) {
  if (kenaBatasBelanja(e)) {
    const err = e as APIError;
    console.error("[interview] BATAS BELANJA Claude tercapai:", err.status, err.type, err.errorCode);
    return balas(503, {
      kode: "AI_BATAS_BELANJA",
      error:
        "Layanan AI LatihIn sedang istirahat karena batas pemakaian bulanan tercapai. " +
        "Kuotamu tidak terpakai untuk permintaan ini. Coba lagi nanti, ya.",
    });
  }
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

    // Kuota dicek SEBELUM memanggil AI. Baris sesi dibuat dulu karena
    // pemakaian.session_id adalah foreign key ke sessions.
    const batalkanSesi = async () => {
      await kembalikanJatah(db, sesi.id);
      await db.from("sessions").delete().eq("id", sesi.id);
    };

    let jatah;
    try {
      jatah = await pakaiJatah(db, userId, sesi.id);
    } catch (e) {
      console.error("[interview] gagal mengecek kuota:", e);
      await batalkanSesi();
      return balas(500, { kode: "DB", error: "Gagal mengecek kuota." });
    }
    if (!jatah.ok) {
      await db.from("sessions").delete().eq("id", sesi.id);
      return balas(402, { kode: "KUOTA_HABIS", error: "Kuota hari ini habis" });
    }

    let pertanyaan: string;
    try {
      pertanyaan = await buatPertanyaanPertama(ai, body.posisi);
    } catch (e) {
      await batalkanSesi();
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

  const nomor = body.nomor;
  const pertanyaan: string = sesi.pertanyaan_aktif;

  const { data: klaim, error: errKlaim } = await db.rpc("klaim_jawaban", {
    p_user: userId,
    p_session: sesi.id,
    p_nomor: nomor,
    p_jawaban: body.jawaban,
  });
  if (errKlaim) {
    console.error("[interview] gagal mengklaim jawaban:", errKlaim);
    return balas(500, { kode: "DB", error: "Gagal menyimpan jawaban." });
  }
  if (klaim === "tidak_ada") {
    return balas(404, { kode: "SESI_TIDAK_ADA", error: "Sesi tidak ditemukan." });
  }
  if (klaim === "percobaan_habis") {
    return balas(429, {
      kode: "PERCOBAAN_HABIS",
      error: "AI sudah tiga kali gagal menilai jawaban ini. Mulai sesi baru, ya.",
    });
  }
  if (klaim !== "boleh") {
    return balas(409, { kode: "SUDAH_DIJAWAB", error: "Pertanyaan ini sudah dijawab." });
  }

  const ubahJawaban = (isi: { status: "selesai" | "gagal"; feedback?: string }) =>
    db.from("answers").update(isi).eq("session_id", sesi.id).eq("nomor", nomor).eq("status", "diproses");

  let hasil;
  try {
    const { data: riwayat, error: errRiwayat } = await db
      .from("answers")
      .select("nomor, pertanyaan, jawaban, feedback")
      .eq("session_id", sesi.id)
      .eq("status", "selesai")
      .order("nomor", { ascending: true });
    if (errRiwayat) throw new Error(`Gagal membaca riwayat: ${errRiwayat.message}`);

    hasil = await nilaiJawaban(ai, {
      posisi: sesi.posisi,
      nomor,
      pertanyaan,
      jawaban: body.jawaban,
      riwayat: (riwayat ?? []) as RiwayatJawaban[],
    });
  } catch (e) {
    await ubahJawaban({ status: "gagal" });
    return gagalAi(e);
  }

  await ubahJawaban({ status: "selesai", feedback: hasil.feedback });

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
