import Image from "next/image";
import { FiArrowUpRight, FiGithub } from "react-icons/fi";
import { hasValue, projects, projectsSection } from "@/content";
import { Artwork } from "./Artwork";
import { Reveal } from "./Reveal";
import { ExternalLink, Section } from "./ui";

const linkClass =
  "btn-pop inline-flex items-center gap-1.5 rounded-full border border-line px-4 py-2 text-sm font-medium hover:border-accent hover:text-accent";

export function Projects() {
  return (
    <Section id="projects" eyebrow={projectsSection.label} title={projectsSection.title}>
      <div className="grid gap-6 md:grid-cols-2">
        {projects.map((project, i) => {
          // Tombol hanya untuk link asli; placeholder disembunyikan.
          const demo = hasValue(project.demo) ? project.demo : null;
          const repo = hasValue(project.repo) ? project.repo : null;
          // "ShopEase - Modern E-Commerce" -> "ShopEase" untuk gambar abstrak.
          const shortName = project.title.split(" - ")[0];

          return (
            // Kartu muncul berurutan: tiap kartu menunggu 0,12 detik dari kartu sebelumnya.
            <Reveal key={project.title} delay={i * 0.12}>
              <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition duration-300 hover:border-accent/60 hover:shadow-xl hover:shadow-accent/10">
                {/* Gambar 16:9, zoom halus saat kartu di-hover */}
                <div className="relative aspect-video overflow-hidden border-b border-line bg-bg">
                  <div className="absolute inset-0 transition-transform duration-700 ease-out group-hover:scale-105">
                    {hasValue(project.image) ? (
                      <Image
                        src={project.image}
                        alt={`Screenshot of ${project.title}`}
                        fill
                        loading="lazy"
                        sizes="(min-width: 768px) 50vw, 100vw"
                        className="object-cover"
                      />
                    ) : (
                      <Artwork label={shortName} variant={i} />
                    )}
                  </div>
                </div>

                <div className="flex flex-1 flex-col p-6">
                  <h3 className="text-xl font-semibold transition-colors duration-300 group-hover:text-accent">
                    {project.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-muted">{project.description}</p>
                  <ul className="mt-4 flex flex-wrap gap-2" aria-label="Tech stack">
                    {project.tech.map((t) => (
                      <li
                        key={t}
                        className="rounded-md border border-accent/20 bg-accent-soft px-2 py-0.5 text-xs font-medium text-accent"
                      >
                        {t}
                      </li>
                    ))}
                  </ul>
                  {(demo || repo) && (
                    <div className="mt-auto flex flex-wrap gap-3 pt-6">
                      {demo && (
                        <ExternalLink href={demo} className={linkClass}>
                          Live Demo <FiArrowUpRight aria-hidden />
                        </ExternalLink>
                      )}
                      {repo && (
                        <ExternalLink href={repo} className={linkClass}>
                          <FiGithub aria-hidden /> GitHub
                        </ExternalLink>
                      )}
                    </div>
                  )}
                </div>
              </article>
            </Reveal>
          );
        })}
      </div>
    </Section>
  );
}
