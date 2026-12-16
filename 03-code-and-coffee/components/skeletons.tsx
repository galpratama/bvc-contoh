// Placeholder saat data dari Supabase sedang dimuat.

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-md bg-line ${className}`} />;
}

export function LoadingLabel({ text }: { text: string }) {
  return (
    <p role="status" className="sr-only">
      {text}
    </p>
  );
}

export function ArticleCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-3 rounded-xl border border-line bg-card p-6"
    >
      <Bar className="h-5 w-20 rounded-full" />
      <Bar className="h-6 w-4/5" />
      <Bar className="h-4 w-full" />
      <Bar className="h-4 w-2/3" />
      <Bar className="mt-2 h-4 w-1/3" />
    </div>
  );
}

export function ArticleGridSkeleton({
  count = 3,
  className = "sm:grid-cols-2 lg:grid-cols-3",
}: {
  count?: number;
  className?: string;
}) {
  return (
    <div className={`grid gap-6 ${className}`}>
      {Array.from({ length: count }, (_, i) => (
        <ArticleCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Bagian homepage di bawah hero: artikel unggulan, grid, kategori. */
export function HomeArticlesSkeleton() {
  return (
    <div className="mx-auto max-w-6xl px-5">
      <LoadingLabel text="Loading articles…" />
      <div aria-hidden="true">
        <Bar className="mt-12 h-[420px] w-full rounded-2xl sm:mt-16 sm:h-[480px]" />
        <Bar className="mt-16 h-7 w-48" />
        <div className="mt-6">
          <ArticleGridSkeleton />
        </div>
        <Bar className="mt-16 h-7 w-40" />
        <div className="mt-6 grid grid-cols-2 gap-4 md:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <Bar key={i} className="h-40 rounded-xl" />
          ))}
        </div>
      </div>
    </div>
  );
}

export function ArticleSkeleton() {
  return (
    <div className="mx-auto max-w-[720px] px-5 pt-10 sm:px-6 sm:pt-16">
      <LoadingLabel text="Loading article…" />
      <div aria-hidden="true">
        <Bar className="h-4 w-24" />
        <Bar className="mt-10 h-6 w-24 rounded-full" />
        <Bar className="mt-5 h-11 w-full" />
        <Bar className="mt-3 h-11 w-3/4" />
        <div className="mt-8 flex items-center gap-3 border-y border-line py-5">
          <Bar className="h-10 w-10 rounded-full" />
          <Bar className="h-4 w-40" />
        </div>
        <div className="mt-10 space-y-4">
          {["w-full", "w-11/12", "w-full", "w-4/5", "w-full", "w-2/3"].map(
            (w, i) => (
              <Bar key={i} className={`h-5 ${w}`} />
            ),
          )}
        </div>
      </div>
    </div>
  );
}

export function CategorySkeleton() {
  return (
    <div className="mx-auto max-w-5xl px-5">
      <LoadingLabel text="Loading category…" />
      <div aria-hidden="true" className="border-b border-line py-12 sm:py-16">
        <Bar className="h-4 w-20" />
        <Bar className="mt-4 h-10 w-56" />
        <Bar className="mt-4 h-5 w-80 max-w-full" />
      </div>
      <div className="mt-10">
        <ArticleGridSkeleton count={2} className="sm:grid-cols-2" />
      </div>
    </div>
  );
}
