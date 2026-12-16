import Image from "next/image";
import { about, hasValue, profile } from "@/content";
import { Artwork } from "./Artwork";
import { CountUp } from "./CountUp";
import { Reveal } from "./Reveal";
import { StatusDot } from "./ui";

// "Dimas Arya" -> "DA"
const initials = profile.name
  .split(" ")
  .map((w) => w[0])
  .join("")
  .toUpperCase();

export function About() {
  return (
    <section id="about" className="mx-auto max-w-6xl overflow-x-clip px-4 py-24 sm:px-6 md:py-32">
      <div className="grid items-center gap-14 md:grid-cols-[2fr_3fr] md:gap-16">
        {/* Foto: masuk dari kiri */}
        <Reveal from="left" className="mx-auto w-full max-w-sm md:max-w-none">
          <div className="relative">
            {/* garis aksen di belakang foto */}
            <div
              aria-hidden
              className="absolute inset-0 translate-x-4 translate-y-4 rounded-3xl border-2 border-accent/70"
            />
            {/* Foto asli kalau about.photo berisi path; kalau belum, gambar abstrak dengan inisial. */}
            <div className="relative aspect-[4/5] overflow-hidden rounded-3xl border border-line bg-surface ring-1 ring-accent/30">
              {hasValue(about.photo) ? (
                <Image
                  src={about.photo}
                  alt={`Portrait of ${profile.name}`}
                  fill
                  loading="lazy"
                  sizes="(min-width: 768px) 40vw, 100vw"
                  className="object-cover"
                />
              ) : (
                <Artwork label={initials} size="lg" />
              )}
            </div>
            <span className="absolute -bottom-4 left-6 inline-flex items-center gap-2 rounded-full border border-line bg-bg px-4 py-2 text-sm font-medium shadow-lg shadow-black/40">
              <StatusDot />
              {about.badge}
            </span>
          </div>
        </Reveal>

        {/* Teks: masuk dari kanan */}
        <Reveal from="right" delay={0.1}>
          <p className="text-sm font-semibold tracking-widest text-accent uppercase">{about.label}</p>
          <h2 className="mt-3 text-3xl font-bold tracking-tight sm:text-4xl">{about.heading}</h2>
          <div className="mt-6 space-y-4 text-lg leading-relaxed text-muted">
            {about.bio.map((p) => (
              <p key={p}>{p}</p>
            ))}
          </div>
          {/* flex-wrap: rapi untuk satu statistik maupun beberapa */}
          <dl className="mt-10 flex flex-wrap gap-4">
            {about.stats.map((stat) => (
              // dt tetap duluan di DOM (urutan HTML yang benar), ditampilkan di bawah angka.
              <div key={stat.label} className="flex min-w-44 flex-col-reverse rounded-2xl border border-line bg-surface px-6 py-5">
                <dt className="mt-2 text-sm text-muted">{stat.label}</dt>
                <dd className="text-3xl font-bold text-fg">
                  <CountUp value={stat.value} suffix={stat.suffix} />
                </dd>
              </div>
            ))}
          </dl>
        </Reveal>
      </div>
    </section>
  );
}
