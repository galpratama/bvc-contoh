import type { IconType } from "react-icons";
import {
  SiExpress, SiFigma, SiGit, SiGithub, SiNextdotjs, SiNodedotjs,
  SiPostgresql, SiReact, SiTailwindcss, SiTypescript, SiVercel,
} from "react-icons/si";
import { TbApi } from "react-icons/tb";
import { VscVscode } from "react-icons/vsc";
import { skillGroups, skillsSection, type SkillIcon } from "@/content";
import { Reveal } from "./Reveal";

const icons: Record<SkillIcon, IconType> = {
  react: SiReact,
  nextjs: SiNextdotjs,
  typescript: SiTypescript,
  tailwind: SiTailwindcss,
  nodejs: SiNodedotjs,
  express: SiExpress,
  postgresql: SiPostgresql,
  restapi: TbApi,
  git: SiGit,
  github: SiGithub,
  figma: SiFigma,
  vscode: VscVscode,
  vercel: SiVercel,
};

export function Skills() {
  return (
    <section id="skills" className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">
      <Reveal>
        <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{skillsSection.title}</h2>
        <p className="mt-3 text-lg text-muted">{skillsSection.subtitle}</p>
      </Reveal>

      {/* Satu baris per kelompok, dipisah garis tipis: nama kelompok di kiri, chip di kanan. */}
      <div className="mt-12 divide-y divide-line border-y border-line">
        {skillGroups.map((group, i) => (
          <Reveal key={group.name} delay={i * 0.1}>
            <div className="grid gap-5 py-8 md:grid-cols-[12rem_1fr] md:items-center">
              <h3 className="text-sm font-semibold tracking-widest text-accent uppercase">{group.name}</h3>
              <ul className="flex flex-wrap gap-3">
                {group.items.map((item) => {
                  const Icon = icons[item.icon];
                  return (
                    <li
                      key={item.name}
                      className="group inline-flex items-center gap-2.5 rounded-full border border-line bg-surface px-4 py-2.5 text-sm font-medium text-fg/90 transition duration-300 ease-out hover:-translate-y-1 hover:border-accent/70 hover:bg-accent-soft hover:text-fg hover:shadow-[0_0_24px_-4px_rgb(59_130_246_/_0.6)] motion-reduce:hover:translate-y-0"
                    >
                      <Icon
                        aria-hidden
                        className="h-4.5 w-4.5 text-muted transition-colors duration-300 group-hover:text-accent"
                      />
                      {item.name}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        ))}
      </div>
    </section>
  );
}
