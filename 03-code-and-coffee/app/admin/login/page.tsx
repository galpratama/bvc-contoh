import type { Metadata } from "next";
import Link from "next/link";
import { LoginForm } from "@/components/admin/login-form";
import { CoffeeIcon } from "@/components/icons";
import { site } from "@/lib/site";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({
  searchParams,
}: PageProps<"/admin/login">) {
  const { next } = await searchParams;

  return (
    <main className="flex flex-1 items-center justify-center px-5 py-16">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-accent text-ink">
            <CoffeeIcon className="h-7 w-7" />
          </span>
          <h1 className="mt-4 text-2xl font-bold tracking-tight">
            {site.name} Admin
          </h1>
          <p className="mt-1 text-sm text-muted">
            Log in to manage your articles.
          </p>
        </div>

        <div className="mt-8 rounded-2xl border border-line bg-card p-6 shadow-sm">
          <LoginForm next={typeof next === "string" ? next : ""} />
        </div>

        <p className="mt-6 text-center text-sm text-muted">
          <Link href="/" className="hover:text-ink">
            ← Back to the blog
          </Link>
        </p>
      </div>
    </main>
  );
}
