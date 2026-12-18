import { timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MAYAR_SANDBOX_URL,
  MayarGagal,
  ambilInvoice,
  eventWebhook,
  kandidatTransactionId,
} from "@/lib/mayar";

// POST /api/mayar/webhook?token=...
//
// Webhook Mayar TIDAK punya signature, jadi isi payload tidak dipercaya:
// 1. (opsional) ?token= harus sama dengan MAYAR_WEBHOOK_TOKEN.
// 2. transactionId dari payload hanya dipakai untuk MENCARI baris payments milik kita.
//    Tidak ketemu -> ditolak.
// 3. Status selalu dicek ulang ke API Mayar (GET /invoices/{id}) memakai invoice id
//    yang kita simpan sendiri, bukan dari payload.
// 4. payments ditandai lunas hanya kalau Mayar bilang "paid" dan nominal cocok.
//    Update bersyarat status='menunggu' -> webhook dobel tidak menambah sesi dua kali
//    (sisa paket = 20 x jumlah payments lunas, lihat src/lib/jatah.ts).
//
// Tidak ada sesi user di sini: penulisan memakai client admin (SUPABASE_SECRET_KEY).
// Asumsi bentuk payload dicatat di README.md bagian "Webhook Mayar".

const EVENT_PEMBAYARAN = "payment.received";

function balas(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

function log(...args: unknown[]) {
  console.log("[mayar/webhook]", ...args);
}

/** Perbandingan token dengan waktu konstan (panjang boleh bocor, isi tidak). */
function tokenCocok(diterima: string | null, harapan: string): boolean {
  if (!diterima) return false;
  const a = Buffer.from(diterima);
  const b = Buffer.from(harapan);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(request: Request) {
  // 1. Token rahasia (opsional, aktif kalau MAYAR_WEBHOOK_TOKEN diisi).
  const tokenServer = process.env.MAYAR_WEBHOOK_TOKEN;
  if (tokenServer) {
    if (!tokenCocok(new URL(request.url).searchParams.get("token"), tokenServer)) {
      log("ditolak: token salah atau tidak ada");
      return balas(401, { kode: "TOKEN_SALAH" });
    }
  } else {
    log("PERINGATAN: MAYAR_WEBHOOK_TOKEN belum diisi, webhook diterima tanpa token");
  }

  // 2. Payload.
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return balas(400, { kode: "BODY_TIDAK_VALID" });
  }

  const event = eventWebhook(payload);
  if (event && event !== EVENT_PEMBAYARAN) {
    log(`event ${event} diabaikan`);
    return balas(200, { hasil: "diabaikan" });
  }

  const kandidat = kandidatTransactionId(payload);
  if (kandidat.length === 0) {
    log("ditolak: payload tanpa transactionId");
    return balas(400, { kode: "TANPA_TRANSACTION_ID" });
  }

  // 3. Cocokkan dengan payments milik kita.
  let db;
  try {
    db = createAdminClient();
  } catch (e) {
    log("konfigurasi Supabase belum lengkap:", (e as Error).message);
    return balas(500, { kode: "KONFIGURASI" });
  }
  const { data: rows, error: errCari } = await db
    .from("payments")
    .select("id, user_id, harga, status, mayar_invoice_id, mayar_transaction_id")
    .in("mayar_transaction_id", kandidat);
  if (errCari) {
    log("gagal membaca payments:", errCari.message);
    return balas(500, { kode: "DB" });
  }
  const payment = rows?.[0];
  if (!payment) {
    log("ditolak: transactionId tidak dikenal", kandidat.join(","));
    return balas(404, { kode: "TRANSAKSI_TIDAK_DIKENAL" });
  }

  if (payment.status === "lunas") {
    log(`payment ${payment.id} sudah lunas, tidak ada perubahan`);
    return balas(200, { hasil: "sudah_lunas" });
  }

  // 4. Cek ulang ke API Mayar dengan MAYAR_API_KEY (dibaca hanya di sini, tidak pernah di-log).
  const apiKey = process.env.MAYAR_API_KEY;
  if (!apiKey) {
    log("MAYAR_API_KEY belum diisi, tidak bisa memverifikasi");
    return balas(500, { kode: "KONFIGURASI" });
  }
  const baseUrl = process.env.MAYAR_BASE_URL || MAYAR_SANDBOX_URL;

  let detail;
  try {
    detail = await ambilInvoice({ apiKey, baseUrl }, payment.mayar_invoice_id);
  } catch (e) {
    log("gagal cek ke API Mayar:", e instanceof MayarGagal ? e.message : String(e));
    // 502 supaya Mayar mengirim ulang webhook nanti.
    return balas(502, { kode: "MAYAR_GAGAL" });
  }
  log(`status dicek ke API Mayar: ${detail.status}`);

  const status = detail.status.toLowerCase();

  if (status === "paid") {
    if (detail.amount !== payment.harga) {
      log(`TIDAK diaktifkan: nominal ${detail.amount} != harga ${payment.harga} (payment ${payment.id})`);
      return balas(200, { hasil: "nominal_tidak_cocok" });
    }
    // Idempoten: hanya baris 'menunggu' yang berubah. Webhook dobel/paralel -> 0 baris.
    const { data: berubah, error } = await db
      .from("payments")
      .update({ status: "lunas", lunas_at: new Date().toISOString() })
      .eq("id", payment.id)
      .eq("status", "menunggu")
      .select("id");
    if (error) {
      log("gagal menandai lunas:", error.message);
      return balas(500, { kode: "DB" });
    }
    if (!berubah || berubah.length === 0) {
      log(`payment ${payment.id} sudah diproses sebelumnya`);
      return balas(200, { hasil: "sudah_lunas" });
    }
    log(`payment ${payment.id} LUNAS, paket 20 sesi aktif untuk user ${payment.user_id}`);
    return balas(200, { hasil: "lunas" });
  }

  if (status === "closed" || status === "expired") {
    await db
      .from("payments")
      .update({ status: "kedaluwarsa" })
      .eq("id", payment.id)
      .eq("status", "menunggu");
    return balas(200, { hasil: "kedaluwarsa" });
  }

  return balas(200, { hasil: "belum_lunas" });
}
