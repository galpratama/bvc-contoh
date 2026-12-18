import { Suspense } from "react";
import { LoginForm } from "./login-form";

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-6 p-6">
      <div>
        <h1 className="text-2xl font-semibold">Masuk ke LatihIn</h1>
        <p className="mt-1 text-sm opacity-70">Gunakan email dan password akunmu.</p>
      </div>
      <Suspense fallback={<LoginForm next="/latihan" />}>
        <FormDenganTujuan searchParams={searchParams} />
      </Suspense>
    </main>
  );
}

async function FormDenganTujuan({
  searchParams,
}: {
  searchParams: PageProps<"/login">["searchParams"];
}) {
  const { next } = await searchParams;
  return <LoginForm next={typeof next === "string" ? next : "/latihan"} />;
}
