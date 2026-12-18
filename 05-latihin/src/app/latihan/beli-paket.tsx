"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { normalisasiNomorHp } from "@/lib/paket";

/**
 * Tombol "Beli 20 sesi". Mayar mewajibkan nama, email, dan nomor HP untuk invoice;
 * email diambil server dari akun yang login, jadi form hanya meminta nama + nomor HP.
 */
export function BeliPaket() {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  const [nama, setNama] = useState("");
  const [mobile, setMobile] = useState("");
  const [memuat, setMemuat] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function beli() {
    setError(null);
    if (!nama.trim()) return setError("Nama wajib diisi.");
    if (!normalisasiNomorHp(mobile)) return setError("Nomor HP tidak valid. Contoh: 081234567890.");

    setMemuat(true);
    try {
      const res = await fetch("/api/mayar/invoice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nama, mobile }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 401) {
        router.push("/login?next=/latihan");
        return;
      }
      if (!res.ok || typeof data.link !== "string") {
        setError(data.error ?? "Gagal membuat tagihan. Coba lagi.");
        setMemuat(false);
        return;
      }
      // Halaman pembayaran Mayar (domain luar).
      window.location.assign(data.link);
    } catch {
      setError("Koneksi terputus. Periksa internetmu lalu coba lagi.");
      setMemuat(false);
    }
  }

  if (!buka) {
    return (
      <button
        type="button"
        onClick={() => setBuka(true)}
        className="w-fit rounded-md bg-foreground px-4 py-2 font-medium text-background"
      >
        Beli 20 sesi
      </button>
    );
  }

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        beli();
      }}
      className="flex flex-col gap-3"
    >
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Nama lengkap</span>
        <input
          value={nama}
          onChange={(e) => setNama(e.target.value)}
          autoComplete="name"
          maxLength={100}
          required
          className="rounded-md border border-current/20 bg-transparent px-3 py-2"
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-sm font-medium">Nomor HP</span>
        <input
          value={mobile}
          onChange={(e) => setMobile(e.target.value)}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          placeholder="081234567890"
          maxLength={30}
          required
          className="rounded-md border border-current/20 bg-transparent px-3 py-2"
        />
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-600">
          {error}
        </p>
      )}
      <div className="flex items-center gap-3">
        <button
          type="submit"
          disabled={memuat}
          className="rounded-md bg-foreground px-4 py-2 font-medium text-background disabled:opacity-60"
        >
          {memuat ? "Membuat tagihan…" : "Lanjut ke pembayaran"}
        </button>
        <button type="button" onClick={() => setBuka(false)} className="text-sm underline">
          Batal
        </button>
      </div>
      <p className="text-xs opacity-60">
        Kamu akan diarahkan ke halaman pembayaran Mayar. Paket aktif setelah pembayaran terkonfirmasi.
      </p>
    </form>
  );
}
