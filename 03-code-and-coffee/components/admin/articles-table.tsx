import Link from "next/link";
import type { AdminArticleRow } from "@/lib/admin-data";
import { formatShortDate } from "@/lib/format";
import { DeleteButton } from "./delete-button";
import { StatusBadge } from "./status-badge";

/**
 * Tabel artikel admin: Title, Category, Status, Date, Views, Actions.
 * Di layar sempit tabel bisa digeser ke samping.
 */
export function ArticlesTable({ articles }: { articles: AdminArticleRow[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-line bg-white">
      <table className="w-full min-w-[760px] text-left text-sm">
        <thead className="border-b border-line bg-[#faf8f5] text-xs tracking-wide text-muted uppercase">
          <tr>
            <th scope="col" className="px-4 py-3 font-semibold">Title</th>
            <th scope="col" className="px-4 py-3 font-semibold">Category</th>
            <th scope="col" className="px-4 py-3 font-semibold">Status</th>
            <th scope="col" className="px-4 py-3 font-semibold">Date</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">Views</th>
            <th scope="col" className="px-4 py-3 text-right font-semibold">
              <span className="sr-only">Actions</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line">
          {articles.map((a) => (
            <tr key={a.id} className="hover:bg-[#fdfcfa]">
              <td className="max-w-xs px-4 py-3">
                <Link
                  href={`/admin/articles/edit/${a.id}`}
                  className="font-semibold hover:text-accent-ink"
                >
                  {a.title}
                </Link>
                <p className="mt-0.5 truncate text-xs text-muted">/{a.slug}</p>
              </td>
              <td className="px-4 py-3 text-muted">{a.category ?? "—"}</td>
              <td className="px-4 py-3">
                <StatusBadge published={a.published} />
              </td>
              <td className="px-4 py-3 whitespace-nowrap text-muted">
                {a.published
                  ? formatShortDate(a.published_at)
                  : `Created ${formatShortDate(a.created_at)}`}
              </td>
              <td className="px-4 py-3 text-right tabular-nums">
                {(a.view_count ?? 0).toLocaleString("en-US")}
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1">
                  <Link
                    href={`/admin/articles/edit/${a.id}`}
                    className="rounded-md px-2 py-1 font-medium text-ink hover:bg-[#f1ede6]"
                  >
                    Edit
                  </Link>
                  {a.published ? (
                    <Link
                      href={`/article/${a.slug}`}
                      target="_blank"
                      className="rounded-md px-2 py-1 font-medium text-ink hover:bg-[#f1ede6]"
                    >
                      View<span className="sr-only"> (opens in new tab)</span>
                    </Link>
                  ) : (
                    <span
                      title="Drafts aren't public yet"
                      className="cursor-not-allowed rounded-md px-2 py-1 font-medium text-muted/60"
                    >
                      View
                    </span>
                  )}
                  <DeleteButton id={a.id} title={a.title} />
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function EmptyArticles() {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
      <p className="font-semibold">No articles yet</p>
      <p className="mt-1 text-sm text-muted">
        Write your first article and save it as a draft or publish it.
      </p>
      <Link
        href="/admin/articles/new"
        className="mt-4 inline-block rounded-lg bg-accent px-4 py-2.5 text-sm font-semibold text-ink hover:bg-[#ff7f50]"
      >
        New Article
      </Link>
    </div>
  );
}
