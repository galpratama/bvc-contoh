import type { Metadata } from "next";
import Link from "next/link";
import { AuthorAvatar } from "@/components/author-card";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "About",
  description: `About ${site.author.name}, the writer behind ${site.name}.`,
};

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-2xl px-5 pt-12 sm:pt-16">
      <div className="flex items-center gap-5">
        <AuthorAvatar size="h-20 w-20 text-3xl" />
        <div>
          <p className="text-sm font-semibold tracking-widest text-accent-ink uppercase">
            About
          </p>
          <h1 className="mt-1 text-4xl font-bold tracking-tight">
            Hi, I&apos;m {site.author.name}
          </h1>
          <p className="mt-1 text-muted">{site.author.role}</p>
        </div>
      </div>

      <div className="article-body mt-10">
        <p>
          I&apos;m a tech writer who spends most days turning complicated
          technical ideas into words people actually want to read. {site.name}{" "}
          is my personal corner of the internet for everything that doesn&apos;t
          fit in documentation.
        </p>
        <p>
          Here you&apos;ll find tutorials, honest opinions, tool reviews, and
          career notes for developers. Some posts are polished guides, others
          are thinking out loud over a cup of coffee.
        </p>
        <h2>What I write about</h2>
        <ul>
          <li>Coding fundamentals and practical tutorials</li>
          <li>Developer tools, AI assistants, and workflows</li>
          <li>Writing specs, docs, and clear technical content</li>
          <li>Building a career in tech, with or without a CS degree</li>
        </ul>
        <p>
          Thanks for stopping by. Grab a coffee and{" "}
          <Link href="/">start reading</Link>.
        </p>
      </div>
    </div>
  );
}
