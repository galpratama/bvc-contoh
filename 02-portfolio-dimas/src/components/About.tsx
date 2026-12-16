import { about } from "@/content";
import { Reveal } from "./Reveal";
import { Section, Text } from "./ui";

export function About() {
  return (
    <Section id="about" eyebrow="About" title="A developer who ships">
      <div className="grid items-center gap-12 md:grid-cols-[2fr_3fr]">
        <Reveal>
          <div className="flex aspect-square w-full max-w-sm items-center justify-center rounded-2xl border border-dashed border-line bg-surface">
            <Text value={about.photo} />
          </div>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="space-y-4 text-lg leading-relaxed text-muted">
            {about.bio.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          <dl className="mt-10 grid gap-4 sm:grid-cols-3">
            {about.stats.map((stat) => (
              <div key={stat.label} className="rounded-xl border border-line bg-surface p-5">
                <dt className="text-sm text-muted">{stat.label}</dt>
                <dd className="mt-2 text-sm">
                  <Text value={stat.value} />
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </Section>
  );
}
