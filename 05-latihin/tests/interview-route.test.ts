import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buatFakeDb, type FakeDb } from "./helpers/fake-supabase";

// ---------------------------------------------------------------- tiruan
// Tidak ada panggilan ke API Claude sungguhan: SDK Anthropic diganti tiruan.
const m = vi.hoisted(() => ({
  parse: vi.fn(),
  anthropicOpts: [] as unknown[],
  getClaims: vi.fn(),
  db: null as unknown,
}));

vi.mock("@anthropic-ai/sdk", () => {
  // Meniru field APIError SDK asli yang dipakai route: status, type, errorCode, apiMessage.
  class APIError extends Error {
    constructor(
      public status: number,
      public type: string | null,
      public errorCode: string | null = null,
      public apiMessage: string | null = null,
    ) {
      super(`${status} ${type} ${apiMessage ?? ""}`);
    }
  }
  class Anthropic {
    messages = { parse: m.parse };
    constructor(opts: unknown) {
      m.anthropicOpts.push(opts);
    }
  }
  return { default: Anthropic, APIError };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({ auth: { getClaims: m.getClaims } }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => m.db,
}));

import { APIError } from "@anthropic-ai/sdk";
import { POST } from "@/app/api/interview/route";

// Konstruktor APIError tiruan (status, type, errorCode, apiMessage) berbeda dari SDK asli.
const ApiErrorTiruan = APIError as unknown as new (
  status: number,
  type: string | null,
  errorCode?: string | null,
  apiMessage?: string | null,
) => Error;

// Bentuk dari dokumentasi Console: HTTP 400 invalid_request_error.
const batasBelanja400 = (pesan: string) =>
  new ApiErrorTiruan(400, "invalid_request_error", null, pesan);

// ---------------------------------------------------------------- helper
const SINTA = "11111111-1111-4111-8111-111111111111";

function login(userId: string | null) {
  m.getClaims.mockResolvedValue({
    data: userId ? { claims: { sub: userId, email: "sinta@latihin.test" } } : null,
    error: null,
  });
}

function req(body: unknown) {
  return new Request("http://localhost/api/interview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

function claudeBalas(parsed: Record<string, string>) {
  m.parse.mockResolvedValueOnce({ stop_reason: "end_turn", parsed_output: parsed, content: [] });
}

let db: FakeDb;

beforeEach(() => {
  db = buatFakeDb();
  m.db = db;
  m.parse.mockReset();
  m.anthropicOpts.length = 0;
  vi.stubEnv("ANTHROPIC_API_KEY", "sk-ant-tes-dummy");
  vi.stubEnv("ANTHROPIC_MODEL", "model-tes");
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------- tes
describe("POST /api/interview", () => {
  it("401 tanpa login, tanpa memanggil Claude atau DB", async () => {
    login(null);

    const resMulai = await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }));
    expect(resMulai.status).toBe(401);
    expect((await resMulai.json()).kode).toBe("BELUM_LOGIN");

    const resJawab = await POST(
      req({ aksi: "jawab", session_id: crypto.randomUUID(), nomor: 1, jawaban: "halo" }),
    );
    expect(resJawab.status).toBe(401);

    expect(m.parse).not.toHaveBeenCalled();
    expect(db.tables.sessions).toHaveLength(0);
  });

  it("400 untuk jawaban lebih dari 1.500 karakter, tanpa memanggil Claude", async () => {
    login(SINTA);

    const res = await POST(
      req({ aksi: "jawab", session_id: crypto.randomUUID(), nomor: 1, jawaban: "a".repeat(1501) }),
    );
    expect(res.status).toBe(400);
    expect((await res.json()).kode).toBe("JAWABAN_TERLALU_PANJANG");
    expect(m.parse).not.toHaveBeenCalled();
    expect(db.tables.answers).toHaveLength(0);
  });

  it("menghitung batas per karakter (code point), bukan UTF-16", async () => {
    login(SINTA);
    // 1.501 emoji = 3.002 unit UTF-16, tetap ditolak sebagai 1.501 karakter.
    const res = await POST(
      req({ aksi: "jawab", session_id: crypto.randomUUID(), nomor: 1, jawaban: "🙂".repeat(1501) }),
    );
    expect(res.status).toBe(400);
  });

  it("400 untuk posisi di luar daftar", async () => {
    login(SINTA);
    const res = await POST(req({ aksi: "mulai", posisi: "Astronot" }));
    expect(res.status).toBe(400);
    expect(m.parse).not.toHaveBeenCalled();
  });

  it("mulai sesi: dapat pertanyaan 1 dan sesi tersimpan untuk user yang login", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "Ceritakan proyek frontend yang paling kamu banggakan." });

    const res = await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }));
    expect(res.status).toBe(200);
    const data = await res.json();
    expect(data).toMatchObject({
      nomor: 1,
      pertanyaan: "Ceritakan proyek frontend yang paling kamu banggakan.",
      selesai: false,
    });

    expect(db.tables.sessions).toHaveLength(1);
    expect(db.tables.sessions[0]).toMatchObject({
      id: data.session_id,
      user_id: SINTA,
      posisi: "Frontend Developer junior",
      status: "berjalan",
      nomor_aktif: 1,
      pertanyaan_aktif: "Ceritakan proyek frontend yang paling kamu banggakan.",
    });

    // Key dibaca dari process.env di server, model dari ANTHROPIC_MODEL.
    expect(m.anthropicOpts[0]).toMatchObject({ apiKey: "sk-ant-tes-dummy" });
    expect(m.parse.mock.calls[0][0]).toMatchObject({ model: "model-tes" });
  });

  it("jawaban 1-4 dapat feedback + pertanyaan berikut, jawaban ke-5 dapat ringkasan", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const mulai = await (await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }))).json();
    const sessionId = mulai.session_id as string;

    for (let n = 1; n <= 4; n++) {
      claudeBalas({ feedback: `F${n}`, pertanyaan_berikut: `P${n + 1}` });
      const res = await POST(req({ aksi: "jawab", session_id: sessionId, nomor: n, jawaban: `Jawaban ${n}` }));
      expect(res.status).toBe(200);
      expect(await res.json()).toMatchObject({
        nomor_dijawab: n,
        feedback: `F${n}`,
        nomor: n + 1,
        pertanyaan: `P${n + 1}`,
        selesai: false,
      });
    }

    claudeBalas({ feedback: "F5", ringkasan: "Ringkasan: komunikasi jelas, perdalam testing." });
    const res5 = await POST(req({ aksi: "jawab", session_id: sessionId, nomor: 5, jawaban: "Jawaban 5" }));
    expect(res5.status).toBe(200);
    expect(await res5.json()).toMatchObject({
      nomor_dijawab: 5,
      feedback: "F5",
      ringkasan: "Ringkasan: komunikasi jelas, perdalam testing.",
      selesai: true,
    });

    // Tersimpan di DB: 5 jawaban dengan feedback, sesi selesai dengan ringkasan.
    expect(db.tables.answers.map((a) => [a.nomor, a.pertanyaan, a.jawaban, a.feedback])).toEqual([
      [1, "P1", "Jawaban 1", "F1"],
      [2, "P2", "Jawaban 2", "F2"],
      [3, "P3", "Jawaban 3", "F3"],
      [4, "P4", "Jawaban 4", "F4"],
      [5, "P5", "Jawaban 5", "F5"],
    ]);
    expect(db.tables.answers.every((a) => a.user_id === SINTA)).toBe(true);
    expect(db.tables.sessions[0]).toMatchObject({
      status: "selesai",
      ringkasan: "Ringkasan: komunikasi jelas, perdalam testing.",
    });

    // Total 6 panggilan Claude: 1 pertanyaan awal + 5 penilaian.
    expect(m.parse).toHaveBeenCalledTimes(6);

    // Jawaban ke-6 ditolak karena sesi sudah selesai.
    const res6 = await POST(req({ aksi: "jawab", session_id: sessionId, nomor: 6, jawaban: "lagi" }));
    expect(res6.status).toBe(409);
    expect(m.parse).toHaveBeenCalledTimes(6);
  });

  it("404 kalau sesi milik user lain", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const mulai = await (await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }))).json();

    login("22222222-2222-4222-8222-222222222222");
    const res = await POST(req({ aksi: "jawab", session_id: mulai.session_id, nomor: 1, jawaban: "curang" }));
    expect(res.status).toBe(404);
    expect(db.tables.answers).toHaveLength(0);
  });

  it("kalau Claude gagal saat menilai, jawaban ditandai gagal dan bisa dikirim ulang", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const mulai = await (await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }))).json();

    m.parse.mockResolvedValueOnce({ stop_reason: "refusal", parsed_output: null, content: [] });
    const gagal = await POST(req({ aksi: "jawab", session_id: mulai.session_id, nomor: 1, jawaban: "J1" }));
    expect(gagal.status).toBe(502);
    expect(db.tables.answers[0]).toMatchObject({ status: "gagal", percobaan: 1 });

    claudeBalas({ feedback: "F1", pertanyaan_berikut: "P2" });
    const ulang = await POST(req({ aksi: "jawab", session_id: mulai.session_id, nomor: 1, jawaban: "J1" }));
    expect(ulang.status).toBe(200);
  });

  it("kalau Claude gagal saat mulai, sesi dan pemakaian tidak tersisa di DB", async () => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(new Error("jaringan putus"));
    const res = await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }));
    expect(res.status).toBe(502);
    expect(db.tables.sessions).toHaveLength(0);
    expect(db.tables.pemakaian).toHaveLength(0);
  });
});

describe("POST /api/interview: batas panggilan AI per sesi", () => {
  async function mulai() {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const res = await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }));
    return (await res.json()).session_id as string;
  }
  const jawab = (session_id: string, nomor: number) =>
    POST(req({ aksi: "jawab", session_id, nomor, jawaban: "J" }));

  it("20 kiriman nomor 1 bersamaan: satu memanggil AI, sisanya 409", async () => {
    const id = await mulai();
    m.parse.mockResolvedValue({
      stop_reason: "end_turn",
      parsed_output: { feedback: "F1", pertanyaan_berikut: "P2" },
      content: [],
    });

    const status = (await Promise.all(Array.from({ length: 20 }, () => jawab(id, 1)))).map((r) => r.status);

    expect(status.filter((s) => s === 200)).toHaveLength(1);
    expect(status.filter((s) => s === 409)).toHaveLength(19);
    expect(m.parse).toHaveBeenCalledTimes(2);
  });

  it.each([0, 2, 6])("nomor %i ditolak saat pertanyaan aktif nomor 1", async (nomor) => {
    const id = await mulai();
    expect((await jawab(id, nomor)).status).toBe(409);
    expect(m.parse).toHaveBeenCalledTimes(1);
  });

  it("nomor 1 yang datang telat tidak terbaca sebagai jawaban nomor 2", async () => {
    const id = await mulai();
    claudeBalas({ feedback: "F1", pertanyaan_berikut: "P2" });
    expect((await jawab(id, 1)).status).toBe(200);
    expect((await jawab(id, 1)).status).toBe(409);
    expect(db.tables.answers).toHaveLength(1);
  });

  it("AI gagal terus: tiga percobaan, lalu 429 tanpa memanggil AI, dan jatah tidak kembali", async () => {
    const id = await mulai();
    m.parse.mockRejectedValue(new Error("jaringan putus"));

    const status = [];
    for (let i = 0; i < 5; i++) status.push((await jawab(id, 1)).status);

    expect(status).toEqual([502, 502, 502, 429, 429]);
    expect(m.parse).toHaveBeenCalledTimes(4);
    expect(db.tables.pemakaian).toHaveLength(1);
  });
});

describe("POST /api/interview: kuota", () => {
  async function mulai() {
    return POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }));
  }

  it("mulai sesi mencatat satu baris pemakaian gratis", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const data = await (await mulai()).json();

    expect(db.tables.pemakaian).toHaveLength(1);
    expect(db.tables.pemakaian[0]).toMatchObject({
      user_id: SINTA,
      session_id: data.session_id,
      jenis: "gratis",
    });
  });

  it("sesi ke-6 hari ini ditolak 402 'Kuota hari ini habis' tanpa memanggil Claude", async () => {
    login(SINTA);
    for (let i = 1; i <= 5; i++) {
      claudeBalas({ pertanyaan: `P${i}` });
      expect((await mulai()).status).toBe(200);
    }
    expect(m.parse).toHaveBeenCalledTimes(5);

    const res = await mulai();
    expect(res.status).toBe(402);
    expect(await res.json()).toEqual({ kode: "KUOTA_HABIS", error: "Kuota hari ini habis" });
    expect(m.parse).toHaveBeenCalledTimes(5);
    expect(db.tables.sessions).toHaveLength(5);
    expect(db.tables.pemakaian).toHaveLength(5);
  });

  it("sesudah gratis habis, payment lunas membuat sesi ke-6 tercatat jenis paket", async () => {
    login(SINTA);
    db.tables.payments.push({ id: crypto.randomUUID(), user_id: SINTA, status: "lunas" });
    for (let i = 1; i <= 6; i++) {
      claudeBalas({ pertanyaan: `P${i}` });
      expect((await mulai()).status).toBe(200);
    }
    expect(db.tables.pemakaian.map((p) => p.jenis)).toEqual([
      "gratis", "gratis", "gratis", "gratis", "gratis", "paket",
    ]);
  });

  it("batas belanja (400 invalid_request_error, 'usage limits'): 503 ramah, kuota dikembalikan", async () => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(
      batasBelanja400(
        "You have reached your specified API usage limits. You will regain access on 2027-01-01 at 00:00 UTC.",
      ),
    );

    const res = await mulai();
    expect(res.status).toBe(503);
    const data = await res.json();
    expect(data.kode).toBe("AI_BATAS_BELANJA");
    expect(data.error).toMatch(/batas pemakaian/);
    expect(db.tables.sessions).toHaveLength(0);
    expect(db.tables.pemakaian).toHaveLength(0);
  });

  it("batas belanja (400 invalid_request_error, 'credit balance'): 503", async () => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(
      batasBelanja400(
        "Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.",
      ),
    );
    const res = await mulai();
    expect(res.status).toBe(503);
    expect((await res.json()).kode).toBe("AI_BATAS_BELANJA");
  });

  it.each([
    ["parameter salah", "max_tokens: must be less than or equal to 128000"],
    ["model tidak ada", "model: claude-tidak-ada is not a valid model"],
    ["pesan kosong", ""],
  ])("400 invalid_request_error lain (%s) BUKAN batas belanja: 502", async (_nama, pesan) => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(batasBelanja400(pesan));
    const res = await mulai();
    expect(res.status).toBe(502);
    expect((await res.json()).kode).toBe("AI_GAGAL");
  });

  it("400 dengan pesan 'credit balance' tapi tipe lain BUKAN batas belanja: 502", async () => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(
      new ApiErrorTiruan(400, "api_error", null, "credit balance check skipped"),
    );
    const res = await mulai();
    expect(res.status).toBe(502);
  });

  it("batas belanja saat menjawab: 503 ramah, jawaban ditandai gagal dan bisa dikirim ulang", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const { session_id } = await (await mulai()).json();

    m.parse.mockRejectedValueOnce(batasBelanja400("You have reached your specified API usage limits."));
    const res = await POST(req({ aksi: "jawab", session_id, nomor: 1, jawaban: "J1" }));
    expect(res.status).toBe(503);
    expect((await res.json()).kode).toBe("AI_BATAS_BELANJA");
    expect(db.tables.answers[0]).toMatchObject({ status: "gagal", feedback: null });
  });

  it.each([
    ["402 Payment Required", new ApiErrorTiruan(402, "billing_error")],
    ["error_code spend_limit (429)", new ApiErrorTiruan(429, "rate_limit_error", "enforced_spend_limit_reached")],
  ])("cadangan: sinyal terstruktur SDK %s juga dikenali", async (_nama, err) => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(err);
    const res = await mulai();
    expect(res.status).toBe(503);
    expect((await res.json()).kode).toBe("AI_BATAS_BELANJA");
  });

  it("error Claude lain (500, atau 429 rate limit biasa) tetap 502", async () => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(new ApiErrorTiruan(500, "api_error"));
    expect((await mulai()).status).toBe(502);

    m.parse.mockRejectedValueOnce(new ApiErrorTiruan(429, "rate_limit_error"));
    expect((await mulai()).status).toBe(502);
  });
});
