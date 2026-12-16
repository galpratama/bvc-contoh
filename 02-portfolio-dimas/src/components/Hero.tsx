import { getActiveSocials, profile, skillGroups } from "@/content";
import { Reveal } from "./Reveal";
import { SocialLinks } from "./ui";

const heroSocials = getActiveSocials().filter((s) => s.inHero);

// Urutan muncul: label → nama → title → tagline → tombol → ikon sosial → jendela kode.
const step = 0.12;

export function Hero() {
  const [firstName, ...rest] = profile.name.split(" ");

  return (
    <section id="top" className="relative flex min-h-svh items-center overflow-hidden">
      {/* cahaya aksen halus di belakang */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-40 right-0 h-[36rem] w-[36rem] rounded-full bg-accent/15 blur-[120px]"
      />
      <div className="relative mx-auto grid w-full max-w-6xl items-center gap-16 px-4 pt-24 pb-16 sm:px-6 lg:grid-cols-[3fr_2fr]">
        <div className="text-left">
          <Reveal>
            <p className="text-sm font-semibold tracking-widest text-accent uppercase">Hello, I&apos;m</p>
          </Reveal>
          <Reveal delay={step}>
            <h1 className="mt-3 text-5xl font-extrabold tracking-tight sm:text-7xl">
              <span className="bg-linear-to-r from-accent via-sky-400 to-cyan-300 bg-clip-text text-transparent">
                {firstName}
              </span>{" "}
              {rest.join(" ")}
            </h1>
          </Reveal>
          <Reveal delay={step * 2}>
            <p className="mt-4 text-lg font-semibold text-fg/90 sm:text-xl">{profile.title}</p>
          </Reveal>
          <Reveal delay={step * 3}>
            <p className="mt-6 max-w-xl text-2xl leading-snug font-light text-muted sm:text-3xl">
              {profile.tagline}.
            </p>
          </Reveal>
          <Reveal delay={step * 4}>
            <div className="mt-10 flex flex-col gap-4 sm:flex-row">
              <a
                href="#contact"
                className="rounded-full bg-accent px-7 py-3 text-center font-semibold text-fg btn-pop hover:bg-accent/90 hover:shadow-lg hover:shadow-accent/25"
              >
                Let&apos;s Talk
              </a>
              <a
                href="#projects"
                className="rounded-full border border-line px-7 py-3 text-center font-semibold btn-pop hover:border-accent hover:text-accent"
              >
                View My Work
              </a>
            </div>
          </Reveal>
          {heroSocials.length > 0 && (
            <Reveal delay={step * 5}>
              <SocialLinks items={heroSocials} className="mt-8" />
            </Reveal>
          )}
        </div>

        <Reveal delay={step * 4} className="hidden lg:block">
          <CodeWindow />
        </Reveal>
      </div>
    </section>
  );
}

// Jendela kode dekoratif; isinya diambil dari content.ts, jadi tidak ada data karangan.
function CodeWindow() {
  const stack = skillGroups.flatMap((g) => g.items.map((i) => i.name)).slice(0, 5);
  const str = (v: string) => <span className="text-emerald-300">&quot;{v}&quot;</span>;
  const key = (k: string) => <span className="text-sky-300">{k}</span>;

  return (
    <div
      aria-hidden
      className="rotate-1 rounded-2xl border border-line bg-surface/80 shadow-2xl shadow-accent/10 backdrop-blur transition duration-500 hover:rotate-0"
    >
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <span className="h-3 w-3 rounded-full bg-red-500/80" />
        <span className="h-3 w-3 rounded-full bg-yellow-500/80" />
        <span className="h-3 w-3 rounded-full bg-green-500/80" />
        <span className="ml-3 text-xs text-muted">developer.ts</span>
      </div>
      <pre className="overflow-x-auto p-5 font-mono text-[13px] leading-relaxed text-fg/90">
        <code>
          <span className="text-accent">const</span> developer = {"{"}
          {"\n  "}
          {key("name")}: {str(profile.name)},
          {"\n  "}
          {key("role")}: {str(profile.title)},
          {"\n  "}
          {key("location")}: {str(profile.location)},
          {"\n  "}
          {key("experience")}: {str("3 years")},
          {"\n  "}
          {key("stack")}: [
          {stack.map((s, i) => (
            <span key={s}>
              {"\n    "}
              {str(s)}
              {i < stack.length - 1 ? "," : ""}
            </span>
          ))}
          {"\n  "}],
          {"\n"}
          {"};"}
          {"\n\n"}
          <span className="text-muted">{"// Let's build something great."}</span>
        </code>
      </pre>
    </div>
  );
}
