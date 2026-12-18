import { test } from "node:test";
import assert from "node:assert/strict";
import { formatRupiah } from "./rupiah.ts";

test("format Rp tanpa spasi dengan titik ribuan", () => {
  assert.equal(formatRupiah(25000), "Rp25.000");
  assert.equal(formatRupiah(20000), "Rp20.000");
  assert.equal(formatRupiah(70000), "Rp70.000");
  assert.equal(formatRupiah(1000), "Rp1.000");
  assert.equal(formatRupiah(1250000), "Rp1.250.000");
  assert.equal(formatRupiah(100000000), "Rp100.000.000");
});

test("angka di bawah seribu dan nol tanpa pemisah", () => {
  assert.equal(formatRupiah(999), "Rp999");
  assert.equal(formatRupiah(0), "Rp0");
});

test("tidak ada spasi atau NBSP", () => {
  assert.doesNotMatch(formatRupiah(25000), /[\s  ]/);
});

test("menolak harga bukan integer atau negatif", () => {
  assert.throws(() => formatRupiah(-1), RangeError);
  assert.throws(() => formatRupiah(2500.5), RangeError);
  assert.throws(() => formatRupiah(Number.NaN), RangeError);
});
