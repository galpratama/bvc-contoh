import { describe, expect, it } from "vitest";

import { EMPTY_FILTERS, filtersToQuery, readFilters } from "../../src/lib/utils/task-filters";

describe("readFilters", () => {
  it("membaca kategori dari URL dan men-trim spasi", () => {
    const filters = readFilters(new URLSearchParams("category=%20Kerja%20&status=done"));
    expect(filters).toEqual({ q: "", status: "done", priority: "", category: "Kerja" });
  });

  it("mengabaikan kategori kosong atau lebih dari 50 karakter", () => {
    expect(readFilters(new URLSearchParams("category=%20%20")).category).toBe("");
    expect(readFilters(new URLSearchParams(`category=${"a".repeat(51)}`)).category).toBe("");
    expect(readFilters(new URLSearchParams(`category=${"a".repeat(50)}`)).category).toBe(
      "a".repeat(50),
    );
  });

  it("memakai default untuk status dan prioritas yang tidak valid", () => {
    expect(readFilters(new URLSearchParams("status=x&priority=urgent"))).toEqual(EMPTY_FILTERS);
  });
});

describe("filtersToQuery", () => {
  it("menghasilkan string kosong untuk filter default", () => {
    expect(filtersToQuery(EMPTY_FILTERS)).toBe("");
  });

  it("menyertakan kategori dengan encoding", () => {
    const qs = filtersToQuery({ ...EMPTY_FILTERS, category: "Rumah & Dapur" });
    expect(new URLSearchParams(qs.slice(1)).get("category")).toBe("Rumah & Dapur");
    expect(readFilters(new URLSearchParams(qs.slice(1))).category).toBe("Rumah & Dapur");
  });
});
