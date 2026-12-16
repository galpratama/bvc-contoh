import { describe, expect, it } from "vitest";

import { dueStatus, formatDate, todayISO } from "../../src/lib/utils/dates";

// 16 Des 2026, 23:30 waktu lokal: dekat pergantian hari, jadi zona waktu ikut teruji.
const now = new Date(2026, 11, 16, 23, 30);

describe("dueStatus", () => {
  it("tanggal kemarin = lewat tempo (ditandai merah)", () => {
    expect(dueStatus("2026-12-15", now)).toBe("overdue");
  });

  it("hari ini belum lewat tempo", () => {
    expect(dueStatus("2026-12-16", now)).toBe("today");
  });

  it("besok dan setelahnya", () => {
    expect(dueStatus("2026-12-17", now)).toBe("tomorrow");
    expect(dueStatus("2027-01-05", now)).toBe("upcoming");
  });

  it("menangani pergantian bulan dan tahun", () => {
    expect(dueStatus("2027-01-01", new Date(2026, 11, 31, 9))).toBe("tomorrow");
  });
});

describe("format tanggal", () => {
  it("todayISO memakai tanggal lokal, bukan UTC", () => {
    expect(todayISO(now)).toBe("2026-12-16");
  });

  it("formatDate dalam bahasa Indonesia", () => {
    expect(formatDate("2026-12-20")).toBe("20 Des 2026");
  });
});
