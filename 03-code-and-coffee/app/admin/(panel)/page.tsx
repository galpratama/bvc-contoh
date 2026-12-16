import type { Metadata } from "next";
import Link from "next/link";
import { ArticlesTable, EmptyArticles } from "@/components/admin/articles-table";
import { buttonPrimary } from "@/components/admin/ui";
import { computeStats, getMyArticles } from "@/lib/admin-data";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage() {
  const articles = await getMyArticles();
  const stats = computeStats(articles);
  const recent = articles.slice(0, 5);

  const cards = [
    { label: "Total Articles", value: stats.total, accent: "bg-accent" },
    { label: "Published", value: stats.published, accent: "bg-green-500" },
    { label: "Drafts", value: stats.drafts, accent: "bg-yellow-400" },
    { label: "Total Views", value: stats.views, accent: "bg-sky-500" },
  ];

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-muted">
            An overview of your articles.
          </p>
        </div>
        <Link href="/admin/articles/new" className={buttonPrimary}>
          <span aria-hidden="true">+</span> New Article
        </Link>
      </div>

      <dl className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {cards.map((card) => (
          <div
            key={card.label}
            className="relative overflow-hidden rounded-xl border border-line bg-white p-5"
          >
            <span
              aria-hidden="true"
              className={`absolute inset-x-0 top-0 h-1 ${card.accent}`}
            />
            <dt className="text-sm font-medium text-muted">{card.label}</dt>
            <dd className="mt-2 text-3xl font-bold tabular-nums">
              {card.value.toLocaleString("en-US")}
            </dd>
          </div>
        ))}
      </dl>

      <section className="mt-10" aria-labelledby="recent-heading">
        <div className="flex items-center justify-between gap-4">
          <h2 id="recent-heading" className="text-lg font-bold">
            Recent articles
          </h2>
          {articles.length > 5 && (
            <Link
              href="/admin/articles"
              className="text-sm font-semibold text-accent-ink hover:underline"
            >
              View all →
            </Link>
          )}
        </div>
        <div className="mt-4">
          {recent.length > 0 ? (
            <ArticlesTable articles={recent} />
          ) : (
            <EmptyArticles />
          )}
        </div>
      </section>
    </>
  );
}
