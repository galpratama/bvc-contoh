import { testimonials } from "@/content";
import { Reveal } from "./Reveal";
import { Section, Text } from "./ui";

export function Testimonials() {
  return (
    <Section id="testimonials" eyebrow="Testimonials" title="What clients say">
      <div className="grid gap-6 md:grid-cols-3">
        {testimonials.map((t, i) => (
          <Reveal key={i} delay={i * 0.1}>
            <figure className="flex h-full flex-col rounded-2xl border border-line bg-surface p-6">
              <span aria-hidden className="text-4xl leading-none text-accent">&ldquo;</span>
              <blockquote className="mt-2 flex-1 text-muted">
                <Text value={t.quote} />
              </blockquote>
              <figcaption className="mt-6 space-y-1 text-sm">
                <div className="font-semibold"><Text value={t.name} /></div>
                <div className="text-muted"><Text value={t.role} /></div>
              </figcaption>
            </figure>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
