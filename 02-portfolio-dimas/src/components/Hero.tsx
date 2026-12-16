import { profile } from "@/content";
import { Reveal } from "./Reveal";

export function Hero() {
  return (
    <section id="top" className="relative flex min-h-svh items-center overflow-hidden">
      {/* cahaya aksen halus di belakang */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 left-1/2 h-[36rem] w-[36rem] -translate-x-1/2 rounded-full bg-accent/15 blur-[120px]"
      />
      <div className="relative mx-auto w-full max-w-6xl px-4 pt-16 sm:px-6">
        <Reveal>
          <p className="inline-flex items-center gap-2 rounded-full border border-line px-3 py-1 text-sm text-muted">
            <span className="h-2 w-2 rounded-full bg-accent" />
            {profile.title} · {profile.location}
          </p>
        </Reveal>
        <Reveal delay={0.1}>
          <h1 className="mt-6 text-5xl font-extrabold tracking-tight sm:text-7xl">
            Hi, I&apos;m {profile.name}.
          </h1>
        </Reveal>
        <Reveal delay={0.2}>
          <p className="mt-6 max-w-2xl text-xl text-muted sm:text-2xl">{profile.tagline}.</p>
        </Reveal>
        <Reveal delay={0.3}>
          <div className="mt-10 flex flex-col gap-4 sm:flex-row">
            <a
              href="#contact"
              className="rounded-full bg-accent px-7 py-3 text-center font-semibold text-fg transition hover:-translate-y-0.5 hover:bg-accent/90 hover:shadow-lg hover:shadow-accent/25"
            >
              Contact Me
            </a>
            <a
              href="#projects"
              className="rounded-full border border-line px-7 py-3 text-center font-semibold transition hover:-translate-y-0.5 hover:border-accent hover:text-accent"
            >
              View Projects
            </a>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
