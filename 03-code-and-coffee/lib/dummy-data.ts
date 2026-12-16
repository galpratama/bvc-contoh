import type { Article, Category } from "./types";

// Data contoh, sama dengan supabase/seed.sql.
// Tanggal dibuat tetap (bukan NOW()) supaya halaman bisa di-prerender.

export const categories: Category[] = [
  {
    id: "cat-tutorial",
    name: "Tutorial",
    slug: "tutorial",
    description: "Step-by-step guides and how-tos",
  },
  {
    id: "cat-opinion",
    name: "Opinion",
    slug: "opinion",
    description: "Thoughts and perspectives on tech",
  },
  {
    id: "cat-review",
    name: "Review",
    slug: "review",
    description: "Product and tool reviews",
  },
  {
    id: "cat-career",
    name: "Career",
    slug: "career",
    description: "Career advice for developers",
  },
];

export const articles: Article[] = [
  {
    id: "art-1",
    title: "Getting Started with React",
    slug: "getting-started-react",
    excerpt: "A practical guide for beginners who want to learn React.",
    content: `# Getting Started with React

React is still one of the most popular frontend libraries...

## Prerequisites
Before we begin, make sure you have...

## Setting Up Your First Project
Let's create our first React app...

## Understanding Components
Components are the building blocks...

## Conclusion
Now you have the basics to start building!`,
    cover_image: null,
    category: "Tutorial",
    tags: ["react", "javascript", "frontend", "beginner"],
    published: true,
    published_at: "2026-12-14T08:00:00Z",
    view_count: 0,
  },
  {
    id: "art-2",
    title: "Why I Write Specs Before Code",
    slug: "specs-before-code",
    excerpt: "Ten minutes of writing saves me hours of rework with AI tools.",
    content: `# Why I Write Specs Before Code

I used to open the editor and start typing right away...

## What Goes Into a Spec
Goal, features, what I will not build...

## How AI Tools Use It
A short spec keeps the agent on track...

## Final Verdict
Write the spec first. Every time.`,
    cover_image: null,
    category: "Opinion",
    tags: ["tools", "productivity", "ai", "workflow"],
    published: true,
    published_at: "2026-12-11T08:00:00Z",
    view_count: 0,
  },
  {
    id: "art-3",
    title: "Building a Career in Tech Without a CS Degree",
    slug: "tech-career-no-cs-degree",
    excerpt: "How I broke into tech and you can too.",
    content: `# Breaking Into Tech

You don't need a computer science degree...

## My Journey
I started from zero...

## Resources That Helped
Here are the resources I used...

## Tips for Success
Key advice for aspiring developers...`,
    cover_image: null,
    category: "Career",
    tags: ["career", "self-taught", "advice", "beginner"],
    published: true,
    published_at: "2026-12-09T08:00:00Z",
    view_count: 0,
  },
];
