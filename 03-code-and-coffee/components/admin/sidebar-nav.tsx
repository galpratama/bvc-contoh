"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const items = [
  {
    href: "/admin",
    label: "Dashboard",
    isActive: (p: string) => p === "/admin",
    icon: (
      <path d="M4 13h6V4H4v9Zm0 7h6v-5H4v5Zm10 0h6v-9h-6v9Zm0-16v5h6V4h-6Z" />
    ),
  },
  {
    href: "/admin/articles",
    label: "Articles",
    isActive: (p: string) => p.startsWith("/admin/articles"),
    icon: (
      <>
        <path d="M6 3.5h8.5L19 8v12.5H6V3.5Z" />
        <path d="M14 3.5V8h5M9 12.5h7M9 16h7" />
      </>
    ),
  },
];

/** Menu admin. Vertikal di sidebar (desktop), horizontal di HP. */
export function SidebarNav() {
  const pathname = usePathname();

  return (
    <nav aria-label="Admin" className="flex gap-1 lg:flex-col">
      {items.map((item) => {
        const active = item.isActive(pathname);
        return (
          <Link
            key={item.href}
            href={item.href}
            aria-current={active ? "page" : undefined}
            className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              active
                ? "bg-accent-soft text-accent-ink"
                : "text-muted hover:bg-[#f1ede6] hover:text-ink"
            }`}
          >
            <svg
              className="h-5 w-5 shrink-0"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth={1.75}
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              {item.icon}
            </svg>
            {item.label}
          </Link>
        );
      })}
    </nav>
  );
}
