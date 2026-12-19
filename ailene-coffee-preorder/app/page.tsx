import { APP_NAME } from "@/lib/app-info";

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-3 px-4 py-16 text-center">
      <h1 className="text-3xl font-semibold tracking-tight">{APP_NAME}</h1>
      <p className="max-w-sm text-lg text-zinc-600 dark:text-zinc-400">
        Pre-order segera hadir. Pesan sebelum datang, ambil tanpa antre.
      </p>
    </main>
  );
}
