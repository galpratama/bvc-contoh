import { randomUUID } from "node:crypto";

import { createClient, type SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "../../src/types/database";

function requireEnv(name: string): string {
  const value = process.env[name];
  if (!value) {
    throw new Error(`${name} belum diisi (lihat .env.local / .secrets.test.local)`);
  }
  return value;
}

const url = requireEnv("NEXT_PUBLIC_SUPABASE_URL");

const noPersist = { auth: { persistSession: false, autoRefreshToken: false } } as const;

/** Client admin dengan secret key. HANYA untuk setup/cleanup user di tes. */
export function createAdminClient(): SupabaseClient<Database> {
  return createClient<Database>(url, requireEnv("SUPABASE_SECRET_KEY"), noPersist);
}

/** Client seperti di aplikasi: publishable key, tunduk pada RLS. */
export function createUserClient(): SupabaseClient<Database> {
  return createClient<Database>(url, requireEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY"), noPersist);
}

export type TestUser = { id: string; email: string; password: string };

/** Membuat user dengan email unik per jalan tes, langsung terkonfirmasi. */
export async function createTestUser(
  admin: SupabaseClient<Database>,
  name: string,
  runId: string,
): Promise<TestUser> {
  const email = `${name}+${runId}@taskflow.test`;
  const password = `${name}-${randomUUID()}`;

  const { data, error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
  });
  if (error || !data.user) throw new Error(`Gagal membuat user ${email}: ${error?.message}`);

  return { id: data.user.id, email, password };
}

/** Mengganti user yang login di client (sesi sebelumnya dilepas dulu). */
export async function signInAs(client: SupabaseClient<Database>, user: TestUser) {
  await client.auth.signOut({ scope: "local" });
  const { data, error } = await client.auth.signInWithPassword({
    email: user.email,
    password: user.password,
  });
  if (error || !data.user) throw new Error(`Gagal login sebagai ${user.email}: ${error?.message}`);
  if (data.user.id !== user.id) throw new Error(`Login mengembalikan user yang salah`);
}
