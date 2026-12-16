import { randomUUID } from "node:crypto";

import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { Task } from "../../src/types/database";
import {
  createAdminClient,
  createTestUser,
  createUserClient,
  signInAs,
  type TestUser,
} from "../helpers/supabase";

// Tes ini berjalan terhadap database Supabase sungguhan (dari .env.local).
// User tes dibuat dengan email unik per jalan dan dihapus lagi di akhir.

const admin = createAdminClient();
const client = createUserClient(); // satu client, berganti user lewat signInWithPassword
const runId = `${Date.now()}-${randomUUID().slice(0, 8)}`;

let rara: TestUser | undefined;
let bima: TestUser | undefined;
let raraTask: Task;

beforeAll(async () => {
  rara = await createTestUser(admin, "rara", runId);
  bima = await createTestUser(admin, "bima", runId);
});

afterAll(async () => {
  await client.auth.signOut({ scope: "local" });
  // Hapus user → tugasnya ikut terhapus (on delete cascade).
  for (const user of [rara, bima]) {
    if (!user) continue;
    const { error } = await admin.auth.admin.deleteUser(user.id);
    if (error) console.error(`Gagal menghapus user tes ${user.email}:`, error.message);
  }
});

describe("RLS tabel tasks: tiap user hanya melihat tugasnya sendiri", () => {
  it("Rara membuat tugas, user_id terisi otomatis dari sesi", async () => {
    await signInAs(client, rara!);

    const { data, error } = await client
      .from("tasks")
      .insert({ title: "Tugas rahasia Rara", priority: "high", category: "Pribadi" })
      .select()
      .single();

    expect(error).toBeNull();
    expect(data).not.toBeNull();
    expect(data!.user_id).toBe(rara!.id);
    raraTask = data!;
  });

  it("Bima tidak bisa melihat tugas Rara (select kosong)", async () => {
    await signInAs(client, bima!);

    const all = await client.from("tasks").select("*");
    expect(all.error).toBeNull();
    expect(all.data).toEqual([]);

    const byId = await client.from("tasks").select("*").eq("id", raraTask.id);
    expect(byId.error).toBeNull();
    expect(byId.data).toEqual([]);
  });

  it("Bima update tugas Rara: tidak error, tapi 0 baris berubah", async () => {
    const { data, error, count } = await client
      .from("tasks")
      .update({ title: "Dibajak Bima", is_done: true }, { count: "exact" })
      .eq("id", raraTask.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect(count).toBe(0);
  });

  it("Bima delete tugas Rara: tidak error, tapi 0 baris terhapus", async () => {
    const { data, error, count } = await client
      .from("tasks")
      .delete({ count: "exact" })
      .eq("id", raraTask.id)
      .select();

    expect(error).toBeNull();
    expect(data).toEqual([]);
    expect(count).toBe(0);
  });

  it("Bima tidak bisa membuat tugas atas nama Rara", async () => {
    const { data, error } = await client
      .from("tasks")
      .insert({ title: "Tugas palsu", user_id: rara!.id })
      .select();

    expect(data).toBeNull();
    expect(error?.code).toBe("42501"); // pelanggaran policy RLS
  });

  it("Login ulang sebagai Rara: tugasnya masih ada dan tidak berubah", async () => {
    await signInAs(client, rara!);

    const { data, error } = await client.from("tasks").select("*").eq("id", raraTask.id).single();

    expect(error).toBeNull();
    expect(data).toEqual(raraTask);

    const all = await client.from("tasks").select("id");
    expect(all.data).toEqual([{ id: raraTask.id }]);
  });

  it("Tanpa login (anon) tidak punya akses ke tabel tasks", async () => {
    await client.auth.signOut({ scope: "local" });

    const { data, error } = await client.from("tasks").select("*");

    expect(data).toBeNull();
    expect(error?.code).toBe("42501"); // permission denied, anon sudah di-revoke
  });
});

describe("Constraint database: judul kosong ditolak", () => {
  it.each([
    ["string kosong", ""],
    ["hanya spasi", "   "],
  ])("insert dengan judul %s gagal (check_violation)", async (_label, title) => {
    await signInAs(client, rara!);

    const { data, error } = await client.from("tasks").insert({ title }).select();

    expect(data).toBeNull();
    expect(error?.code).toBe("23514");
  });

  it("update judul tugas jadi kosong gagal, judul lama tetap", async () => {
    await signInAs(client, rara!);

    const { error } = await client.from("tasks").update({ title: "" }).eq("id", raraTask.id);
    expect(error?.code).toBe("23514");

    const { data } = await client.from("tasks").select("title").eq("id", raraTask.id).single();
    expect(data?.title).toBe(raraTask.title);
  });
});
