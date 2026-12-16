import Link from "next/link";
import type { Article, Category } from "@/lib/types";
import { CategoryIcon } from "./category-icon";

/** Kategori dalam satu baris (2×2 di HP): ikon, nama, jumlah artikel. */
export function CategoryList({
  categories,
  articles,
}: {
  categories: Category[];
  articles: Article[];
}) {
  return (
    <ul className="grid grid-cols-2 gap-4 md:grid-cols-4">
      {categories.map((category) => {
        const count = articles.filter(
          (a) => a.category === category.name,
        ).length;
        return (
          <li key={category.id}>
            <Link
              href={`/category/${category.slug}`}
              title={category.description ?? undefined}
              className="group flex h-full flex-col items-center gap-3 rounded-xl border border-line bg-card p-6 text-center transition duration-300 hover:-translate-y-1 hover:border-accent hover:shadow-lg hover:shadow-ink/5 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
            >
              <span className="flex h-14 w-14 items-center justify-center rounded-full bg-accent-soft text-accent-ink transition-colors group-hover:bg-accent group-hover:text-ink">
                <CategoryIcon slug={category.slug} className="h-7 w-7" />
              </span>
              <span className="font-semibold">{category.name}</span>
              <span className="text-sm text-muted">
                {count} {count === 1 ? "article" : "articles"}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
