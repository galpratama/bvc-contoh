import { HeaderNav } from "./header-nav";
import { Logo } from "./logo";

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-paper/85 backdrop-blur">
      <div className="relative mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-2 gap-y-1 px-5 py-3 sm:h-16 sm:flex-nowrap sm:py-0">
        <Logo />
        <HeaderNav />
      </div>
    </header>
  );
}
