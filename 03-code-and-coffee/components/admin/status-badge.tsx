export function StatusBadge({ published }: { published: boolean | null }) {
  return published ? (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-green-600" />
      Published
    </span>
  ) : (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-yellow-100 px-2.5 py-0.5 text-xs font-semibold text-yellow-800">
      <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-yellow-500" />
      Draft
    </span>
  );
}
