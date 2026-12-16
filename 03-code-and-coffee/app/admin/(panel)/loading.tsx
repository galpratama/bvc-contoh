export default function AdminLoading() {
  return (
    <div aria-hidden="true">
      <p role="status" className="sr-only">
        Loading…
      </p>
      <div className="h-8 w-48 animate-pulse rounded-md bg-line" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {Array.from({ length: 4 }, (_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-xl bg-line" />
        ))}
      </div>
      <div className="mt-10 h-72 animate-pulse rounded-xl bg-line" />
    </div>
  );
}
