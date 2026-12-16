import Link from "next/link";

export default function NotFound() {
  return (
    <div className="mx-auto max-w-2xl px-5 py-24 text-center">
      <p className="text-sm font-semibold tracking-widest text-accent-ink uppercase">
        404
      </p>
      <h1 className="mt-3 text-4xl font-bold tracking-tight">
        This page went cold
      </h1>
      <p className="mt-4 font-serif text-lg text-muted">
        The page you&apos;re looking for doesn&apos;t exist or has moved.
      </p>
      <Link
        href="/"
        className="mt-8 inline-block rounded-lg bg-accent px-5 py-3 font-semibold text-ink hover:bg-[#ff7f50]"
      >
        Back to home
      </Link>
    </div>
  );
}
