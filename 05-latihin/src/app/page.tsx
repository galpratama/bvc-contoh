import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col justify-center gap-6 p-6">
      <h1 className="text-3xl font-semibold">LatihIn</h1>
      <p className="text-lg opacity-80">
        Latihan interview kerja pertama: 5 pertanyaan dari AI, feedback per jawaban, dan
        ringkasan di akhir sesi.
      </p>
      <Link
        href="/latihan"
        className="w-fit rounded-md bg-foreground px-4 py-2 font-medium text-background"
      >
        Mulai latihan
      </Link>
    </main>
  );
}
