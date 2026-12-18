import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatFakeDb, type FakeDb } from "./helpers/fake-supabase";

// ---------------------------------------------------------------- tiruan
// Tidak ada panggilan ke API Mayar sungguhan: fetch global diganti tiruan.
// Webhook tidak punya sesi user: hanya client admin (secret key) yang dipakai.
const m = vi.hoisted(() => ({ db: null as unknown, adminDipanggil: 0, adminGagal: false }));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => {
    m.adminDipanggil++;
    if (m.adminGagal) throw new Error("Variabel lingkungan SUPABASE_SECRET_KEY belum diisi");
    return m.db;
  },
}));

import { POST } from "@/app/api/mayar/webhook/route";
import { ambilHitungan, cekJatah, tanggalWIB } from "@/lib/jatah";
import { kandidatTransactionId } from "@/lib/mayar";

// ---------------------------------------------------------------- helper
const SINTA = "11111111-1111-4111-8111-111111111111";
const TOKEN = "token-rahasia-webhook-tes";
const KEY = "mayar-key-RAHASIA-jangan-dilog";
const HARGA = 49000;

let db: FakeDb;
let fetchTiruan: ReturnType<typeof vi.fn>;
let logs: string[];

function paymentMenunggu() {
  db.tables.payments.push({
    id: "pay-0001",
    user_id: SINTA,
    harga: HARGA,
    mayar_invoice_id: "inv-0001",
    mayar_transaction_id: "trx-0001",
    link: "https://latihin.myr.id/invoices/inv-0001",
    status: "menunggu",
    lunas_at: null,
  });
}

function webhook(body: unknown, token: string | null = TOKEN) {
  const url = new URL("http://localhost/api/mayar/webhook");
  if (token !== null) url.searchParams.set("token", token);
  return POST(
    new Request(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
  );
}

// Asumsi bentuk payload payment.received (lihat README.md).
function payloadBayar(transactionId = "trx-0001") {
  return {
    event: "payment.received",
    data: { id: "webhook-evt-1", transactionId, status: true, amount: HARGA },
  };
}

/** Respons Get Invoice Detail (dokumentasi V2): data.status "paid" | "unpaid" | "closed". */
function mayarDetail(status: string, amount = HARGA) {
  fetchTiruan.mockResolvedValueOnce(
    Response.json({
      statusCode: 200,
      messages: "success",
      data: { id: "inv-0001", status, amount, email: "sinta@latihin.test", transactions: [] },
    }),
  );
}

async function sisaPaket() {
  const h = await ambilHitungan(db as never, SINTA, tanggalWIB());
  return { lunas: h.paymentsLunas, ...cekJatah({ ...h, gratisHariIni: 5 }) };
}

beforeEach(() => {
  db = buatFakeDb();
  m.db = db;
  m.adminDipanggil = 0;
  m.adminGagal = false;
  fetchTiruan = vi.fn();
  vi.stubGlobal("fetch", fetchTiruan);
  vi.stubEnv("MAYAR_API_KEY", KEY);
  vi.stubEnv("MAYAR_BASE_URL", "");
  vi.stubEnv("MAYAR_WEBHOOK_TOKEN", TOKEN);
  logs = [];
  const tangkap = (...a: unknown[]) => void logs.push(a.map(String).join(" "));
  vi.spyOn(console, "log").mockImplementation(tangkap);
  vi.spyOn(console, "error").mockImplementation(tangkap);
  vi.spyOn(console, "warn").mockImplementation(tangkap);
  paymentMenunggu();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- tes
describe("POST /api/mayar/webhook", () => {
  it("token salah ditolak 401, tanpa cek Mayar dan tanpa menyentuh DB", async () => {
    for (const token of ["token-salah", "", null]) {
      const res = await webhook(payloadBayar(), token);
      expect(res.status).toBe(401);
    }
    expect(fetchTiruan).not.toHaveBeenCalled();
    expect(m.adminDipanggil).toBe(0);
    expect(db.tables.payments[0].status).toBe("menunggu");
  });

  it("webhook palsu dengan transactionId karangan ditolak, tanpa cek Mayar", async () => {
    const res = await webhook(payloadBayar("trx-KARANGAN-999"));
    expect(res.status).toBe(404);
    expect((await res.json()).kode).toBe("TRANSAKSI_TIDAK_DIKENAL");
    expect(fetchTiruan).not.toHaveBeenCalled();
    expect(db.tables.payments[0].status).toBe("menunggu");
  });

  it("payload tanpa transactionId atau bukan JSON ditolak 400", async () => {
    expect((await webhook({ event: "payment.received", data: {} })).status).toBe(400);
    expect((await webhook({ event: "payment.received" })).status).toBe(400);
    expect((await webhook("bukan json")).status).toBe(400);
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it("invoice belum lunas di Mayar tidak menambah sesi, walau payload mengaku sukses", async () => {
    mayarDetail("unpaid");
    const res = await webhook(payloadBayar());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hasil: "belum_lunas" });

    expect(db.tables.payments[0].status).toBe("menunggu");
    expect(await sisaPaket()).toMatchObject({ lunas: 0, boleh: false });
  });

  it("status dicek ke GET /invoices/{id} sandbox memakai invoice id dari DB dan MAYAR_API_KEY", async () => {
    mayarDetail("unpaid");
    await webhook(payloadBayar());

    expect(fetchTiruan).toHaveBeenCalledTimes(1);
    const [url, init] = fetchTiruan.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("https://api.mayar.io/hl/v2/invoices/inv-0001");
    expect(init.method).toBe("GET");
    expect(new Headers(init.headers).get("Authorization")).toBe(`Bearer ${KEY}`);
  });

  it("lunas: menandai payments lunas dan sisa paket jadi 20", async () => {
    mayarDetail("paid");
    const res = await webhook(payloadBayar());
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ hasil: "lunas" });

    expect(db.tables.payments[0]).toMatchObject({ status: "lunas", user_id: SINTA });
    expect(db.tables.payments[0].lunas_at).toEqual(expect.any(String));
    expect(await sisaPaket()).toMatchObject({ lunas: 1, boleh: true, jenis: "paket", sisaPaket: 20 });
  });

  it("webhook dobel tidak menambah sesi dua kali", async () => {
    mayarDetail("paid");
    expect(await (await webhook(payloadBayar())).json()).toEqual({ hasil: "lunas" });

    const kedua = await webhook(payloadBayar());
    expect(kedua.status).toBe(200);
    expect(await kedua.json()).toEqual({ hasil: "sudah_lunas" });

    expect(db.tables.payments.filter((p) => p.status === "lunas")).toHaveLength(1);
    expect(await sisaPaket()).toMatchObject({ lunas: 1, sisaPaket: 20 });
    // Yang kedua langsung dikenali sudah lunas, tanpa cek ulang ke Mayar.
    expect(fetchTiruan).toHaveBeenCalledTimes(1);
  });

  it("webhook dobel yang datang bersamaan tetap hanya satu yang menandai lunas", async () => {
    mayarDetail("paid");
    mayarDetail("paid");
    const hasil = await Promise.all([webhook(payloadBayar()), webhook(payloadBayar())]);
    const isi = await Promise.all(hasil.map((r) => r.json()));

    expect(isi.map((x) => x.hasil).sort()).toEqual(["lunas", "sudah_lunas"]);
    expect(await sisaPaket()).toMatchObject({ lunas: 1, sisaPaket: 20 });
  });

  it("nominal di Mayar tidak sama dengan harga: tidak diaktifkan", async () => {
    mayarDetail("paid", 1000);
    const res = await webhook(payloadBayar());
    expect(await res.json()).toEqual({ hasil: "nominal_tidak_cocok" });
    expect(db.tables.payments[0].status).toBe("menunggu");
  });

  it("invoice closed di Mayar: payments jadi kedaluwarsa, tidak menambah sesi", async () => {
    mayarDetail("closed");
    expect(await (await webhook(payloadBayar())).json()).toEqual({ hasil: "kedaluwarsa" });
    expect(db.tables.payments[0].status).toBe("kedaluwarsa");
    expect(await sisaPaket()).toMatchObject({ lunas: 0 });
  });

  it("API Mayar error: 502 supaya Mayar mengirim ulang, payments tidak berubah", async () => {
    fetchTiruan.mockResolvedValueOnce(new Response("server error", { status: 500 }));
    expect((await webhook(payloadBayar())).status).toBe(502);

    fetchTiruan.mockRejectedValueOnce(new TypeError("fetch failed"));
    expect((await webhook(payloadBayar())).status).toBe(502);

    expect(db.tables.payments[0].status).toBe("menunggu");
  });

  it("event selain payment.received diabaikan tanpa cek Mayar", async () => {
    const res = await webhook({ event: "payment.reminder", data: { transactionId: "trx-0001" } });
    expect(await res.json()).toEqual({ hasil: "diabaikan" });
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it("log 'status dicek ke API Mayar: <status>' tanpa mencetak key", async () => {
    mayarDetail("paid");
    await webhook(payloadBayar());

    expect(logs.some((l) => l.includes("status dicek ke API Mayar: paid"))).toBe(true);
    expect(logs.join("\n")).not.toContain(KEY);
    expect(logs.join("\n")).not.toContain(TOKEN);
  });

  it("SUPABASE_SECRET_KEY belum dipasang: 500 KONFIGURASI, bukan crash", async () => {
    m.adminGagal = true;
    const res = await webhook(payloadBayar());
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ kode: "KONFIGURASI" });
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it("tanpa MAYAR_WEBHOOK_TOKEN, webhook tetap diterima (token opsional) tapi diberi peringatan", async () => {
    vi.stubEnv("MAYAR_WEBHOOK_TOKEN", "");
    mayarDetail("paid");
    const res = await webhook(payloadBayar(), null);
    expect(res.status).toBe(200);
    expect(logs.some((l) => l.includes("MAYAR_WEBHOOK_TOKEN belum diisi"))).toBe(true);
  });
});

describe("kandidatTransactionId (asumsi payload)", () => {
  it("membaca data.transactionId, data.transaction_id, lalu data.id", () => {
    expect(kandidatTransactionId({ data: { transactionId: "a", id: "b" } })).toEqual(["a", "b"]);
    expect(kandidatTransactionId({ data: { transaction_id: "c" } })).toEqual(["c"]);
    expect(kandidatTransactionId({ data: { id: "d" } })).toEqual(["d"]);
    expect(kandidatTransactionId({ data: { transactionId: "  " } })).toEqual([]);
    expect(kandidatTransactionId({ transactionId: "di-luar-data" })).toEqual([]);
    expect(kandidatTransactionId(null)).toEqual([]);
  });

  it("transactionId di data.id saja tetap bisa dicocokkan", async () => {
    mayarDetail("paid");
    const res = await webhook({ event: "payment.received", data: { id: "trx-0001" } });
    expect(await res.json()).toEqual({ hasil: "lunas" });
  });
});
