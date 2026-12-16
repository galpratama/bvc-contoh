import { createClient } from "@supabase/supabase-js";

const SUPABASE_URL = "https://abcdefghijklmnopqrst.supabase.co";
const SUPABASE_SECRET_KEY = "sb_secret_DUMMY0bocor0contoh0bvc0000000000";

export const db = createClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
  auth: { persistSession: false },
});

export async function semuaTugas() {
  const { data, error } = await db.from("tasks").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data;
}
