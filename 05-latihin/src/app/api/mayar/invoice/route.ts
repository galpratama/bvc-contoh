import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { MAYAR_SANDBOX_URL, MayarGagal, buatInvoice } from "@/lib/mayar";
import { NAMA_PAKET, normalisasiNomorHp } from "@/lib/paket";

// POST /api/mayar/invoice  { nama, mobile }  ->  { link }
//
// Membuat invoice Mayar per user (API Create Invoice, bukan payment link produk),
// lalu mencatat payments berstatus 'menunggu'. Paket BELUM aktif di sini: status
// lunas hanya diset setelah server mengecek ulang ke API Mayar (webhook / cek).
//
// - Email diambil dari akun yang login, bukan dari body.
// - Harga diambil dari env PAKET_HARGA, tidak pernah dari client.
// - MAYAR_API_KEY hanya dibaca di file ini (server).

const Body = z.object({
  nama: z.string().trim().min(1).max(100),
  mobile: z.string().max(30),
});

function balas(status: number, body: Record<string, unknown>) {
  return Response.json(body, { status });
}

export async function POST(request: Request) {
  // 1. Wajib login.
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  const userId = auth?.claims?.sub;
  if (!userId) return balas(401, { kode: "BELUM_LOGIN", error: "Silakan login dulu." });

  const email = typeof auth.claims.email === "string" ? auth.claims.email : "";
  if (!email) {
    return balas(400, { kode: "EMAIL_KOSONG", error: "Akunmu belum punya email." });
  }

  // 2. Validasi body.
  let json: unknown;
  try {
    json = await request.json();
  } catch {
    return balas(400, { kode: "BODY_TIDAK_VALID", error: "Body harus JSON." });
  }
  const parsed = Body.safeParse(json);
  if (!parsed.success) {
    return balas(400, { kode: "BODY_TIDAK_VALID", error: "Nama wajib diisi." });
  }
  const mobile = normalisasiNomorHp(parsed.data.mobile);
  if (!mobile) {
    return balas(400, {
      kode: "NOMOR_HP_TIDAK_VALID",
      error: "Nomor HP tidak valid. Contoh: 081234567890.",
    });
  }

  // 3. Konfigurasi server.
  const apiKey = process.env.MAYAR_API_KEY;
  const baseUrl = process.env.MAYAR_BASE_URL || MAYAR_SANDBOX_URL;
  const harga = Number(process.env.PAKET_HARGA);
  if (!apiKey || !Number.isInteger(harga) || harga <= 0) {
    console.error("[mayar/invoice] MAYAR_API_KEY atau PAKET_HARGA belum diisi dengan benar");
    return balas(500, { kode: "KONFIGURASI", error: "Pembayaran belum dikonfigurasi." });
  }

  // 4. Buat invoice di Mayar.
  let invoice;
  try {
    invoice = await buatInvoice(
      { apiKey, baseUrl },
      { nama: parsed.data.nama, email, mobile, harga, deskripsi: NAMA_PAKET },
    );
  } catch (e) {
    const err = e instanceof MayarGagal ? e.message : String(e);
    console.error("[mayar/invoice] gagal membuat invoice:", err);
    return balas(502, {
      kode: "MAYAR_GAGAL",
      error: "Gagal membuat tagihan pembayaran. Coba lagi sebentar.",
    });
  }

  // 5. Catat payments 'menunggu' (user_id dari sesi login).
  const { error } = await createAdminClient().from("payments").insert({
    user_id: userId,
    harga,
    mayar_invoice_id: invoice.id,
    mayar_transaction_id: invoice.transactionId,
    link: invoice.link,
    status: "menunggu",
  });
  if (error) {
    // Invoice di Mayar kedaluwarsa sendiri (24 jam); jangan arahkan user ke tagihan yang tidak tercatat.
    console.error("[mayar/invoice] gagal menyimpan payments untuk invoice", invoice.id, error);
    return balas(500, { kode: "DB", error: "Gagal menyimpan tagihan. Coba lagi." });
  }

  return balas(200, { link: invoice.link });
}
