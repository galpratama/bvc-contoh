// Semua teks website ada di sini.
// Data yang belum ada ditulis "[ISI ...]" supaya bisa dicari: grep -rn "\[ISI" src
// Placeholder TIDAK tampil di halaman: foto/screenshot diganti gambar abstrak,
// link/ikon yang belum punya URL asli disembunyikan.
// Jangan ganti placeholder dengan angka, testimoni, link, atau nama klien karangan.

export const isPlaceholder = (value: string) => value.startsWith("[");

// true kalau nilainya ada dan bukan placeholder.
export const hasValue = (value?: string): value is string => !!value && !isPlaceholder(value);

export const profile = {
  name: "Dimas Arya",
  title: "Full-stack Web Developer",
  tagline: "I build modern web experiences that users love",
  location: "Jakarta, Indonesia",
  email: "dimas@dimasarya.test",
};

export const about = {
  label: "About Me",
  heading: "Passionate about creating impactful digital experiences",
  bio: [
    "I'm a full-stack developer based in Jakarta with 3+ years of experience building web applications. I specialize in the React ecosystem and love turning complex problems into simple, beautiful solutions.",
    "Currently available for freelance projects and collaborations.",
  ],
  badge: "Available for freelance",
  // Path di public/ (mis. "/dimas.jpg"). Selama placeholder, tampil gambar abstrak dengan inisial.
  photo: "[ISI FOTO DIMAS]",
  // Angka dianimasikan menghitung naik. Tambahkan statistik lain hanya kalau angkanya asli.
  stats: [{ value: 3, suffix: "+", label: "Years Experience" }],
};

export type SkillIcon =
  | "react" | "nextjs" | "typescript" | "tailwind"
  | "nodejs" | "express" | "postgresql" | "restapi"
  | "git" | "github" | "figma" | "vscode" | "vercel";

export const skillsSection = {
  title: "Skills & Expertise",
  subtitle: "Technologies I work with daily",
};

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
      { name: "REST API", icon: "restapi" },
    ],
  },
  {
    name: "Tools",
    items: [
      { name: "Git", icon: "git" },
      { name: "GitHub", icon: "github" },
      { name: "Figma", icon: "figma" },
      { name: "VS Code", icon: "vscode" },
      { name: "Vercel", icon: "vercel" },
    ],
  },
];

export const projectsSection = {
  label: "Featured Work",
  title: "Projects I'm Proud Of",
};

// image: path di public/ (mis. "/projects/shopease.png"). Selama "[ISI SCREENSHOT]",
//        tampil gambar abstrak dengan nama proyek.
// demo / repo: tombol hanya tampil kalau berisi URL asli (placeholder atau kosong = disembunyikan).
export const projects: {
  title: string;
  description: string;
  tech: string[];
  image: string;
  demo?: string;
  repo?: string;
}[] = [
  {
    title: "ShopEase - Modern E-Commerce",
    description:
      "An online store with secure payments, inventory management and an admin dashboard to run it all in one place.",
    tech: ["Next.js", "Stripe", "PostgreSQL"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
  {
    title: "DataViz Pro - Analytics Dashboard",
    description:
      "An analytics dashboard with interactive charts and reports that make complex data easy to explore.",
    tech: ["React", "D3.js", "Node.js"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
  {
    title: "FitTrack - Fitness Companion",
    description:
      "A mobile app that helps users log their workouts and keep track of their nutrition.",
    tech: ["React Native", "Firebase"],
    image: "[ISI SCREENSHOT]",
  },
  {
    title: "CloudSync - SaaS Website",
    description:
      "A SaaS landing page with smooth, subtle animations that walk visitors through the product.",
    tech: ["Next.js", "Motion", "Vercel"],
    image: "[ISI SCREENSHOT]",
    demo: "[ISI LINK DEMO]",
    repo: "[ISI LINK REPO]",
  },
];

// inHero: tampil juga di Hero (Hero hanya GitHub, LinkedIn, X).
// Ikon hanya tampil kalau href berisi URL asli; pakai `getActiveSocials()` di komponen.
export const socials = [
  { name: "GitHub", icon: "github", href: "[ISI LINK GITHUB]", inHero: true },
  { name: "LinkedIn", icon: "linkedin", href: "[ISI LINK LINKEDIN]", inHero: true },
  { name: "X", icon: "x", href: "[ISI LINK X]", inHero: true },
  { name: "Dribbble", icon: "dribbble", href: "[ISI LINK DRIBBBLE]", inHero: false },
] as const;

// Fungsi (bukan konstanta) supaya bisa dibuang dari bundle browser oleh tree-shaking;
// komponen client yang mengimpor content.ts tidak ikut membawa data sosial.
export const getActiveSocials = () => socials.filter((s) => hasValue(s.href));
export type ActiveSocial = ReturnType<typeof getActiveSocials>[number];

export const contactSection = {
  heading: "Let's Work Together",
  subtext: "Have a project in mind? Let's discuss how I can help.",
  status: "Currently available for freelance",
  success: "Thanks! I'll get back to you within 24 hours.",
};

// Dipakai form (dropdown) dan Server Action (validasi), jadi cukup diubah di sini.
export const subjectOptions = [
  "General Inquiry",
  "Project Discussion",
  "Job Opportunity",
  "Other",
] as const;

export const budgetOptions = ["<$1k", "$1k-5k", "$5k-10k", "$10k+", "Not Sure"] as const;

export const navLinks = [
  { label: "About", href: "#about" },
  { label: "Skills", href: "#skills" },
  { label: "Projects", href: "#projects" },
  { label: "Contact", href: "#contact" },
];
