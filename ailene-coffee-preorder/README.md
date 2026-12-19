# Pre-order Ailene Coffee

Web pre-order untuk Ailene Coffee: pelanggan memesan dan memilih jam ambil, Rina melihat daftar pesanan hari ini.

- Kebutuhan produk: [PRD.md](PRD.md)
- Setup teknis (Next.js, Supabase Auth, Cloudflare Workers): [docs/setup-guide.md](docs/setup-guide.md)
- Daftar pekerjaan dan cara ceknya: [test-list.md](test-list.md)

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server pengembangan di http://localhost:3000 |
| `npm run lint` | ESLint |
| `npm test` | Unit test (Vitest) |
| `npm run build` | Build Next.js |
| `npm run preview` | Build OpenNext dan jalankan di runtime Workers lokal (http://localhost:8787) |
| `npm run deploy` | Build dan deploy ke Cloudflare Workers |

Butuh Node.js 20.9 atau lebih baru. Salin env var ke `.env.local` (lihat setup-guide langkah 4); file ini tidak di-commit.
