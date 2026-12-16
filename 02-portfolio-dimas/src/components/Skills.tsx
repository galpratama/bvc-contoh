import type { IconType } from "react-icons";
import {
  SiExpress, SiFigma, SiGit, SiNextdotjs, SiNodedotjs,
  SiPostgresql, SiReact, SiTailwindcss, SiTypescript,
} from "react-icons/si";
import { VscVscode } from "react-icons/vsc";
import { skillGroups, type SkillIcon } from "@/content";
import { Reveal } from "./Reveal";
import { Section } from "./ui";

const icons: Record<SkillIcon, IconType> = {
  react: SiReact,
  nextjs: SiNextdotjs,
  typescript: SiTypescript,
  tailwind: SiTailwindcss,
  nodejs: SiNodedotjs,
  express: SiExpress,
  postgresql: SiPostgresql,
  git: SiGit,
  figma: SiFigma,
  vscode: VscVscode,
};

export function Skills() {
  return (
    <Section id="skills" eyebrow="Skills" title="My tech stack">
      <div className="grid gap-6 md:grid-cols-3">
        {skillGroups.map((group, i) => (
          <Reveal key={group.name} delay={i * 0.1}>
            <div className="h-full rounded-2xl border border-line bg-surface p-6">
              <h3 className="font-semibold">{group.name}</h3>
              <ul className="mt-5 space-y-3">
                {group.items.map((item) => {
                  const Icon = icons[item.icon];
                  return (
                    <li
                      key={item.name}
                      className="group flex items-center gap-3 rounded-lg border border-transparent px-3 py-2 text-muted transition-colors hover:border-line hover:bg-accent-soft hover:text-fg"
                    >
                      <Icon aria-hidden className="h-5 w-5 transition-colors group-hover:text-accent" />
                      {item.name}
                    </li>
                  );
                })}
              </ul>
            </div>
          </Reveal>
        ))}
      </div>
    </Section>
  );
}
