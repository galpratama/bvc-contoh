import type { Metadata } from "next";

export const metadata: Metadata = {
  title: {
    default: "Admin",
    template: "%s | Admin · Code & Coffee",
  },
  // Admin panel tidak perlu muncul di mesin pencari
  robots: { index: false, follow: false },
};

export default function AdminRootLayout({ children }: LayoutProps<"/admin">) {
  return <div className="flex min-h-full flex-1 flex-col bg-[#f6f3ee]">{children}</div>;
}
