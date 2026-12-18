import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAKS_PER_ITEM,
  bisaLanjut,
  jumlahDari,
  jumlahItem,
  keItemsRpc,
  kurang,
  tambah,
  totalHarga,
  type Keranjang,
} from "./keranjang.ts";
import { formatRupiah } from "./rupiah.ts";

const menu = [
  { id: 1, nama: "Kopi Susu", harga: 25000 },
  { id: 2, nama: "Americano", harga: 20000 },
  { id: 3, nama: "Espresso", harga: 18000 },
];

test("2 Kopi Susu + 1 Americano = Rp70.000", () => {
  let k: Keranjang = {};
  k = tambah(k, 1);
  k = tambah(k, 1);
  k = tambah(k, 2);
  assert.equal(totalHarga(k, menu), 70000);
  assert.equal(formatRupiah(totalHarga(k, menu)), "Rp70.000");
  assert.equal(jumlahItem(k), 3);
  assert.deepEqual(keItemsRpc(k), [
    { menu_item_id: 1, jumlah: 2 },
    { menu_item_id: 2, jumlah: 1 },
  ]);
});

test("kurang dari 1 menghapus item, tidak jadi 0 atau negatif", () => {
  let k: Keranjang = tambah({}, 1);
  k = kurang(k, 1);
  assert.deepEqual(k, {});
  assert.equal(1 in k, false);
  k = kurang(k, 1);
  assert.deepEqual(k, {});
  assert.equal(jumlahDari(k, 1), 0);
});

test("kurang dari 2 menjadi 1", () => {
  const k = kurang(tambah(tambah({}, 2), 2), 2);
  assert.deepEqual(k, { 2: 1 });
});

test("kurang item yang tidak dipilih tidak mengubah item lain", () => {
  const k = tambah({}, 1);
  assert.deepEqual(kurang(k, 3), { 1: 1 });
});

test("tidak ada jumlah <= 0 setelah urutan tambah/kurang acak", () => {
  let k: Keranjang = {};
  const langkah = [1, -1, -1, 2, 2, -2, 3, -3, -3, 1, 1, -1];
  for (const l of langkah) k = l > 0 ? tambah(k, l) : kurang(k, -l);
  for (const v of Object.values(k)) assert.ok(v >= 1);
  assert.deepEqual(k, { 1: 1, 2: 1 });
});

test("bisaLanjut false kalau kosong, termasuk setelah item terakhir dihapus", () => {
  assert.equal(bisaLanjut({}), false);
  const k = tambah({}, 2);
  assert.equal(bisaLanjut(k), true);
  assert.equal(bisaLanjut(kurang(k, 2)), false);
});

test("jumlah dibatasi MAKS_PER_ITEM", () => {
  let k: Keranjang = {};
  for (let i = 0; i < MAKS_PER_ITEM + 5; i++) k = tambah(k, 1);
  assert.equal(jumlahDari(k, 1), MAKS_PER_ITEM);
});

test("tidak mengubah objek input", () => {
  const awal: Keranjang = Object.freeze({ 1: 1 });
  tambah(awal, 1);
  kurang(awal, 1);
  tambah(awal, 2);
  assert.deepEqual(awal, { 1: 1 });
});

test("total mengabaikan id yang tidak ada di menu", () => {
  assert.equal(totalHarga({ 99: 3, 3: 1 }, menu), 18000);
  assert.equal(totalHarga({}, menu), 0);
});
