import "server-only";
import { z } from "zod";

// Klien Mayar API V2 (docs.mayar.id/api-reference-v2).
// API key TIDAK dibaca di sini: route handler membaca MAYAR_API_KEY lalu mengopernya.

export const MAYAR_SANDBOX_URL = "https://api.mayar.io/hl/v2";

export class MayarGagal extends Error {
  constructor(
    message: string,
    public status: number | null = null,
  ) {
    super(message);
  }
}

export type KonfigMayar = { apiKey: string; baseUrl: string };

export type InputInvoice = {
  nama: string;
  email: string;
  mobile: string;
  harga: number;
  deskripsi: string;
  berlakuJam?: number;
};

// Respons Create Invoice: { statusCode, messages, data: { id, transactionId, link, expiredAt, ... } }
const ResponsCreate = z.object({
  data: z.object({
    id: z.string().min(1),
    transactionId: z.string().min(1),
    link: z.url({ protocol: /^https$/ }),
  }),
});

export type Invoice = z.infer<typeof ResponsCreate>["data"];

function headerAuth(konfig: KonfigMayar) {
  return { Authorization: `Bearer ${konfig.apiKey}`, Accept: "application/json" };
}

function urlApi(konfig: KonfigMayar, path: string) {
  return `${konfig.baseUrl.replace(/\/+$/, "")}${path}`;
}

/** POST {baseUrl}/invoices/create. Melempar MayarGagal kalau jaringan/HTTP/bentuk respons gagal. */
export async function buatInvoice(konfig: KonfigMayar, input: InputInvoice): Promise<Invoice> {
  const expiredAt = new Date(Date.now() + (input.berlakuJam ?? 24) * 60 * 60 * 1000).toISOString();

  let res: Response;
  try {
    res = await fetch(urlApi(konfig, "/invoices/create"), {
      method: "POST",
      headers: { ...headerAuth(konfig), "Content-Type": "application/json" },
      body: JSON.stringify({
        name: input.nama,
        email: input.email,
        mobile: input.mobile,
        description: input.deskripsi,
        expiredAt,
        items: [{ quantity: 1, rate: input.harga, description: input.deskripsi }],
      }),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new MayarGagal(`Tidak bisa menghubungi Mayar: ${(e as Error).message}`);
  }

  const teks = await res.text();
  if (!res.ok) {
    throw new MayarGagal(`Mayar membalas HTTP ${res.status}: ${teks.slice(0, 300)}`, res.status);
  }

  let json: unknown;
  try {
    json = JSON.parse(teks);
  } catch {
    throw new MayarGagal("Respons Mayar bukan JSON", res.status);
  }

  const parsed = ResponsCreate.safeParse(json);
  if (!parsed.success) {
    throw new MayarGagal("Respons Mayar tidak memuat data.id/transactionId/link yang valid", res.status);
  }
  return parsed.data.data;
}

// ------------------------------------------------------------------ webhook

function teks(v: unknown): string | null {
  if (typeof v === "string" && v.trim()) return v.trim();
  if (typeof v === "number" && Number.isFinite(v)) return String(v);
  return null;
}

/**
 * Kandidat transactionId dari payload webhook, urut prioritas. Dokumentasi Mayar tidak
 * memberi contoh payload payment.received yang lengkap (lihat README.md), jadi dibaca
 * hati-hati: data.transactionId, lalu data.transaction_id, lalu data.id. Kandidat hanya
 * dipakai untuk mencocokkan payments.mayar_transaction_id; yang tidak dikenal diabaikan.
 */
export function kandidatTransactionId(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const data = (payload as Record<string, unknown>).data;
  if (!data || typeof data !== "object") return [];
  const d = data as Record<string, unknown>;
  const hasil = [teks(d.transactionId), teks(d.transaction_id), teks(d.id)].filter(
    (v): v is string => v !== null,
  );
  return [...new Set(hasil)];
}

/** Nama event webhook: field `event` (atau `event.received` seperti tabel di dokumentasi). */
export function eventWebhook(payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  const p = payload as Record<string, unknown>;
  return teks(p.event) ?? teks(p["event.received"]);
}

// Respons Get Invoice Detail: { statusCode, messages, data: { id, status, amount, email, transactions, ... } }
// Status yang terdokumentasi: "paid", "unpaid", "closed".
const ResponsDetail = z.object({
  data: z.object({
    id: z.string().min(1),
    status: z.string().min(1),
    amount: z.number(),
  }),
});

export type DetailInvoice = z.infer<typeof ResponsDetail>["data"];

/** GET {baseUrl}/invoices/{id}. Melempar MayarGagal kalau jaringan/HTTP/bentuk respons gagal. */
export async function ambilInvoice(konfig: KonfigMayar, invoiceId: string): Promise<DetailInvoice> {
  let res: Response;
  try {
    res = await fetch(urlApi(konfig, `/invoices/${encodeURIComponent(invoiceId)}`), {
      method: "GET",
      headers: headerAuth(konfig),
      signal: AbortSignal.timeout(15_000),
    });
  } catch (e) {
    throw new MayarGagal(`Tidak bisa menghubungi Mayar: ${(e as Error).message}`);
  }

  const teks = await res.text();
  if (!res.ok) {
    throw new MayarGagal(`Mayar membalas HTTP ${res.status}: ${teks.slice(0, 300)}`, res.status);
  }

  let json: unknown;
  try {
    json = JSON.parse(teks);
  } catch {
    throw new MayarGagal("Respons Mayar bukan JSON", res.status);
  }

  const parsed = ResponsDetail.safeParse(json);
  if (!parsed.success) {
    throw new MayarGagal("Respons detail invoice tidak memuat data.id/status/amount", res.status);
  }
  return parsed.data.data;
}
