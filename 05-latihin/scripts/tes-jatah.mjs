import { createClient } from "@supabase/supabase-js";

const GRATIS_TERPAKAI = 4;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secretKey = process.env.SUPABASE_SECRET_KEY;
if (!url || !secretKey) {
  console.error("Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY di .env.local dulu.");
  process.exit(1);
}

const db = createClient(url, secretKey, { auth: { persistSession: false, autoRefreshToken: false } });

function ambil({ data, error }) {
  if (error) throw new Error(error.message);
  return data;
}

async function buatSesi(userId) {
  const sesi = ambil(
    await db.from("sessions").insert({ user_id: userId, posisi: "Tes jatah" }).select("id").single(),
  );
  return sesi.id;
}

async function pakai(userId, sessionId) {
  return ambil(await db.rpc("pakai_jatah", { p_user: userId, p_session: sessionId }));
}

async function klaim(userId, sessionId, nomor) {
  return ambil(
    await db.rpc("klaim_jawaban", {
      p_user: userId,
      p_session: sessionId,
      p_nomor: nomor,
      p_jawaban: "Jawaban tes",
    }),
  );
}

const bersamaan = (jumlah, kerja) => Promise.all(Array.from({ length: jumlah }, kerja));

function cek(nama, dapat, harap) {
  const lolos = dapat === harap;
  console.log(`${lolos ? "LOLOS" : "GAGAL"}  ${nama}: ${dapat}, harusnya ${harap}`);
  if (!lolos) process.exitCode = 1;
}

const { user } = ambil(
  await db.auth.admin.createUser({
    email: `tes-jatah-${crypto.randomUUID()}@latihin.test`,
    email_confirm: true,
  }),
);

try {
  for (let i = 0; i < GRATIS_TERPAKAI; i++) await pakai(user.id, await buatSesi(user.id));

  const daftarSesi = await bersamaan(10, () => buatSesi(user.id));
  const jatah = await Promise.all(daftarSesi.map((id) => pakai(user.id, id)));
  cek("Sisa 1 jatah, 10 permintaan bersamaan, sesi yang lolos", jatah.filter((h) => h !== "habis").length, 1);

  const sesi = daftarSesi[jatah.findIndex((h) => h !== "habis")];
  ambil(await db.from("sessions").update({ pertanyaan_aktif: "Pertanyaan tes" }).eq("id", sesi));

  cek("Sesi dibuka user lain", await klaim(crypto.randomUUID(), sesi, 1), "tidak_ada");
  cek("Nomor 6", await klaim(user.id, sesi, 6), "sudah_dijawab");

  for (const [nama, harap] of [["pertama", 1], ["ulang ke-1", 1], ["ulang ke-2", 1], ["ulang ke-3", 0]]) {
    const hasil = await bersamaan(20, () => klaim(user.id, sesi, 1));
    cek(`20 jawaban nomor 1 bersamaan, ${nama}, yang boleh memanggil AI`, hasil.filter((h) => h === "boleh").length, harap);
    ambil(await db.from("answers").update({ status: "gagal" }).eq("session_id", sesi).eq("nomor", 1));
  }
} finally {
  ambil(await db.auth.admin.deleteUser(user.id));
}
