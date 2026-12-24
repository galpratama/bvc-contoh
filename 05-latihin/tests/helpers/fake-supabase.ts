// Tiruan kecil client Supabase (in-memory) untuk tes route.
// Hanya mendukung rantai query yang dipakai route: insert/select/update/delete,
// eq, in, order, single, maybeSingle, dan select(..., { count: "exact", head: true }). Constraint unique(session_id, nomor) di answers
// ditiru supaya perilaku submit ganda bisa dites.

import { cekJatah, tanggalWIB } from "@/lib/jatah";

type Row = Record<string, unknown>;
type Hasil = {
  data: unknown;
  count?: number;
  error: { code?: string; message: string } | null;
};

const DEFAULT: Record<string, () => Row> = {
  sessions: () => ({
    status: "berjalan",
    nomor_aktif: 1,
    pertanyaan_aktif: null,
    ringkasan: null,
    created_at: new Date().toISOString(),
  }),
  answers: () => ({ feedback: null, status: "selesai", percobaan: 1, created_at: new Date().toISOString() }),
};

class Query implements PromiseLike<Hasil> {
  private op: "select" | "insert" | "update" | "delete" = "select";
  private payload: Row = {};
  private filters: [string, unknown][] = [];
  private filtersIn: [string, unknown[]][] = [];
  private urut: { kolom: string; naik: boolean } | null = null;
  private mode: "many" | "single" | "maybe" = "many";
  private hanyaHitung = false;

  constructor(
    private tables: Record<string, Row[]>,
    private table: string,
  ) {
    this.tables[table] ??= [];
  }

  insert(row: Row) {
    this.op = "insert";
    this.payload = row;
    return this;
  }
  update(row: Row) {
    this.op = "update";
    this.payload = row;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  select(...args: [kolom?: string, opsi?: { count?: "exact"; head?: boolean }]) {
    if (args[1]?.head) this.hanyaHitung = true;
    return this;
  }
  eq(kolom: string, nilai: unknown) {
    this.filters.push([kolom, nilai]);
    return this;
  }
  in(kolom: string, nilai: unknown[]) {
    this.filtersIn.push([kolom, nilai]);
    return this;
  }
  order(kolom: string, opsi?: { ascending?: boolean }) {
    this.urut = { kolom, naik: opsi?.ascending ?? true };
    return this;
  }
  single() {
    this.mode = "single";
    return this;
  }
  maybeSingle() {
    this.mode = "maybe";
    return this;
  }

  then<A = Hasil, B = never>(
    onOk?: ((v: Hasil) => A | PromiseLike<A>) | null,
    onErr?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve(this.jalan()).then(onOk, onErr);
  }

  private cocok = (r: Row) =>
    this.filters.every(([k, v]) => r[k] === v) &&
    this.filtersIn.every(([k, vs]) => vs.includes(r[k]));

  private jalan(): Hasil {
    const rows = this.tables[this.table];

    if (this.op === "insert") {
      if (
        this.table === "answers" &&
        rows.some(
          (r) => r.session_id === this.payload.session_id && r.nomor === this.payload.nomor,
        )
      ) {
        return { data: null, error: { code: "23505", message: "duplicate key" } };
      }
      const baru = { id: crypto.randomUUID(), ...(DEFAULT[this.table]?.() ?? {}), ...this.payload };
      rows.push(baru);
      return this.bentuk([baru]);
    }

    if (this.op === "update") {
      const kena = rows.filter(this.cocok);
      for (const r of kena) Object.assign(r, this.payload);
      return this.bentuk(kena);
    }

    if (this.op === "delete") {
      const sisa = rows.filter((r) => !this.cocok(r));
      const kena = rows.filter(this.cocok);
      this.tables[this.table] = sisa;
      return this.bentuk(kena);
    }

    let hasil = rows.filter(this.cocok);
    if (this.hanyaHitung) return { data: null, count: hasil.length, error: null };
    if (this.urut) {
      const { kolom, naik } = this.urut;
      hasil = [...hasil].sort((a, b) => ((a[kolom] as number) - (b[kolom] as number)) * (naik ? 1 : -1));
    }
    return this.bentuk(hasil);
  }

  private bentuk(rows: Row[]): Hasil {
    const salinan = rows.map((r) => ({ ...r }));
    if (this.mode === "many") return { data: salinan, error: null };
    if (salinan.length > 1) return { data: null, error: { message: "lebih dari satu baris" } };
    if (salinan.length === 0) {
      return this.mode === "maybe"
        ? { data: null, error: null }
        : { data: null, error: { code: "PGRST116", message: "tidak ada baris" } };
    }
    return { data: salinan[0], error: null };
  }
}

function pakaiJatahTiruan(
  tables: Record<string, Row[]>,
  { p_user, p_session }: { p_user: string; p_session: string },
) {
  const tanggal = tanggalWIB();
  const milikUser = tables.pemakaian.filter((p) => p.user_id === p_user);
  const { jenis } = cekJatah({
    gratisHariIni: milikUser.filter((p) => p.jenis === "gratis" && p.tanggal === tanggal).length,
    paymentsLunas: tables.payments.filter((p) => p.user_id === p_user && p.status === "lunas").length,
    paketTerpakai: milikUser.filter((p) => p.jenis === "paket").length,
  });
  if (!jenis) return "habis";
  tables.pemakaian.push({ id: crypto.randomUUID(), user_id: p_user, session_id: p_session, jenis, tanggal });
  return jenis;
}

type ArgKlaim = { p_user: string; p_session: string; p_nomor: number; p_jawaban: string };

function klaimJawabanTiruan(tables: Record<string, Row[]>, a: ArgKlaim) {
  const sesi = tables.sessions.find((s) => s.id === a.p_session && s.user_id === a.p_user);
  if (!sesi || !tables.pemakaian.some((p) => p.session_id === a.p_session)) return "tidak_ada";
  if (sesi.status !== "berjalan" || !sesi.pertanyaan_aktif || a.p_nomor !== sesi.nomor_aktif) {
    return "sudah_dijawab";
  }
  const lama = tables.answers.find((j) => j.session_id === a.p_session && j.nomor === a.p_nomor);
  if (!lama) {
    tables.answers.push({
      id: crypto.randomUUID(),
      session_id: a.p_session,
      user_id: a.p_user,
      nomor: a.p_nomor,
      pertanyaan: sesi.pertanyaan_aktif,
      jawaban: a.p_jawaban,
      feedback: null,
      status: "diproses",
      percobaan: 1,
    });
    return "boleh";
  }
  if (lama.status !== "gagal") return "sudah_dijawab";
  if ((lama.percobaan as number) >= 3) return "percobaan_habis";
  Object.assign(lama, {
    jawaban: a.p_jawaban,
    status: "diproses",
    percobaan: (lama.percobaan as number) + 1,
  });
  return "boleh";
}

export function buatFakeDb() {
  const tables: Record<string, Row[]> = { sessions: [], answers: [], pemakaian: [], payments: [] };
  return {
    tables,
    from: (table: string) => new Query(tables, table),
    rpc: async (nama: "pakai_jatah" | "klaim_jawaban", args: ArgKlaim) => ({
      data: nama === "pakai_jatah" ? pakaiJatahTiruan(tables, args) : klaimJawabanTiruan(tables, args),
      error: null,
    }),
  };
}

export type FakeDb = ReturnType<typeof buatFakeDb>;
