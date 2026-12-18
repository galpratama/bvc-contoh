import { test } from "node:test";
import assert from "node:assert/strict";
import { PESAN_KIRIM, gagal, keKonfirmasi, keTerkirim, kodeErrorRpc, tokenValid, validasiKiriman } from "./kirim-pesanan.ts";
import { keItemsRpc, tambah } from "./keranjang.ts";

const KUNCI = "0b7e1c2a-4d5f-4a6b-8c9d-0e1f2a3b4c5d";
const TOKEN = "5f0c2b9e-1a2b-4c3d-8e4f-a0b1c2d3e4f5";
const valid = () => ({
  nama: "  Budi   Santoso ",
  whatsapp: "0812-3456-7890",
  jamSlot: "08:30",
  keranjang: { 1: 2, 3: 1 } as Record<number, number>,
  kunci: KUNCI,
});

test("kiriman valid dinormalisasi: nama dirapikan, WA 628..., item dari keranjang", () => {
  const h = validasiKiriman(valid());
  assert.ok(h.ok);
  assert.deepEqual(h.data, {
    nama: "Budi Santoso",
    nomorWhatsapp: "6281234567890",
    jamSlot: "08:30",
    items: [
      { menu_item_id: 1, jumlah: 2 },
      { menu_item_id: 3, jumlah: 1 },
    ],
    kunci: KUNCI,
  });
});

test("format item sama dengan keItemsRpc dari lib/keranjang.ts", () => {
  const k = tambah(tambah(tambah({}, 1), 1), 3);
  const h = validasiKiriman({ ...valid(), keranjang: k });
  assert.ok(h.ok);
  assert.deepEqual(h.data.items, keItemsRpc(k));
});

test("bukan objek ditolak", () => {
  for (const x of [null, undefined, "x", 1, [], [valid()]]) {
    assert.equal(validasiKiriman(x).ok, false, JSON.stringify(x));
  }
});

test("data pelanggan tidak valid ditolak dengan error per field", () => {
  const h = validasiKiriman({ ...valid(), nama: " ", whatsapp: "0712345678" });
  assert.equal(h.ok, false);
  assert.ok(!h.ok && h.errors?.nama && h.errors?.whatsapp);
});

test("slot di luar daftar ditolak", () => {
  for (const jamSlot of ["11:00", "08:10", "8:30", "08:30:00", "", null, 830]) {
    assert.equal(validasiKiriman({ ...valid(), jamSlot }).ok, false, String(jamSlot));
  }
});

test("keranjang kosong, jumlah 0/negatif/pecahan/di atas 20, atau id tidak valid ditolak", () => {
  const salah: unknown[] = [
    {},
    [],
    null,
    { 1: 0 },
    { 1: -1 },
    { 1: 1.5 },
    { 1: 21 },
    { 1: "2" },
    { 0: 1 },
    { "-1": 1 },
    { abc: 1 },
    { "01": 1 },
    Object.fromEntries(Array.from({ length: 51 }, (_, i) => [i + 1, 1])),
  ];
  for (const keranjang of salah) {
    assert.equal(validasiKiriman({ ...valid(), keranjang }).ok, false, JSON.stringify(keranjang));
  }
  assert.ok(validasiKiriman({ ...valid(), keranjang: { 1: 20 } }).ok, "20 masih boleh");
});

test("field harga dari klien tidak ikut terkirim", () => {
  const h = validasiKiriman({ ...valid(), total: 1, harga: 1 });
  assert.ok(h.ok);
  assert.deepEqual(Object.keys(h.data.items[0]).sort(), ["jumlah", "menu_item_id"]);
  assert.ok(!("total" in h.data) && !("harga" in h.data));
});

test("kunci wajib UUID", () => {
  for (const kunci of [undefined, "", "abc", 123, `${KUNCI}x`]) {
    assert.equal(validasiKiriman({ ...valid(), kunci }).ok, false, String(kunci));
  }
  const h = validasiKiriman({ ...valid(), kunci: KUNCI.toUpperCase() });
  assert.ok(h.ok && h.data.kunci === KUNCI, "huruf besar dinormalisasi");
});

test("kode error RPC dipetakan, error lain jadi 'gagal'", () => {
  assert.equal(kodeErrorRpc("slot_penuh"), "slot_penuh");
  assert.equal(kodeErrorRpc("slot_lewat"), "slot_lewat");
  assert.equal(kodeErrorRpc("menu_tidak_valid"), "menu_tidak_valid");
  assert.equal(kodeErrorRpc("item_tidak_valid"), "data_tidak_valid");
  assert.equal(kodeErrorRpc("slot_tidak_valid"), "data_tidak_valid");
  assert.equal(kodeErrorRpc("connection refused"), "gagal");
  assert.equal(kodeErrorRpc(undefined), "gagal");
  assert.deepEqual(gagal("slot_penuh"), { ok: false, kode: "slot_penuh", pesan: PESAN_KIRIM.slot_penuh });
  for (const p of Object.values(PESAN_KIRIM)) assert.match(p, /\.$/);
});

test("hasil create_order dipetakan ke data tampilan", () => {
  const r = {
    id: "x",
    token: TOKEN,
    nomor_pesanan: "A-007",
    tanggal_ambil: "2026-12-18",
    jam_slot: "08:30",
    total_harga: 70000,
    status: "baru",
    items: [
      { menu_item_id: 1, nama: "Kopi Susu", jumlah: 2, harga_saat_pesan: 25000 },
      { menu_item_id: 3, nama: "Americano", jumlah: 1, harga_saat_pesan: 20000 },
    ],
  };
  assert.deepEqual(keTerkirim(r), {
    token: TOKEN,
    nomorPesanan: "A-007",
    tanggalAmbil: "2026-12-18",
    jamSlot: "08:30",
    totalHarga: 70000,
    items: [
      { nama: "Kopi Susu", jumlah: 2, harga: 25000 },
      { nama: "Americano", jumlah: 1, harga: 20000 },
    ],
  });
  assert.equal(keTerkirim(null), null);
  assert.equal(keTerkirim({ ...r, jam_slot: "25:00" }), null);
  assert.equal(keTerkirim({ ...r, items: [{ nama: 1 }] }), null);
  assert.equal(keTerkirim({ ...r, total_harga: "70000" }), null);
});

test("hasil create_order tanpa token UUID ditolak", () => {
  const r = {
    token: TOKEN,
    nomor_pesanan: "A-001",
    tanggal_ambil: "2026-12-18",
    jam_slot: "08:30",
    total_harga: 25000,
    items: [{ nama: "Kopi Susu", jumlah: 1, harga_saat_pesan: 25000 }],
  };
  assert.ok(keTerkirim(r));
  assert.equal(keTerkirim({ ...r, token: TOKEN.toUpperCase() })?.token, TOKEN, "token dinormalisasi huruf kecil");
  for (const token of [undefined, null, "", "A-001", 1, "5f0c2b9e1a2b4c3d8e4fa0b1c2d3e4f5"]) {
    assert.equal(keTerkirim({ ...r, token }), null, String(token));
  }
});

test("hasil lihat_pesanan (tanpa token) dipetakan untuk halaman konfirmasi", () => {
  const r = {
    nomor_pesanan: "A-001",
    tanggal_ambil: "2026-12-18",
    jam_slot: "07:15",
    total_harga: 25000,
    status: "baru",
    items: [{ menu_item_id: 1, nama: "Kopi Susu", jumlah: 1, harga_saat_pesan: 25000 }],
  };
  assert.deepEqual(keKonfirmasi(r), {
    nomorPesanan: "A-001",
    tanggalAmbil: "2026-12-18",
    jamSlot: "07:15",
    totalHarga: 25000,
    items: [{ nama: "Kopi Susu", jumlah: 1, harga: 25000 }],
  });
  assert.equal(keKonfirmasi({ ...r, tanggal_ambil: "kemarin" })?.tanggalAmbil, null);
  assert.equal(keKonfirmasi(null), null);
  assert.equal(keKonfirmasi([r]), null);
});

test("tokenValid hanya menerima UUID, bukan nomor pesanan atau angka", () => {
  assert.ok(tokenValid(TOKEN));
  assert.ok(tokenValid(TOKEN.toUpperCase()));
  for (const x of ["A-001", "1", "", " " + TOKEN, TOKEN + "x", "../" + TOKEN, null, 1, undefined]) {
    assert.equal(tokenValid(x), false, String(x));
  }
});

// --- Anti-spam (item 16) ---

const hdr = (o: Record<string, string>) => new Headers(o);

test("sumberDariHeader: hanya cf-connecting-ip, bukan x-forwarded-for", async () => {
  const { sumberDariHeader, SUMBER_TANPA_IP } = await import("./kirim-pesanan.ts");
  assert.equal(sumberDariHeader(hdr({ "cf-connecting-ip": " 203.0.113.7 " })), "203.0.113.7");
  assert.equal(sumberDariHeader(hdr({ "cf-connecting-ip": "2001:DB8::1" })), "2001:db8::1");
  assert.equal(sumberDariHeader(hdr({ "x-forwarded-for": "203.0.113.7" })), SUMBER_TANPA_IP);
  assert.equal(sumberDariHeader(hdr({})), SUMBER_TANPA_IP);
  for (const palsu of ["", "abc;drop", "1.2.3.4, 5.6.7.8", "x".repeat(50), "1".repeat(46)]) {
    assert.equal(sumberDariHeader(hdr({ "cf-connecting-ip": palsu })), SUMBER_TANPA_IP, palsu);
  }
});

test("hashSumber: hex 64 karakter, deterministik, berbeda per IP, tidak memuat IP", async () => {
  const { hashSumber } = await import("./kirim-pesanan.ts");
  const a = await hashSumber("203.0.113.7");
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(a, await hashSumber("203.0.113.7"));
  assert.notEqual(a, await hashSumber("203.0.113.8"));
  assert.ok(!a.includes("203"));
});

test("kode error anti-spam dari create_order dikenali dengan pesan sopan", () => {
  assert.equal(kodeErrorRpc("terlalu_sering"), "terlalu_sering");
  assert.equal(kodeErrorRpc("nomor_sudah_pesan"), "nomor_sudah_pesan");
  assert.match(PESAN_KIRIM.terlalu_sering, /^Maaf/);
  assert.match(PESAN_KIRIM.terlalu_sering, /10 menit/);
  assert.match(PESAN_KIRIM.nomor_sudah_pesan, /Pilih jam ambil lain/);
  // Kode internal lain tetap jadi 'gagal'.
  assert.equal(kodeErrorRpc("sumber_tidak_valid"), "gagal");
});
