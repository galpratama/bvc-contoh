import Link from "next/link";
import { logout } from "@/app/admin/actions";
import { SidebarNav } from "@/components/admin/sidebar-nav";
import { CoffeeIcon } from "@/components/icons";
import { requireAdmin } from "@/lib/auth";
import { site } from "@/lib/site";

/** Layout admin: sidebar kiri + header (email user, logout). */
export default async function PanelLayout({ children }: LayoutProps<"/admin">) {
  const { user } = await requireAdmin();

  return (
    <div className="flex flex-1 flex-col lg:flex-row">
      <aside className="border-b border-line bg-white lg:sticky lg:top-0 lg:h-screen lg:w-60 lg:shrink-0 lg:border-r lg:border-b-0">
        <div className="flex items-center justify-between gap-4 px-4 py-3 lg:flex-col lg:items-stretch lg:gap-6 lg:px-4 lg:py-6">
          <Link
            href="/admin"
            className="flex items-center gap-2 px-1 font-bold tracking-tight"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-ink">
              <CoffeeIcon className="h-5 w-5" />
            </span>
            <span>
              {site.name}
              <span className="ml-1.5 rounded bg-[#f1ede6] px-1.5 py-0.5 text-[10px] font-semibold tracking-wider text-muted uppercase">
                Admin
              </span>
            </span>
          </Link>
          <SidebarNav />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-end gap-3 border-b border-line bg-white/70 px-4 py-3 backdrop-blur sm:px-8">
          <Link
            href="/"
            target="_blank"
            className="mr-auto text-sm text-muted hover:text-ink"
          >
            View blog ↗
          </Link>
          <span
            className="max-w-[9rem] truncate text-sm text-muted sm:max-w-[16rem]"
            title={user.email}
          >
            {user.email}
          </span>
          <form action={logout}>
            <button
              type="submit"
              className="rounded-lg border border-line bg-white px-3 py-1.5 text-sm font-medium transition-colors hover:border-accent"
            >
              Log out
            </button>
          </form>
        </header>

        <main className="flex-1 px-4 py-8 sm:px-8">
          <div className="mx-auto max-w-6xl">{children}</div>
        </main>
      </div>
    </div>
  );
}
