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
  class APIError extends Error {
    status?: number;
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

import { POST } from "@/app/api/interview/route";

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
      req({ aksi: "jawab", session_id: crypto.randomUUID(), jawaban: "halo" }),
    );
    expect(resJawab.status).toBe(401);

    expect(m.parse).not.toHaveBeenCalled();
    expect(db.tables.sessions).toHaveLength(0);
  });

  it("400 untuk jawaban lebih dari 1.500 karakter, tanpa memanggil Claude", async () => {
    login(SINTA);

    const res = await POST(
      req({ aksi: "jawab", session_id: crypto.randomUUID(), jawaban: "a".repeat(1501) }),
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
      req({ aksi: "jawab", session_id: crypto.randomUUID(), jawaban: "🙂".repeat(1501) }),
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
      const res = await POST(req({ aksi: "jawab", session_id: sessionId, jawaban: `Jawaban ${n}` }));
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
    const res5 = await POST(req({ aksi: "jawab", session_id: sessionId, jawaban: "Jawaban 5" }));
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
    const res6 = await POST(req({ aksi: "jawab", session_id: sessionId, jawaban: "lagi" }));
    expect(res6.status).toBe(409);
    expect(m.parse).toHaveBeenCalledTimes(6);
  });

  it("404 kalau sesi milik user lain", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const mulai = await (await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }))).json();

    login("22222222-2222-4222-8222-222222222222");
    const res = await POST(req({ aksi: "jawab", session_id: mulai.session_id, jawaban: "curang" }));
    expect(res.status).toBe(404);
    expect(db.tables.answers).toHaveLength(0);
  });

  it("kalau Claude gagal saat menilai, jawaban dihapus supaya bisa dikirim ulang", async () => {
    login(SINTA);
    claudeBalas({ pertanyaan: "P1" });
    const mulai = await (await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }))).json();

    m.parse.mockResolvedValueOnce({ stop_reason: "refusal", parsed_output: null, content: [] });
    const gagal = await POST(req({ aksi: "jawab", session_id: mulai.session_id, jawaban: "J1" }));
    expect(gagal.status).toBe(502);
    expect(db.tables.answers).toHaveLength(0);

    claudeBalas({ feedback: "F1", pertanyaan_berikut: "P2" });
    const ulang = await POST(req({ aksi: "jawab", session_id: mulai.session_id, jawaban: "J1" }));
    expect(ulang.status).toBe(200);
  });

  it("kalau Claude gagal saat mulai, sesi tidak tersisa di DB", async () => {
    login(SINTA);
    m.parse.mockRejectedValueOnce(new Error("jaringan putus"));
    const res = await POST(req({ aksi: "mulai", posisi: "Frontend Developer junior" }));
    expect(res.status).toBe(502);
    expect(db.tables.sessions).toHaveLength(0);
  });
});
