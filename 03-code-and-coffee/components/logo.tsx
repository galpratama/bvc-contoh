import Link from "next/link";
import { site } from "@/lib/site";
import { CoffeeIcon } from "./icons";

export function Logo() {
  return (
    <Link
      href="/"
      className="flex shrink-0 items-center gap-2 font-bold tracking-tight"
    >
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent text-ink">
        <CoffeeIcon className="h-5 w-5" />
      </span>
      <span className="text-lg">{site.name}</span>
    </Link>
  );
}
