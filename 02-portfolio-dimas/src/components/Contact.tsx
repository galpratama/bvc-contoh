import { FiMail, FiMapPin } from "react-icons/fi";
import { contactSection, getActiveSocials, profile } from "@/content";
import { ContactForm } from "./ContactForm";
import { Reveal } from "./Reveal";
import { SocialLinks, StatusDot } from "./ui";

export function Contact() {
  return (
    <section id="contact" className="mx-auto max-w-6xl px-4 py-24 sm:px-6 md:py-32">
      <div className="grid gap-12 md:grid-cols-[2fr_3fr]">
        <Reveal>
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{contactSection.heading}</h2>
          <p className="mt-4 text-lg text-muted">{contactSection.subtext}</p>

          <ul className="mt-10 space-y-5">
            <li>
              <a
                href={`mailto:${profile.email}`}
                className="group inline-flex items-center gap-3 transition-colors hover:text-accent"
              >
                <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface transition-colors group-hover:border-accent">
                  <FiMail aria-hidden className="h-4 w-4 text-accent" />
                </span>
                <span className="link-underline">{profile.email}</span>
              </a>
            </li>
            <li className="flex items-center gap-3 text-muted">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface">
                <FiMapPin aria-hidden className="h-4 w-4 text-accent" />
              </span>
              {profile.location}
            </li>
            <li className="flex items-center gap-3 text-muted">
              <span className="flex h-10 w-10 items-center justify-center rounded-full border border-line bg-surface">
                <StatusDot />
              </span>
              {contactSection.status}
            </li>
          </ul>

          <SocialLinks items={getActiveSocials()} className="mt-10" />
        </Reveal>

        <Reveal delay={0.1}>
          <div className="rounded-2xl border border-line bg-surface p-6 sm:p-8">
            <ContactForm />
          </div>
        </Reveal>
      </div>
    </section>
  );
}
