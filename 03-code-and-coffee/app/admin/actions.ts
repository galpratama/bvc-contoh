"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type FormState = {
  error?: string;
  fieldErrors?: Partial<Record<ArticleField, string>>;
};

type ArticleField =
  | "title"
  | "slug"
  | "excerpt"
  | "content"
  | "category"
  | "tags"
  | "cover_image";

// ---------------------------------------------------------------------------
// Login / logout
// ---------------------------------------------------------------------------

export async function login(
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const next = String(formData.get("next") ?? "");

  if (!email || !password) {
    return { error: "Enter your email and password." };
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    // Pesan umum: jangan bocorkan apakah email terdaftar
    return { error: "Email or password is incorrect." };
  }

  // Hanya izinkan redirect ke halaman admin (hindari open redirect)
  redirect(next.startsWith("/admin/") ? next : "/admin");
}

export async function logout() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/admin/login");
}

// ---------------------------------------------------------------------------
// Artikel
// ---------------------------------------------------------------------------

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/**
 * Buat artikel baru (id = null) atau ubah artikel milik user.
 * Tombol yang ditekan menentukan status: intent=publish atau intent=draft.
 */
export async function saveArticle(
  id: string | null,
  _prev: FormState,
  formData: FormData,
): Promise<FormState> {
  const { user, supabase } = await requireAdmin();

  const get = (name: string) => String(formData.get(name) ?? "").trim();
  const title = get("title");
  const slug = get("slug").toLowerCase();
  const excerpt = get("excerpt");
  const content = String(formData.get("content") ?? "");
  const category = get("category");
  const coverImage = get("cover_image");
  const publish = formData.get("intent") === "publish";
  const tags = [
    ...new Set(
      get("tags")
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];

  const fieldErrors: FormState["fieldErrors"] = {};
  if (!title) fieldErrors.title = "Title is required.";
  if (!slug) fieldErrors.slug = "Slug is required.";
  else if (!SLUG_PATTERN.test(slug))
    fieldErrors.slug =
      "Use lowercase letters, numbers, and single dashes only (e.g. my-first-post).";
  if (!content.trim()) fieldErrors.content = "Content is required.";
  if (coverImage && !/^https?:\/\/\S+$/.test(coverImage))
    fieldErrors.cover_image = "Cover must be a full URL starting with https://";
  if (Object.keys(fieldErrors).length > 0) {
    return { error: "Please fix the highlighted fields.", fieldErrors };
  }

  const now = new Date().toISOString();
  const values = {
    title,
    slug,
    excerpt: excerpt || null,
    content,
    category: category || null,
    tags: tags.length > 0 ? tags : null,
    cover_image: coverImage || null,
    published: publish,
    updated_at: now,
  };

  let error: { code?: string; message: string } | null = null;

  if (id === null) {
    const result = await supabase.from("articles").insert({
      ...values,
      author_id: user.id,
      published_at: publish ? now : null,
    });
    error = result.error;
  } else {
    // Tanggal terbit pertama dipertahankan saat artikel diubah
    const { data: existing } = await supabase
      .from("articles")
      .select("published_at")
      .eq("id", id)
      .eq("author_id", user.id)
      .maybeSingle();
    if (!existing) {
      return { error: "Article not found, or you don't have access to it." };
    }

    const result = await supabase
      .from("articles")
      .update({
        ...values,
        published_at: publish ? (existing.published_at ?? now) : existing.published_at,
      })
      .eq("id", id)
      .eq("author_id", user.id);
    error = result.error;
  }

  if (error) {
    if (error.code === "23505") {
      return {
        error: "Please fix the highlighted fields.",
        fieldErrors: { slug: "This slug is already used by another article." },
      };
    }
    return { error: `Couldn't save the article: ${error.message}` };
  }

  revalidatePath("/", "layout");
  redirect(`/admin/articles?status=${id === null ? "created" : "updated"}`);
}

export async function deleteArticle(id: string): Promise<FormState> {
  const { user, supabase } = await requireAdmin();

  const { data, error } = await supabase
    .from("articles")
    .delete()
    .eq("id", id)
    .eq("author_id", user.id)
    .select("id");

  if (error) return { error: `Couldn't delete the article: ${error.message}` };
  if (!data || data.length === 0) {
    return { error: "Article not found, or you don't have access to it." };
  }

  revalidatePath("/", "layout");
  redirect("/admin/articles?status=deleted");
}
