import type { IconType } from "react-icons";
import { FaLinkedin } from "react-icons/fa6";
import { FiMail, FiMapPin } from "react-icons/fi";
import { SiGithub, SiX } from "react-icons/si";
import { isPlaceholder, profile, socials } from "@/content";
import { ContactForm } from "./ContactForm";
import { Reveal } from "./Reveal";
import { ExternalLink, Section } from "./ui";

const socialIcons: Record<(typeof socials)[number]["icon"], IconType> = {
  github: SiGithub,
  linkedin: FaLinkedin,
  x: SiX,
};

export function Contact() {
  return (
    <Section id="contact" eyebrow="Contact" title="Let's build something together">
      <div className="grid gap-12 md:grid-cols-[2fr_3fr]">
        <Reveal>
          <p className="text-lg text-muted">
            Have a project in mind or need an extra pair of hands? Send me a message and I&apos;ll get
            back to you soon.
          </p>
          <ul className="mt-8 space-y-4">
            <li>
              <a
                href={`mailto:${profile.email}`}
                className="inline-flex items-center gap-3 transition-colors hover:text-accent"
              >
                <FiMail aria-hidden className="h-5 w-5 text-accent" />
                {profile.email}
              </a>
            </li>
            <li className="inline-flex items-center gap-3 text-muted">
              <FiMapPin aria-hidden className="h-5 w-5 text-accent" />
              {profile.location}
            </li>
          </ul>
          <ul className="mt-8 space-y-3">
            {socials.map((s) => {
              const Icon = socialIcons[s.icon];
              return (
                <li key={s.name}>
                  <ExternalLink
                    href={s.href}
                    label={s.name}
                    className="inline-flex items-center gap-3 text-muted transition-colors hover:text-accent"
                  >
                    <Icon aria-hidden className="h-5 w-5" />
                    {s.name}
                    {isPlaceholder(s.href) && <span className="placeholder text-xs">{s.href}</span>}
                  </ExternalLink>
                </li>
              );
            })}
          </ul>
        </Reveal>
        <Reveal delay={0.1}>
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <ContactForm />
          </div>
        </Reveal>
      </div>
    </Section>
  );
}
