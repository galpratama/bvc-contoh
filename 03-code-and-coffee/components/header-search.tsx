"use client";

import Form from "next/form";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { SearchHit } from "@/app/api/search/route";
import { CloseIcon, SearchIcon } from "./icons";

const DEBOUNCE_MS = 300;
const MIN_LENGTH = 2;
const LIST_ID = "header-search-results";

type Status = "idle" | "loading" | "done" | "error";

/** Tebalkan bagian judul yang cocok dengan kata kunci. */
function Highlight({ text, query }: { text: string; query: string }) {
  const q = query.trim();
  const i = q ? text.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i === -1) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark className="rounded-sm bg-accent/25 text-inherit">
        {text.slice(i, i + q.length)}
      </mark>
      {text.slice(i + q.length)}
    </>
  );
}

/**
 * Kolom pencarian di header dengan hasil realtime (debounce 300ms).
 * Enter tanpa memilih hasil membuka halaman /search?q=...
 */
export function HeaderSearch({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const request = useRef<AbortController | null>(null);

  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchHit[]>([]);
  const [status, setStatus] = useState<Status>("idle");
  const [active, setActive] = useState(-1);

  useEffect(() => {
    inputRef.current?.focus();

    // Klik di luar kolom pencarian menutupnya
    function onPointerDown(e: PointerEvent) {
      if (!formRef.current?.contains(e.target as Node)) onClose();
    }
    document.addEventListener("pointerdown", onPointerDown);

    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      if (timer.current) clearTimeout(timer.current);
      request.current?.abort();
    };
  }, [onClose]);

  function search(value: string) {
    setQuery(value);
    setActive(-1);
    if (timer.current) clearTimeout(timer.current);
    request.current?.abort();

    if (value.trim().length < MIN_LENGTH) {
      setResults([]);
      setStatus("idle");
      return;
    }

    setStatus("loading");
    timer.current = setTimeout(async () => {
      const controller = new AbortController();
      request.current = controller;
      try {
        const res = await fetch(
          `/api/search?q=${encodeURIComponent(value.trim())}`,
          { signal: controller.signal },
        );
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const data: { results: SearchHit[] } = await res.json();
        setResults(data.results);
        setStatus("done");
      } catch (error) {
        // Request lama dibatalkan karena user mengetik lagi: abaikan
        if (error instanceof DOMException && error.name === "AbortError") return;
        setResults([]);
        setStatus("error");
      }
    }, DEBOUNCE_MS);
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Escape") {
      onClose();
    } else if (e.key === "ArrowDown" && results.length > 0) {
      e.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (e.key === "ArrowUp" && results.length > 0) {
      e.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (e.key === "Enter" && active >= 0 && results[active]) {
      // Enter pada hasil yang dipilih: buka artikelnya
      e.preventDefault();
      router.push(`/article/${results[active].slug}`);
      onClose();
    }
  }

  const showPanel = status !== "idle";
  const trimmed = query.trim();

  return (
    <Form
      ref={formRef}
      action="/search"
      role="search"
      onSubmit={onClose}
      className="absolute inset-0 z-10 flex items-center gap-2 bg-paper px-5"
    >
      <div className="relative mx-auto w-full max-w-xl">
        <label htmlFor="header-search" className="sr-only">
          Search articles
        </label>
        <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-muted">
          <SearchIcon className="h-4 w-4" />
        </span>
        <input
          ref={inputRef}
          id="header-search"
          name="q"
          type="search"
          required
          autoComplete="off"
          placeholder="Search articles..."
          value={query}
          onChange={(e) => search(e.target.value)}
          onKeyDown={onKeyDown}
          role="combobox"
          aria-autocomplete="list"
          aria-expanded={showPanel && results.length > 0}
          aria-controls={LIST_ID}
          aria-activedescendant={active >= 0 ? `${LIST_ID}-${active}` : undefined}
          className="w-full rounded-full border border-line bg-card py-2.5 pr-10 pl-10 outline-none focus:border-accent focus:ring-2 focus:ring-accent/30"
        />
        {status === "loading" && (
          <span
            aria-hidden="true"
            className="absolute inset-y-0 right-4 my-auto h-4 w-4 animate-spin rounded-full border-2 border-line border-t-accent"
          />
        )}

        {/* Diumumkan ke pembaca layar */}
        <p aria-live="polite" className="sr-only">
          {status === "done" &&
            `${results.length} ${results.length === 1 ? "result" : "results"}`}
          {status === "error" && "Search failed"}
        </p>

        {showPanel && (
          <div className="absolute inset-x-0 top-full mt-2 overflow-hidden rounded-xl border border-line bg-card shadow-xl shadow-ink/10">
            {results.length > 0 && (
              <ul id={LIST_ID} role="listbox" aria-label="Search results">
                {results.map((hit, i) => (
                  <li
                    key={hit.slug}
                    id={`${LIST_ID}-${i}`}
                    role="option"
                    aria-selected={i === active}
                  >
                    <Link
                      href={`/article/${hit.slug}`}
                      onClick={onClose}
                      onMouseEnter={() => setActive(i)}
                      tabIndex={-1}
                      className={`block px-4 py-3 transition-colors ${
                        i === active ? "bg-accent-soft" : ""
                      }`}
                    >
                      <span className="flex items-baseline justify-between gap-3">
                        <span className="font-semibold">
                          <Highlight text={hit.title} query={trimmed} />
                        </span>
                        {hit.category && (
                          <span className="shrink-0 text-xs font-semibold tracking-wide text-accent-ink uppercase">
                            {hit.category}
                          </span>
                        )}
                      </span>
                      {hit.excerpt && (
                        <span className="mt-0.5 line-clamp-1 block text-sm text-muted">
                          {hit.excerpt}
                        </span>
                      )}
                    </Link>
                  </li>
                ))}
              </ul>
            )}

            {status === "loading" && results.length === 0 && (
              <p className="px-4 py-3 text-sm text-muted">Searching…</p>
            )}
            {status === "done" && results.length === 0 && (
              <p className="px-4 py-3 text-sm text-muted">
                No articles found for &ldquo;{trimmed}&rdquo;.
              </p>
            )}
            {status === "error" && (
              <p className="px-4 py-3 text-sm text-red-700">
                Search isn&apos;t available right now. Press Enter to try the
                search page.
              </p>
            )}
            {status === "done" && results.length > 0 && (
              <Link
                href={`/search?q=${encodeURIComponent(trimmed)}`}
                onClick={onClose}
                className="block border-t border-line px-4 py-2.5 text-sm font-semibold text-accent-ink hover:bg-accent-soft"
              >
                See all results →
              </Link>
            )}
          </div>
        )}
      </div>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close search"
        className="rounded-full p-2 text-muted transition-colors hover:bg-accent-soft hover:text-accent-ink"
      >
        <CloseIcon />
      </button>
    </Form>
  );
}
