import { test } from "node:test";
import assert from "node:assert/strict";
import {
  MAKS_NAMA,
  PESAN,
  dariFormData,
  normalisasiNomorWa,
  validasiPelanggan,
} from "./pelanggan.ts";

const NORMAL = "6281234567890";

test("08, 628, dan +628 dinormalisasi ke format yang sama", () => {
  for (const n of ["081234567890", "6281234567890", "+6281234567890"]) {
    assert.equal(normalisasiNomorWa(n), NORMAL, n);
  }
});

test("spasi, tanda hubung, titik, dan kurung diabaikan", () => {
  for (const n of ["0812-3456-7890", "0812 3456 7890", "+62 812-3456-7890", "(0812) 3456.7890"]) {
    assert.equal(normalisasiNomorWa(n), NORMAL, n);
  }
});

test("panjang 10-13 digit (format 08) diterima, di luar itu ditolak", () => {
  assert.equal(normalisasiNomorWa("0812345678"), "62812345678"); // 10 digit
  assert.equal(normalisasiNomorWa("0812345678901"), "62812345678901"); // 13 digit
  assert.equal(normalisasiNomorWa("081234567"), null); // 9 digit
  assert.equal(normalisasiNomorWa("08123456789012"), null); // 14 digit
});

test("nomor bukan Indonesia atau bukan seluler ditolak", () => {
  for (const n of ["0712345678", "12345", "+6271234567890", "6271234567890", "81234567890",
    "+62081234567890", "0812345678a", "++6281234567890", "ⅰ812345678", "０８１２３４５６７８９０"]) {
    assert.equal(normalisasiNomorWa(n), null, n);
  }
});

test("input sangat panjang ditolak tanpa diproses", () => {
  assert.equal(normalisasiNomorWa("0812 " + " ".repeat(40) + "34567890"), null);
});

test("data valid: nama dirapikan, nomor dinormalisasi", () => {
  assert.deepEqual(validasiPelanggan({ nama: "  Budi   Santoso ", whatsapp: " +62 812-3456-7890 " }), {
    ok: true,
    data: { nama: "Budi Santoso", nomorWhatsapp: NORMAL },
  });
});

test("field kosong ditolak dengan pesan Bahasa Indonesia", () => {
  assert.deepEqual(validasiPelanggan({ nama: "", whatsapp: "" }), {
    ok: false,
    errors: { nama: PESAN.namaKosong, whatsapp: PESAN.waKosong },
  });
  assert.deepEqual(validasiPelanggan({ nama: "   ", whatsapp: "  " }), {
    ok: false,
    errors: { nama: "Nama wajib diisi.", whatsapp: "Nomor WhatsApp wajib diisi." },
  });
});

test("0712345678 dan 12345 ditolak dengan pesan yang menyebut 08/628/+628", () => {
  for (const wa of ["0712345678", "12345"]) {
    const h = validasiPelanggan({ nama: "Budi", whatsapp: wa });
    assert.equal(h.ok, false);
    assert.ok(!h.ok && h.errors.whatsapp === PESAN.waTidakValid);
    assert.match(PESAN.waTidakValid, /08, 628, atau \+628/);
    assert.ok(!h.ok && h.errors.nama === undefined);
  }
});

test("nama: batas 100 karakter dihitung per code point", () => {
  assert.equal(validasiPelanggan({ nama: "a".repeat(MAKS_NAMA), whatsapp: NORMAL }).ok, true);
  assert.equal(validasiPelanggan({ nama: "☕".repeat(MAKS_NAMA), whatsapp: NORMAL }).ok, true);
  assert.equal(validasiPelanggan({ nama: "Ayu Lestari Ñandú", whatsapp: NORMAL }).ok, true);
  const panjang = validasiPelanggan({ nama: "a".repeat(MAKS_NAMA + 1), whatsapp: NORMAL });
  assert.deepEqual(panjang, { ok: false, errors: { nama: PESAN.namaPanjang } });
});

test("nama dengan karakter kontrol ditolak", () => {
  const h = validasiPelanggan({ nama: "Budi\u0000", whatsapp: NORMAL });
  assert.deepEqual(h, { ok: false, errors: { nama: PESAN.namaTidakValid } });
});

test("nilai bukan string dianggap kosong", () => {
  const h = validasiPelanggan({ nama: 123, whatsapp: { nomor: NORMAL } });
  assert.deepEqual(h, { ok: false, errors: { nama: PESAN.namaKosong, whatsapp: PESAN.waKosong } });
});

test("FormData: valid, field hilang, dan field berupa File", () => {
  const fd = new FormData();
  fd.set("nama", "Budi");
  fd.set("whatsapp", "081234567890");
  assert.deepEqual(dariFormData(fd), { ok: true, data: { nama: "Budi", nomorWhatsapp: NORMAL } });

  assert.deepEqual(dariFormData(new FormData()), {
    ok: false,
    errors: { nama: PESAN.namaKosong, whatsapp: PESAN.waKosong },
  });

  const file = new FormData();
  file.set("nama", new Blob(["Budi"]), "nama.txt");
  file.set("whatsapp", new Blob(["081234567890"]), "wa.txt");
  assert.deepEqual(dariFormData(file), {
    ok: false,
    errors: { nama: PESAN.namaKosong, whatsapp: PESAN.waKosong },
  });
});
