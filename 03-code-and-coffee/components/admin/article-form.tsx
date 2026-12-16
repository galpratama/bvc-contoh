"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { useActionState, useState } from "react";
import type { FormState } from "@/app/admin/actions";
import type { Article, Category } from "@/lib/types";
import { buttonPrimary, buttonSecondary, input, label } from "./ui";
import { StatusBadge } from "./status-badge";

// Renderer markdown (plus syntax highlighting) baru diunduh saat tab
// Preview dibuka, supaya editor tetap ringan.
const MarkdownPreview = dynamic(
  () => import("@/components/markdown").then((m) => m.Markdown),
  {
    loading: () => <p className="text-sm text-muted">Loading preview…</p>,
  },
);

function slugify(text: string) {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

function parseTags(text: string) {
  return [
    ...new Set(
      text
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean),
    ),
  ];
}

type Props = {
  /** Server Action saveArticle yang sudah di-bind dengan id (atau null) */
  action: (state: FormState, formData: FormData) => Promise<FormState>;
  categories: Category[];
  article?: Article;
};

/**
 * Editor artikel.
 * Kiri: judul, slug, excerpt, cover URL, isi markdown (Write/Preview).
 * Kanan: status, tombol Save draft / Publish, kategori, tags.
 * Semua input controlled supaya isian tidak hilang saat validasi gagal.
 */
export function ArticleForm({ action, categories, article }: Props) {
  const [state, formAction, pending] = useActionState(action, {});
  const isNew = !article;

  const [title, setTitle] = useState(article?.title ?? "");
  const [slug, setSlug] = useState(article?.slug ?? "");
  // Artikel baru: slug mengikuti judul sampai diubah manual
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [excerpt, setExcerpt] = useState(article?.excerpt ?? "");
  const [cover, setCover] = useState(article?.cover_image ?? "");
  const [coverBroken, setCoverBroken] = useState(false);
  const [content, setContent] = useState(article?.content ?? "");
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [category, setCategory] = useState(article?.category ?? "");
  const [tags, setTags] = useState(article?.tags?.join(", ") ?? "");

  const errors = state.fieldErrors ?? {};
  const fieldProps = (name: keyof typeof errors) => ({
    id: name,
    name,
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
  });
  const fieldError = (name: keyof typeof errors) =>
    errors[name] ? (
      <p id={`${name}-error`} className="mt-1.5 text-sm text-red-700">
        {errors[name]}
      </p>
    ) : null;

  const words = content.trim() ? content.trim().split(/\s+/).length : 0;
  const parsedTags = parseTags(tags);
  const showCoverPreview = /^https?:\/\/\S+$/.test(cover) && !coverBroken;

  const tabClass = (active: boolean) =>
    `rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${
      active ? "bg-white text-ink shadow-sm" : "text-muted hover:text-ink"
    }`;

  return (
    <form
      action={formAction}
      className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_300px]"
    >
      {state.error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 lg:col-span-2"
        >
          {state.error}
        </p>
      )}

      {/* ------------------------- KIRI ------------------------- */}
      <div className="space-y-6 rounded-xl border border-line bg-white p-5 sm:p-8">
        <div>
          <label htmlFor="title" className="sr-only">
            Title
          </label>
          <textarea
            {...fieldProps("title")}
            value={title}
            onChange={(e) => {
              // Judul satu baris: Enter/baris baru diabaikan
              const value = e.target.value.replace(/\n/g, " ");
              setTitle(value);
              if (!slugTouched) setSlug(slugify(value));
            }}
            required
            rows={1}
            placeholder="Article title"
            className="field-sizing-content w-full resize-none border-0 bg-transparent p-0 text-3xl leading-tight font-bold tracking-tight outline-none placeholder:text-[#c9c2b8] sm:text-4xl"
          />
          {fieldError("title")}

          {/* Slug: otomatis dari judul, bisa diedit */}
          <div className="mt-3 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm">
            <label htmlFor="slug" className="text-muted">
              URL:
            </label>
            <div className="flex min-w-0 flex-1 items-center rounded-md border border-transparent bg-[#faf8f5] focus-within:border-accent focus-within:ring-2 focus-within:ring-accent/30">
              <span className="pl-2 text-muted">/article/</span>
              <input
                {...fieldProps("slug")}
                value={slug}
                onChange={(e) => {
                  setSlug(e.target.value);
                  setSlugTouched(true);
                }}
                required
                placeholder="article-title"
                className="min-w-0 flex-1 bg-transparent py-1.5 pr-2 font-mono text-[13px] outline-none"
              />
            </div>
            {slugTouched && title && slug !== slugify(title) && (
              <button
                type="button"
                onClick={() => {
                  setSlug(slugify(title));
                  setSlugTouched(false);
                }}
                className="text-xs font-medium text-accent-ink hover:underline"
              >
                Generate from title
              </button>
            )}
          </div>
          {fieldError("slug")}
        </div>

        <div>
          <label htmlFor="excerpt" className={label}>
            Excerpt{" "}
            <span className="font-normal text-muted">
              (shown on cards and in search)
            </span>
          </label>
          <textarea
            {...fieldProps("excerpt")}
            value={excerpt}
            onChange={(e) => setExcerpt(e.target.value)}
            rows={2}
            placeholder="A one or two sentence summary"
            className={input}
          />
          {fieldError("excerpt")}
        </div>

        <div>
          <label htmlFor="cover_image" className={label}>
            Cover image URL{" "}
            <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            {...fieldProps("cover_image")}
            type="url"
            value={cover}
            onChange={(e) => {
              setCover(e.target.value);
              setCoverBroken(false);
            }}
            placeholder="https://images.example.com/cover.jpg"
            className={input}
          />
          {fieldError("cover_image")}
          {showCoverPreview && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={cover}
              alt="Cover preview"
              onError={() => setCoverBroken(true)}
              className="mt-3 aspect-[2/1] w-full rounded-lg border border-line object-cover"
            />
          )}
          {coverBroken && (
            <p className="mt-1.5 text-sm text-yellow-800">
              The image couldn&apos;t be loaded from this URL.
            </p>
          )}
        </div>

        {/* Isi markdown dengan toggle Write / Preview */}
        <div>
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <label htmlFor="content" className="text-sm font-medium">
              Content <span className="font-normal text-muted">(Markdown)</span>
            </label>
            <div
              role="group"
              aria-label="Editor mode"
              className="flex gap-1 rounded-lg bg-[#f1ede6] p-1"
            >
              <button
                type="button"
                aria-pressed={tab === "write"}
                onClick={() => setTab("write")}
                className={tabClass(tab === "write")}
              >
                Write
              </button>
              <button
                type="button"
                aria-pressed={tab === "preview"}
                onClick={() => setTab("preview")}
                className={tabClass(tab === "preview")}
              >
                Preview
              </button>
            </div>
          </div>

          {/* Textarea tetap ada (disembunyikan) saat Preview agar ikut terkirim */}
          <textarea
            {...fieldProps("content")}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            // Tidak pakai `required`: saat tab Preview textarea tersembunyi dan
            // browser akan menahan submit tanpa pesan. Validasi ada di server.
            rows={24}
            hidden={tab === "preview"}
            placeholder={
              "## Introduction\n\nStart writing…\n\n```js\nconsole.log('hello')\n```"
            }
            className={`${input} min-h-[28rem] font-mono text-[13px] leading-relaxed`}
          />
          {tab === "preview" && (
            <div className="min-h-[28rem] rounded-lg border border-line bg-paper px-5 py-6 sm:px-8">
              {content.trim() ? (
                <MarkdownPreview content={content} />
              ) : (
                <p className="text-sm text-muted">Nothing to preview yet.</p>
              )}
            </div>
          )}
          <div className="mt-1.5 flex justify-between gap-4 text-xs text-muted">
            <span>
              Supports headings, lists, links, quotes, and ```code blocks```.
            </span>
            <span className="shrink-0 tabular-nums">
              {words.toLocaleString("en-US")} words ·{" "}
              {Math.max(1, Math.round(words / 200))} min read
            </span>
          </div>
          {fieldError("content")}
        </div>
      </div>

      {/* ------------------------- KANAN ------------------------- */}
      <div className="space-y-6 lg:sticky lg:top-6">
        <div className="rounded-xl border border-line bg-white p-5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Status</span>
            <StatusBadge published={article?.published ?? false} />
          </div>
          {article?.updated_at && (
            <p className="mt-2 text-xs text-muted">
              Last saved{" "}
              {new Date(article.updated_at).toLocaleString("en-GB", {
                day: "numeric",
                month: "short",
                year: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </p>
          )}
          <div className="mt-4 flex flex-col gap-2">
            <button
              type="submit"
              name="intent"
              value="publish"
              disabled={pending}
              className={buttonPrimary}
            >
              {pending ? "Saving…" : article?.published ? "Update" : "Publish"}
            </button>
            <button
              type="submit"
              name="intent"
              value="draft"
              disabled={pending}
              className={buttonSecondary}
            >
              {article?.published ? "Unpublish (save as draft)" : "Save draft"}
            </button>
            <Link
              href="/admin/articles"
              className="mt-1 text-center text-sm text-muted hover:text-ink"
            >
              Cancel
            </Link>
          </div>
        </div>

        <div className="space-y-5 rounded-xl border border-line bg-white p-5">
          <div>
            <label htmlFor="category" className={label}>
              Category
            </label>
            <select
              {...fieldProps("category")}
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className={input}
            >
              <option value="">No category</option>
              {categories.map((c) => (
                <option key={c.id} value={c.name}>
                  {c.name}
                </option>
              ))}
            </select>
            {fieldError("category")}
          </div>

          <div>
            <label htmlFor="tags" className={label}>
              Tags{" "}
              <span className="font-normal text-muted">(comma separated)</span>
            </label>
            <input
              {...fieldProps("tags")}
              value={tags}
              onChange={(e) => setTags(e.target.value)}
              placeholder="react, javascript"
              className={input}
            />
            {fieldError("tags")}
            {parsedTags.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-1.5" aria-label="Tags preview">
                {parsedTags.map((tag) => (
                  <li
                    key={tag}
                    className="rounded-full bg-[#f1ede6] px-2.5 py-0.5 text-xs text-muted"
                  >
                    #{tag}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </form>
  );
}
