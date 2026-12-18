// Utilitas tanggal dan slot ambil. Semua perhitungan dalam WIB (Asia/Jakarta).
//
// Server Cloudflare Workers berjalan di UTC, jadi jangan pernah memakai
// getHours()/getDate()/toLocaleDateString() tanpa zona waktu. Di sini WIB
// dihitung dengan offset tetap UTC+7: Indonesia tidak memakai DST, sehingga
// hasilnya sama di Node maupun Workers dan tidak bergantung TZ proses atau
// data ICU.
//
// Asumsi (PRD bagian 11 no. 1-2, test-list item 6):
// - Slot 15 menit dari 07.00 sampai 10.45 (16 slot), sama dengan constraint
//   orders_jam_slot_valid di database.
// - Slot dianggap sudah lewat kalau jamnya <= waktu sekarang + 15 menit.

export const ZONA_WAKTU = "Asia/Jakarta";
export const OFFSET_WIB_MENIT = 7 * 60;
export const SLOT_PERTAMA = "07:00";
export const SLOT_TERAKHIR = "10:45";
export const INTERVAL_SLOT_MENIT = 15;
export const BATAS_PESAN_MENIT = 15;

export type SlotHariIni = { jam: string; lewat: boolean };

/** Date yang komponen UTC-nya (getUTC*) adalah jam dinding WIB. */
function keWIB(now: Date): Date {
  return new Date(now.getTime() + OFFSET_WIB_MENIT * 60_000);
}

function duaDigit(n: number): string {
  return String(n).padStart(2, "0");
}

/** 'HH:MM' -> menit sejak 00.00. Tidak memvalidasi; pakai slotValid() untuk input luar. */
function keMenit(jam: string): number {
  const [h, m] = jam.split(":").map(Number);
  return h * 60 + m;
}

function dariMenit(menit: number): string {
  return `${duaDigit(Math.floor(menit / 60))}:${duaDigit(menit % 60)}`;
}

/** Tanggal hari ini di WIB, format 'YYYY-MM-DD' (sama dengan kolom date Postgres). */
export function tanggalHariIniWIB(now: Date = new Date()): string {
  const w = keWIB(now);
  return `${w.getUTCFullYear()}-${duaDigit(w.getUTCMonth() + 1)}-${duaDigit(w.getUTCDate())}`;
}

/** Jumlah menit sejak 00.00 WIB. */
export function menitSekarangWIB(now: Date = new Date()): number {
  const w = keWIB(now);
  return w.getUTCHours() * 60 + w.getUTCMinutes();
}

/** Semua slot ambil, format 'HH:MM': '07:00', '07:15', ..., '10:45'. */
export function daftarSlot(): string[] {
  const slot: string[] = [];
  for (
    let m = keMenit(SLOT_PERTAMA);
    m <= keMenit(SLOT_TERAKHIR);
    m += INTERVAL_SLOT_MENIT
  ) {
    slot.push(dariMenit(m));
  }
  return slot;
}

/** True kalau slot ada di daftarSlot() (format persis 'HH:MM'). */
export function slotValid(slot: unknown): slot is string {
  return typeof slot === "string" && daftarSlot().includes(slot);
}

/**
 * True kalau slot sudah tidak bisa dipilih: jamnya <= sekarang + BATAS_PESAN_MENIT.
 * Hanya berlaku untuk tanggal hari ini (pesanan hanya untuk hari yang sama).
 * Perhitungan detik diabaikan: pukul 08.14:59 masih menit 08.14.
 */
export function slotSudahLewat(slot: string, now: Date = new Date()): boolean {
  return keMenit(slot) <= menitSekarangWIB(now) + BATAS_PESAN_MENIT;
}

/** Daftar slot hari ini beserta penanda sudah lewat. Kuota/penuh digabung di pemanggil. */
export function slotHariIni(now: Date = new Date()): SlotHariIni[] {
  return daftarSlot().map((jam) => ({ jam, lewat: slotSudahLewat(jam, now) }));
}

/** '08:15' -> '08.15' untuk tampilan Bahasa Indonesia. */
export function formatJamSlot(slot: string): string {
  return slot.slice(0, 5).replace(":", ".");
}

const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/**
 * '2026-12-18' -> 'Jumat, 18 Desember 2026'. Tanggal kalender (tanpa jam),
 * jadi dihitung di UTC supaya tidak bergeser oleh zona waktu server. Tanpa
 * Intl supaya hasilnya sama di Node dan Workers. null kalau format salah.
 */
export function formatTanggal(tanggal: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(tanggal);
  if (!m) return null;
  const [t, b, h] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const d = new Date(Date.UTC(t, b - 1, h));
  if (d.getUTCFullYear() !== t || d.getUTCMonth() !== b - 1 || d.getUTCDate() !== h) return null;
  return `${NAMA_HARI[d.getUTCDay()]}, ${h} ${NAMA_BULAN[b - 1]} ${t}`;
}

/**
 * Instan (ISO dari timestamptz Postgres) -> jam dinding WIB 'HH.MM'.
 * Dipakai untuk "dipesan 07.12" di daftar pesanan Rina (item 17).
 * null kalau tidak bisa dibaca.
 */
export function formatJamWIB(iso: string): string | null {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const w = keWIB(new Date(t));
  return `${duaDigit(w.getUTCHours())}.${duaDigit(w.getUTCMinutes())}`;
}
