import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="rounded-xl border border-dashed border-line bg-white p-10 text-center">
      <h1 className="text-xl font-bold">Article not found</h1>
      <p className="mt-2 text-sm text-muted">
        It may have been deleted, or it belongs to another account.
      </p>
      <Link
        href="/admin/articles"
        className="mt-4 inline-block text-sm font-semibold text-accent-ink hover:underline"
      >
        ← Back to articles
      </Link>
    </div>
  );
}
