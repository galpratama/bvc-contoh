// Semua teks website ada di sini. Placeholder ditulis "[ISI ...]" / "[TESTIMONI ASLI]"
// supaya kelihatan di layar dan bisa dicari: grep -rn "\[ISI\|\[TESTIMONI" src
// Jangan ganti placeholder dengan angka, testimoni, atau nama klien karangan.

export const isPlaceholder = (value: string) => value.startsWith("[");

export const profile = {
  name: "Dimas Arya",
  title: "Full-stack Web Developer",
  tagline: "I build modern web experiences that users love",
  location: "Jakarta, Indonesia",
  email: "dimas@example.com",
};

export const about = {
  bio: [
    "I'm a freelance full-stack developer based in Jakarta, with 3 years of experience building for the web.",
    "I help startup founders and small agencies ship fast, reliable products with React, Next.js and Node.js.",
    "I care about clean code, clear communication and interfaces that feel good to use.",
  ],
  photo: "[ISI FOTO DIMAS]",
  stats: [
    { value: "[ISI ANGKA ASLI]", label: "Projects delivered" },
    { value: "[ISI ANGKA ASLI]", label: "Happy clients" },
    { value: "[ISI ANGKA ASLI]", label: "Countries worked with" },
  ],
};

export type SkillIcon =
  | "react" | "nextjs" | "typescript" | "tailwind"
  | "nodejs" | "express" | "postgresql"
  | "git" | "figma" | "vscode";

export const skillGroups: { name: string; items: { name: string; icon: SkillIcon }[] }[] = [
  {
    name: "Frontend",
    items: [
      { name: "React", icon: "react" },
      { name: "Next.js", icon: "nextjs" },
      { name: "TypeScript", icon: "typescript" },
      { name: "Tailwind CSS", icon: "tailwind" },
    ],
  },
  {
    name: "Backend",
    items: [
      { name: "Node.js", icon: "nodejs" },
      { name: "Express", icon: "express" },
      { name: "PostgreSQL", icon: "postgresql" },
    ],
  },
  {
    name: "Tools",
    items: [
      { name: "Git", icon: "git" },
      { name: "Figma", icon: "figma" },
      { name: "VS Code", icon: "vscode" },
    ],
  },
];

export const projects = [
  {
    title: "E-commerce Platform",
    description:
      "An online store with product catalog, cart and secure checkout powered by Stripe.",
    tech: ["Next.js", "Stripe"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
  {
    title: "Dashboard Analytics",
    description:
      "An interactive dashboard that turns raw data into clear, filterable charts.",
    tech: ["React", "D3.js"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
  {
    title: "Mobile App",
    description:
      "A cross-platform mobile app for iOS and Android built from a single codebase.",
    tech: ["React Native"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
  {
    title: "SaaS Landing Page",
    description:
      "A fast, animated marketing page designed to explain the product and convert visitors.",
    tech: ["Next.js", "Motion"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
];

export const testimonials = [
  { quote: "[TESTIMONI ASLI]", name: "[ISI NAMA]", role: "[ISI PERAN]" },
  { quote: "[TESTIMONI ASLI]", name: "[ISI NAMA]", role: "[ISI PERAN]" },
  { quote: "[TESTIMONI ASLI]", name: "[ISI NAMA]", role: "[ISI PERAN]" },
];

export const socials = [
  { name: "GitHub", icon: "github", href: "[ISI LINK GITHUB]" },
  { name: "LinkedIn", icon: "linkedin", href: "[ISI LINK LINKEDIN]" },
  { name: "X", icon: "x", href: "[ISI LINK X]" },
] as const;

export const navLinks = [
  { label: "About", href: "#about" },
  { label: "Skills", href: "#skills" },
  { label: "Projects", href: "#projects" },
  { label: "Contact", href: "#contact" },
];
