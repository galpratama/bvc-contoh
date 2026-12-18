import { test } from "node:test";
import assert from "node:assert/strict";
import {
  daftarSlot,
  formatJamSlot,
  formatJamWIB,
  formatTanggal,
  menitSekarangWIB,
  slotHariIni,
  slotSudahLewat,
  slotValid,
  tanggalHariIniWIB,
} from "./waktu.ts";

// Instan dalam WIB, ditulis dengan offset eksplisit supaya tidak bergantung TZ proses.
const wib = (s: string) => new Date(`${s}+07:00`);

test("daftar slot berisi 07.00 sampai 10.45, total 16", () => {
  const slot = daftarSlot();
  assert.equal(slot.length, 16);
  assert.equal(slot[0], "07:00");
  assert.equal(slot[1], "07:15");
  assert.equal(slot[15], "10:45");
  assert.ok(!slot.includes("11:00"));
});

test("pukul 23.30 UTC dihitung sebagai tanggal berikutnya di WIB", () => {
  assert.equal(tanggalHariIniWIB(new Date("2026-12-18T23:30:00Z")), "2026-12-19");
});

test("batas tengah malam WIB = 17.00 UTC", () => {
  assert.equal(tanggalHariIniWIB(new Date("2026-12-18T16:59:59Z")), "2026-12-18");
  assert.equal(tanggalHariIniWIB(new Date("2026-12-18T17:00:00Z")), "2026-12-19");
  // Pergantian bulan dan tahun.
  assert.equal(tanggalHariIniWIB(new Date("2026-12-31T17:00:00Z")), "2027-01-01");
});

test("tanggal WIB sama dengan Intl Asia/Jakarta", () => {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  for (const iso of [
    "2026-12-18T00:00:00Z",
    "2026-12-18T16:59:00Z",
    "2026-12-18T17:00:00Z",
    "2026-12-18T23:30:00Z",
    "2027-02-28T18:00:00Z",
    "2028-02-29T10:00:00Z",
  ]) {
    const d = new Date(iso);
    assert.equal(tanggalHariIniWIB(d), fmt.format(d), iso);
  }
});

test("menit sekarang WIB", () => {
  assert.equal(menitSekarangWIB(new Date("2026-12-18T01:05:00Z")), 8 * 60 + 5);
  assert.equal(menitSekarangWIB(wib("2026-12-18T00:00:00")), 0);
});

test("pukul 08.05 WIB: slot 08.15 ke bawah tertutup, 08.30 terbuka", () => {
  const now = new Date("2026-12-18T01:05:00Z"); // 08.05 WIB
  for (const s of ["07:00", "07:45", "08:00", "08:15"]) {
    assert.equal(slotSudahLewat(s, now), true, s);
  }
  for (const s of ["08:30", "08:45", "10:45"]) {
    assert.equal(slotSudahLewat(s, now), false, s);
  }
});

test("batas inklusif: pukul 08.15 WIB slot 08.30 tertutup, 08.14:59 masih terbuka", () => {
  assert.equal(slotSudahLewat("08:30", wib("2026-12-18T08:15:00")), true);
  assert.equal(slotSudahLewat("08:30", wib("2026-12-18T08:14:59")), false);
});

test("slotHariIni di berbagai jam", () => {
  const terbuka = (now: Date) => slotHariIni(now).filter((s) => !s.lewat).length;
  assert.equal(slotHariIni(wib("2026-12-18T05:00:00")).length, 16);
  assert.equal(terbuka(wib("2026-12-18T05:00:00")), 16);
  assert.equal(terbuka(wib("2026-12-18T10:29:00")), 1); // hanya 10.45
  assert.equal(terbuka(wib("2026-12-18T10:31:00")), 0);
  // 23.30 UTC = 06.30 WIB hari berikutnya: semua terbuka.
  assert.equal(terbuka(new Date("2026-12-18T23:30:00Z")), 16);
  // 08.05 WIB: 08.30 s.d. 10.45 = 10 slot terbuka.
  const s = slotHariIni(new Date("2026-12-18T01:05:00Z"));
  assert.deepEqual(s.find((x) => !x.lewat), { jam: "08:30", lewat: false });
  assert.equal(s.filter((x) => !x.lewat).length, 10);
});

test("slotValid", () => {
  for (const s of daftarSlot()) assert.equal(slotValid(s), true, s);
  for (const s of ["11:00", "06:45", "07:10", "7:00", "07:00:00", "", null, 700]) {
    assert.equal(slotValid(s), false, String(s));
  }
});

test("formatJamSlot", () => {
  assert.equal(formatJamSlot("08:15"), "08.15");
  assert.equal(formatJamSlot("10:45:00"), "10.45");
});

test("formatTanggal: tanggal kalender Bahasa Indonesia, tidak bergeser zona waktu", () => {
  assert.equal(formatTanggal("2026-12-18"), "Jumat, 18 Desember 2026");
  assert.equal(formatTanggal("2027-01-03"), "Minggu, 3 Januari 2027");
  assert.equal(formatTanggal("2028-02-29"), "Selasa, 29 Februari 2028");
  for (const x of ["2026-02-30", "2026-13-01", "18-12-2026", "", "2026-12-18T00:00"]) {
    assert.equal(formatTanggal(x), null, x);
  }
});

test("formatJamWIB: instan UTC ditampilkan sebagai jam WIB", () => {
  assert.equal(formatJamWIB("2026-12-18T00:30:00Z"), "07.30");
  assert.equal(formatJamWIB("2026-12-18T00:12:59.999999+00:00"), "07.12");
  assert.equal(formatJamWIB("2026-12-18T17:05:00Z"), "00.05");
  assert.equal(formatJamWIB("2026-12-18T08:05:00+07:00"), "08.05");
  assert.equal(formatJamWIB("bukan tanggal"), null);
});
