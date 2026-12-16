@AGENTS.md

# TaskFlow

Pengelola tugas multi-user. Lihat README.md, SPEC.md, PLAN.md untuk detail.

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind 4
- Supabase (Postgres + Auth + RLS) lewat `@supabase/ssr`, validasi dengan Zod
- Deploy ke Cloudflare Workers lewat OpenNext (`wrangler.jsonc`, `open-next.config.ts`)
- Tes: Vitest (`tests/unit`, `tests/rls`)

## Perintah

- `npm run dev`: server dev
- `npm test`: semua tes (tes RLS butuh `.secrets.test.local`)
- `npm run lint`: ESLint
- `npm run build`: build Next.js
- `npm run build:worker`: build OpenNext + cek bundle worker
- `npx prettier --write <file>`: format (otomatis lewat hook sesudah Write/Edit)

## Aturan

- Pakai npm, bukan pnpm/yarn/bun.
- Jalankan `npm test` sebelum bilang pekerjaan selesai. Kalau gagal, laporkan, jangan bilang selesai.
- Jangan baca atau commit `.env.local` dan `.secrets.test.local`.
