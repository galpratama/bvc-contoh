import { describe, expect, it } from "vitest";
import { cekJatah, tanggalWIB, type Hitungan } from "@/lib/jatah";

// Simulasi pemakaian gratis per tanggal WIB, tanpa paket (paymentsLunas = 0).
function buatSimulasi() {
  const pemakaianGratis = new Map<string, number>();

  return function kirim(now: Date) {
    const tanggal = tanggalWIB(now);
    const h: Hitungan = {
      gratisHariIni: pemakaianGratis.get(tanggal) ?? 0,
      paymentsLunas: 0,
      paketTerpakai: 0,
    };
    const hasil = cekJatah(h);
    if (hasil.boleh && hasil.jenis === "gratis") {
      pemakaianGratis.set(tanggal, h.gratisHariIni + 1);
    }
    return hasil;
  };
}

describe("cekJatah", () => {
  // 18 Des 2026 10:00 WIB
  const hariIni = new Date("2026-12-18T03:00:00Z");

  it("kiriman ke-1 sampai ke-5 boleh", () => {
    const kirim = buatSimulasi();
    for (let ke = 1; ke <= 5; ke++) {
      const hasil = kirim(hariIni);
      expect(hasil.boleh, `kiriman ke-${ke}`).toBe(true);
      expect(hasil.jenis, `kiriman ke-${ke}`).toBe("gratis");
      expect(hasil.sisaGratis, `kiriman ke-${ke}`).toBe(5 - (ke - 1));
    }
  });

  it("kiriman ke-6 ditolak", () => {
    const kirim = buatSimulasi();
    for (let ke = 1; ke <= 5; ke++) kirim(hariIni);

    const keEnam = kirim(hariIni);
    expect(keEnam).toEqual({ boleh: false, jenis: null, sisaGratis: 0, sisaPaket: 0 });
  });

  it("hari baru (WIB) mereset jatah gratis", () => {
    const kirim = buatSimulasi();
    for (let ke = 1; ke <= 5; ke++) kirim(hariIni);

    // 19 Des 2026 00:00 WIB = 18 Des 2026 17:00 UTC
    const besok = new Date("2026-12-18T17:00:00Z");
    expect(tanggalWIB(besok)).toBe("2026-12-19");

    const hasil = kirim(besok);
    expect(hasil.boleh).toBe(true);
    expect(hasil.jenis).toBe("gratis");
    expect(hasil.sisaGratis).toBe(5);
  });

  it("langsung dari hitungan: gratisHariIni = 5 tanpa paket ditolak", () => {
    expect(cekJatah({ gratisHariIni: 5, paymentsLunas: 0, paketTerpakai: 0 }).boleh).toBe(false);
  });
});
