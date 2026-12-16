import { FiArrowUpRight, FiGithub } from "react-icons/fi";
import { projects } from "@/content";
import { Reveal } from "./Reveal";
import { ExternalLink, Section, Text } from "./ui";

export function Projects() {
  return (
    <Section id="projects" eyebrow="Projects" title="Selected work">
      <div className="grid gap-6 md:grid-cols-2">
        {projects.map((project, i) => (
          <Reveal key={project.title} delay={(i % 2) * 0.1}>
            <article className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition duration-300 hover:-translate-y-1 hover:border-accent/60 hover:shadow-xl hover:shadow-accent/10">
              {/* Ganti dengan next/image saat screenshot asli sudah ada di public/projects/ */}
              <div className="flex aspect-video items-center justify-center border-b border-line bg-bg">
                <Text value={project.image} />
              </div>
              <div className="flex flex-1 flex-col p-6">
                <h3 className="text-xl font-semibold transition-colors group-hover:text-accent">
                  {project.title}
                </h3>
                <p className="mt-2 text-muted">{project.description}</p>
                <ul className="mt-4 flex flex-wrap gap-2">
                  {project.tech.map((t) => (
                    <li key={t} className="rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
                      {t}
                    </li>
                  ))}
                </ul>
                <div className="mt-auto flex flex-wrap gap-4 pt-6 text-sm">
                  <ExternalLink href={project.demo} className="inline-flex items-center gap-1 font-medium hover:text-accent">
                    Live demo <FiArrowUpRight aria-hidden />
                  </ExternalLink>
                  <ExternalLink href={project.repo} className="inline-flex items-center gap-1 font-medium hover:text-accent">
                    <FiGithub aria-hidden /> Code
                  </ExternalLink>
                </div>
              </div>
            </article>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
