"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { BATAS_JAWABAN, DAFTAR_POSISI, JUMLAH_PERTANYAAN, panjangJawaban } from "@/lib/interview";

type Tanya = { nomor: number; pertanyaan: string };
type Selesai = { nomor: number; pertanyaan: string; jawaban: string; feedback: string };

type Tahap =
  | { jenis: "pilih" }
  | { jenis: "tanya"; sessionId: string; posisi: string; aktif: Tanya; riwayat: Selesai[] }
  | { jenis: "selesai"; posisi: string; riwayat: Selesai[]; ringkasan: string };

class BelumLogin extends Error {}

async function panggil(body: unknown) {
  const res = await fetch("/api/interview", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new BelumLogin("Sesi login habis.");
  if (!res.ok) throw new Error(data.error ?? "Terjadi kesalahan. Coba lagi.");
  return data;
}

export function LatihanClient() {
  const router = useRouter();
  const [tahap, setTahap] = useState<Tahap>({ jenis: "pilih" });
  const [posisi, setPosisi] = useState<string>(DAFTAR_POSISI[0]);
  const [jawaban, setJawaban] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function tanganiError(e: unknown) {
    if (e instanceof BelumLogin) {
      router.push("/login?next=/latihan");
      return;
    }
    setError((e as Error).message);
  }

  async function mulai() {
    setMemuat(true);
    setError(null);
    try {
      const data = await panggil({ aksi: "mulai", posisi });
      setTahap({
        jenis: "tanya",
        sessionId: data.session_id,
        posisi,
        aktif: { nomor: data.nomor, pertanyaan: data.pertanyaan },
        riwayat: [],
      });
    } catch (e) {
      tanganiError(e);
    } finally {
      setMemuat(false);
    }
  }

  async function kirim() {
    if (tahap.jenis !== "tanya") return;
    setMemuat(true);
    setError(null);
    try {
      const data = await panggil({ aksi: "jawab", session_id: tahap.sessionId, jawaban });
      const baru: Selesai = { ...tahap.aktif, jawaban: jawaban.trim(), feedback: data.feedback };
      const riwayat = [...tahap.riwayat, baru];
      setJawaban("");
      if (data.selesai) {
        setTahap({ jenis: "selesai", posisi: tahap.posisi, riwayat, ringkasan: data.ringkasan });
      } else {
        setTahap({ ...tahap, riwayat, aktif: { nomor: data.nomor, pertanyaan: data.pertanyaan } });
      }
    } catch (e) {
      tanganiError(e);
    } finally {
      setMemuat(false);
    }
  }

  const panjang = panjangJawaban(jawaban.trim());
  const terlaluPanjang = panjang > BATAS_JAWABAN;

  if (tahap.jenis === "pilih") {
    return (
      <section className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">
          <span className="text-sm font-medium">Posisi yang ingin dilatih</span>
          <select
            value={posisi}
            onChange={(e) => setPosisi(e.target.value)}
            className="rounded-md border border-current/20 bg-transparent px-3 py-2"
          >
            {DAFTAR_POSISI.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <button
          type="button"
          onClick={mulai}
          disabled={memuat}
          className="w-fit rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
        >
          {memuat ? "Menyiapkan pertanyaan…" : "Mulai latihan"}
        </button>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      </section>
    );
  }

  return (
    <section className="flex flex-col gap-6">
      <p className="text-sm opacity-70">Posisi: {tahap.posisi}</p>

      {tahap.riwayat.map((r) => (
        <article key={r.nomor} className="flex flex-col gap-2 rounded-md border border-current/15 p-4">
          <h2 className="font-medium">
            Pertanyaan {r.nomor}: {r.pertanyaan}
          </h2>
          <p className="whitespace-pre-wrap text-sm opacity-80">{r.jawaban}</p>
          <p className="rounded bg-current/5 p-3 text-sm">
            <strong>Feedback:</strong> {r.feedback}
          </p>
        </article>
      ))}

      {tahap.jenis === "tanya" && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            kirim();
          }}
          className="flex flex-col gap-3"
        >
          <h2 className="text-lg font-semibold">
            Pertanyaan {tahap.aktif.nomor} dari {JUMLAH_PERTANYAAN}
          </h2>
          <p>{tahap.aktif.pertanyaan}</p>
          <textarea
            value={jawaban}
            onChange={(e) => setJawaban(e.target.value)}
            rows={7}
            placeholder="Tulis jawabanmu di sini…"
            className="rounded-md border border-current/20 bg-transparent px-3 py-2"
          />
          <div className="flex items-center justify-between text-sm">
            <span className={terlaluPanjang ? "text-red-600" : "opacity-60"}>
              {panjang.toLocaleString("id-ID")} / {BATAS_JAWABAN.toLocaleString("id-ID")} karakter
            </span>
            <button
              type="submit"
              disabled={memuat || panjang === 0 || terlaluPanjang}
              className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
            >
              {memuat ? "Menilai…" : "Kirim jawaban"}
            </button>
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        </form>
      )}

      {tahap.jenis === "selesai" && (
        <div className="flex flex-col gap-3 rounded-md border border-current/25 p-4">
          <h2 className="text-lg font-semibold">Ringkasan sesi</h2>
          <p className="whitespace-pre-wrap">{tahap.ringkasan}</p>
          <button
            type="button"
            onClick={() => {
              setTahap({ jenis: "pilih" });
              setError(null);
            }}
            className="w-fit rounded-md bg-foreground px-4 py-2 font-medium text-background"
          >
            Latihan lagi
          </button>
        </div>
      )}
    </section>
  );
}
