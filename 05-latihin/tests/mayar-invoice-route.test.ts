import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatFakeDb, type FakeDb } from "./helpers/fake-supabase";

// ---------------------------------------------------------------- tiruan
// Tidak ada panggilan ke API Mayar sungguhan: fetch global diganti tiruan.
const m = vi.hoisted(() => ({ getClaims: vi.fn(), db: null as unknown }));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims: m.getClaims } }),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => m.db,
}));

import { POST } from "@/app/api/mayar/invoice/route";

// ---------------------------------------------------------------- helper
const SINTA = "11111111-1111-4111-8111-111111111111";
const SANDBOX_CREATE = "https://api.mayar.io/hl/v2/invoices/create";

// Bentuk respons sesuai dokumentasi Create Invoice V2.
const RESPONS_SUKSES = {
  statusCode: 200,
  messages: "success",
  data: {
    id: "inv-0001",
    transactionId: "trx-0001",
    link: "https://latihin.myr.id/invoices/inv-0001",
    expiredAt: 1798000000000,
  },
};

let db: FakeDb;
let fetchTiruan: ReturnType<typeof vi.fn>;

function login(userId: string | null, email = "sinta@latihin.test") {
  m.getClaims.mockResolvedValue({
    data: userId ? { claims: { sub: userId, email } } : null,
    error: null,
  });
}

function req(body: unknown) {
  return new Request("http://localhost/api/mayar/invoice", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function mayarBalas(status: number, body: unknown) {
  fetchTiruan.mockResolvedValueOnce(
    new Response(typeof body === "string" ? body : JSON.stringify(body), {
      status,
      headers: { "Content-Type": "application/json" },
    }),
  );
}

function panggilanFetch() {
  const [url, init] = fetchTiruan.mock.calls[0] as [string, RequestInit];
  return { url, init, body: JSON.parse(init.body as string) };
}

const BODY_VALID = { nama: "Sinta Maharani", mobile: "0812-3456-7890" };

beforeEach(() => {
  db = buatFakeDb();
  m.db = db;
  fetchTiruan = vi.fn();
  vi.stubGlobal("fetch", fetchTiruan);
  vi.stubEnv("MAYAR_API_KEY", "mayar-key-tes");
  vi.stubEnv("MAYAR_BASE_URL", "");
  vi.stubEnv("PAKET_HARGA", "49000");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- tes
describe("POST /api/mayar/invoice", () => {
  it("401 tanpa login, tanpa memanggil Mayar", async () => {
    login(null);
    const res = await POST(req(BODY_VALID));
    expect(res.status).toBe(401);
    expect(fetchTiruan).not.toHaveBeenCalled();
    expect(db.tables.payments).toHaveLength(0);
  });

  it("membuat invoice lewat Create Invoice sandbox, menyimpan payments 'menunggu', dan membalas link", async () => {
    login(SINTA);
    mayarBalas(200, RESPONS_SUKSES);

    const res = await POST(req(BODY_VALID));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ link: "https://latihin.myr.id/invoices/inv-0001" });

    // Request ke Mayar: endpoint invoice (bukan payment link produk), key dari env server.
    expect(fetchTiruan).toHaveBeenCalledTimes(1);
    const { url, init, body } = panggilanFetch();
    expect(url).toBe(SANDBOX_CREATE);
    expect(init.method).toBe("POST");
    expect(new Headers(init.headers).get("Authorization")).toBe("Bearer mayar-key-tes");
    expect(body).toMatchObject({
      name: "Sinta Maharani",
      email: "sinta@latihin.test",
      mobile: "081234567890",
      description: "Paket 20 sesi LatihIn",
      items: [{ quantity: 1, rate: 49000, description: "Paket 20 sesi LatihIn" }],
    });
    expect(Date.parse(body.expiredAt)).toBeGreaterThan(Date.now());

    // Tersimpan per user dengan transactionId, status menunggu.
    expect(db.tables.payments).toHaveLength(1);
    expect(db.tables.payments[0]).toMatchObject({
      user_id: SINTA,
      mayar_transaction_id: "trx-0001",
      mayar_invoice_id: "inv-0001",
      link: "https://latihin.myr.id/invoices/inv-0001",
      harga: 49000,
      status: "menunggu",
    });
  });

  it("email dan harga tidak bisa diatur dari client", async () => {
    login(SINTA);
    mayarBalas(200, RESPONS_SUKSES);

    await POST(req({ ...BODY_VALID, email: "orang@lain.test", harga: 1, user_id: "palsu" }));

    const { body } = panggilanFetch();
    expect(body.email).toBe("sinta@latihin.test");
    expect(body.items[0].rate).toBe(49000);
    expect(db.tables.payments[0]).toMatchObject({ user_id: SINTA, harga: 49000 });
  });

  it("memakai MAYAR_BASE_URL kalau diisi", async () => {
    login(SINTA);
    vi.stubEnv("MAYAR_BASE_URL", "https://contoh.mayar.test/hl/v2/");
    mayarBalas(200, RESPONS_SUKSES);
    await POST(req(BODY_VALID));
    expect(panggilanFetch().url).toBe("https://contoh.mayar.test/hl/v2/invoices/create");
  });

  it.each([
    ["+62 812 3456 7890", "081234567890"],
    ["6281234567890", "081234567890"],
    ["081234567890", "081234567890"],
  ])("menormalkan nomor HP %s", async (masukan, hasil) => {
    login(SINTA);
    mayarBalas(200, RESPONS_SUKSES);
    await POST(req({ nama: "Sinta", mobile: masukan }));
    expect(panggilanFetch().body.mobile).toBe(hasil);
  });

  it.each([
    ["nama kosong", { nama: "  ", mobile: "081234567890" }],
    ["nomor HP salah", { nama: "Sinta", mobile: "12345" }],
    ["nomor HP hilang", { nama: "Sinta" }],
  ])("400 untuk %s, tanpa memanggil Mayar", async (_nama, body) => {
    login(SINTA);
    const res = await POST(req(body));
    expect(res.status).toBe(400);
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it.each([
    ["MAYAR_API_KEY", "MAYAR_API_KEY", ""],
    ["PAKET_HARGA kosong", "PAKET_HARGA", ""],
    ["PAKET_HARGA bukan angka", "PAKET_HARGA", "gratis"],
  ])("500 kalau konfigurasi server salah (%s)", async (_nama, kunci, nilai) => {
    login(SINTA);
    vi.stubEnv(kunci, nilai);
    const res = await POST(req(BODY_VALID));
    expect(res.status).toBe(500);
    expect(fetchTiruan).not.toHaveBeenCalled();
  });

  it("502 kalau Mayar membalas error HTTP, payments tidak dibuat", async () => {
    login(SINTA);
    mayarBalas(401, { statusCode: 401, messages: "Unauthorized" });
    const res = await POST(req(BODY_VALID));
    expect(res.status).toBe(502);
    expect((await res.json()).kode).toBe("MAYAR_GAGAL");
    expect(db.tables.payments).toHaveLength(0);
  });

  it.each([
    ["tanpa transactionId", { statusCode: 200, data: { id: "inv-1", link: "https://x.myr.id/i/1" } }],
    ["link bukan https", { statusCode: 200, data: { id: "inv-1", transactionId: "t-1", link: "javascript:alert(1)" } }],
    ["bukan JSON", "<html>maintenance</html>"],
  ])("502 kalau respons Mayar tidak valid (%s)", async (_nama, body) => {
    login(SINTA);
    mayarBalas(200, body);
    const res = await POST(req(BODY_VALID));
    expect(res.status).toBe(502);
    expect(db.tables.payments).toHaveLength(0);
  });

  it("502 kalau jaringan ke Mayar putus", async () => {
    login(SINTA);
    fetchTiruan.mockRejectedValueOnce(new TypeError("fetch failed"));
    const res = await POST(req(BODY_VALID));
    expect(res.status).toBe(502);
    expect(db.tables.payments).toHaveLength(0);
  });

  it("setiap user mendapat invoice dan baris payments sendiri", async () => {
    const BUDI = "33333333-3333-4333-8333-333333333333";
    login(SINTA);
    mayarBalas(200, RESPONS_SUKSES);
    await POST(req(BODY_VALID));

    login(BUDI, "budi@latihin.test");
    mayarBalas(200, {
      ...RESPONS_SUKSES,
      data: { id: "inv-0002", transactionId: "trx-0002", link: "https://latihin.myr.id/invoices/inv-0002" },
    });
    await POST(req({ nama: "Budi", mobile: "081111111111" }));

    expect(db.tables.payments.map((p) => [p.user_id, p.mayar_transaction_id])).toEqual([
      [SINTA, "trx-0001"],
      [BUDI, "trx-0002"],
    ]);
    expect(JSON.parse(fetchTiruan.mock.calls[1][1].body).email).toBe("budi@latihin.test");
  });
});
