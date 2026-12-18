import { describe, expect, it } from "vitest";
import {
  GRATIS_PER_HARI,
  SESI_PER_PAKET,
  cekJatah,
  melebihiJatah,
  pakaiJatah,
  tanggalWIB,
} from "@/lib/jatah";
import { buatFakeDb, type FakeDb } from "./helpers/fake-supabase";

const SINTA = "11111111-1111-4111-8111-111111111111";
const HARI_1 = new Date("2026-12-18T03:00:00Z"); // 10:00 WIB, 18 Des
const HARI_2 = new Date("2026-12-19T03:00:00Z"); // 10:00 WIB, 19 Des

// pakaiJatah butuh session_id; FK ke sessions ditegakkan DB asli, di sini cukup id unik.
function mulaiSesi(db: FakeDb, now: Date) {
  return pakaiJatah(db as never, SINTA, crypto.randomUUID(), now);
}

function lunaskanPayment(db: FakeDb, userId = SINTA) {
  db.tables.payments.push({ id: crypto.randomUUID(), user_id: userId, status: "lunas" });
}

describe("cekJatah (aturan murni)", () => {
  it("sesi ke-1 sampai ke-5 boleh (gratis), ke-6 ditolak", () => {
    for (let dipakai = 0; dipakai < GRATIS_PER_HARI; dipakai++) {
      expect(cekJatah({ gratisHariIni: dipakai, paymentsLunas: 0, paketTerpakai: 0 })).toEqual({
        boleh: true,
        jenis: "gratis",
        sisaGratis: GRATIS_PER_HARI - dipakai,
        sisaPaket: 0,
      });
    }
    expect(cekJatah({ gratisHariIni: 5, paymentsLunas: 0, paketTerpakai: 0 }).boleh).toBe(false);
  });

  it("paket lunas dipakai sesudah gratis habis, bukan sebelumnya", () => {
    expect(cekJatah({ gratisHariIni: 2, paymentsLunas: 1, paketTerpakai: 0 })).toMatchObject({
      boleh: true,
      jenis: "gratis",
    });
    expect(cekJatah({ gratisHariIni: 5, paymentsLunas: 1, paketTerpakai: 0 })).toEqual({
      boleh: true,
      jenis: "paket",
      sisaGratis: 0,
      sisaPaket: 20,
    });
  });

  it("sisa paket = 20 x payments lunas - pemakaian paket", () => {
    expect(cekJatah({ gratisHariIni: 5, paymentsLunas: 1, paketTerpakai: 19 })).toMatchObject({
      jenis: "paket",
      sisaPaket: 1,
    });
    expect(cekJatah({ gratisHariIni: 5, paymentsLunas: 1, paketTerpakai: 20 }).boleh).toBe(false);
    expect(cekJatah({ gratisHariIni: 5, paymentsLunas: 2, paketTerpakai: 20 })).toMatchObject({
      jenis: "paket",
      sisaPaket: 20,
    });
  });

  it("melebihiJatah mendeteksi request paralel yang ikut lolos", () => {
    expect(melebihiJatah({ gratisHariIni: 5, paymentsLunas: 0, paketTerpakai: 0 }, "gratis")).toBe(false);
    expect(melebihiJatah({ gratisHariIni: 6, paymentsLunas: 0, paketTerpakai: 0 }, "gratis")).toBe(true);
    expect(melebihiJatah({ gratisHariIni: 5, paymentsLunas: 1, paketTerpakai: 20 }, "paket")).toBe(false);
    expect(melebihiJatah({ gratisHariIni: 5, paymentsLunas: 1, paketTerpakai: 21 }, "paket")).toBe(true);
  });
});

describe("tanggalWIB", () => {
  it("berganti hari pada tengah malam WIB (17:00 UTC)", () => {
    expect(tanggalWIB(new Date("2026-12-18T16:59:59Z"))).toBe("2026-12-18");
    expect(tanggalWIB(new Date("2026-12-18T17:00:00Z"))).toBe("2026-12-19");
  });
});

describe("pakaiJatah (dengan DB tiruan)", () => {
  it("sesi ke-1 sampai ke-5 boleh dan tercatat gratis, ke-6 ditolak tanpa baris baru", async () => {
    const db = buatFakeDb();
    for (let i = 1; i <= 5; i++) {
      expect(await mulaiSesi(db, HARI_1)).toEqual({ ok: true, jenis: "gratis" });
    }
    expect(await mulaiSesi(db, HARI_1)).toEqual({ ok: false, alasan: "KUOTA_HABIS" });

    expect(db.tables.pemakaian).toHaveLength(5);
    expect(db.tables.pemakaian.every((p) => p.jenis === "gratis" && p.tanggal === "2026-12-18")).toBe(true);
  });

  it("hari baru reset kuota gratis", async () => {
    const db = buatFakeDb();
    for (let i = 1; i <= 5; i++) await mulaiSesi(db, HARI_1);
    expect((await mulaiSesi(db, HARI_1)).ok).toBe(false);

    expect(await mulaiSesi(db, HARI_2)).toEqual({ ok: true, jenis: "gratis" });
    expect(db.tables.pemakaian.filter((p) => p.tanggal === "2026-12-19")).toHaveLength(1);
  });

  it("paket lunas dipakai sesudah gratis habis, lalu habis setelah 20 sesi", async () => {
    const db = buatFakeDb();
    lunaskanPayment(db);

    for (let i = 1; i <= 5; i++) {
      expect(await mulaiSesi(db, HARI_1)).toEqual({ ok: true, jenis: "gratis" });
    }
    for (let i = 1; i <= SESI_PER_PAKET; i++) {
      expect(await mulaiSesi(db, HARI_1)).toEqual({ ok: true, jenis: "paket" });
    }
    expect(await mulaiSesi(db, HARI_1)).toEqual({ ok: false, alasan: "KUOTA_HABIS" });

    expect(db.tables.pemakaian.filter((p) => p.jenis === "paket")).toHaveLength(20);
  });

  it("sisa paket terbawa ke hari berikutnya, gratis hari baru dipakai lebih dulu", async () => {
    const db = buatFakeDb();
    lunaskanPayment(db);
    for (let i = 1; i <= 7; i++) await mulaiSesi(db, HARI_1); // 5 gratis + 2 paket

    expect(await mulaiSesi(db, HARI_2)).toEqual({ ok: true, jenis: "gratis" });
  });

  it("payment yang belum lunas atau milik user lain tidak dihitung", async () => {
    const db = buatFakeDb();
    db.tables.payments.push({ id: crypto.randomUUID(), user_id: SINTA, status: "menunggu" });
    lunaskanPayment(db, "22222222-2222-4222-8222-222222222222");

    for (let i = 1; i <= 5; i++) await mulaiSesi(db, HARI_1);
    expect(await mulaiSesi(db, HARI_1)).toEqual({ ok: false, alasan: "KUOTA_HABIS" });
  });
});
