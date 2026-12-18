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

/** POST {baseUrl}/invoices/create. Melempar MayarGagal kalau jaringan/HTTP/bentuk respons gagal. */
export async function buatInvoice(konfig: KonfigMayar, input: InputInvoice): Promise<Invoice> {
  const expiredAt = new Date(Date.now() + (input.berlakuJam ?? 24) * 60 * 60 * 1000).toISOString();

  let res: Response;
  try {
    res = await fetch(`${konfig.baseUrl.replace(/\/+$/, "")}/invoices/create`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${konfig.apiKey}`,
        "Content-Type": "application/json",
        Accept: "application/json",
      },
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
