import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";

import { TaskBoard } from "@/components/tasks/TaskBoard";
import { TaskListSkeleton } from "@/components/tasks/TaskList";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Tugas saya · TaskFlow" };

export default function TasksPage() {
  return (
    <Suspense fallback={<TasksFallback />}>
      <TasksContent />
    </Suspense>
  );
}

async function TasksContent() {
  // Proxy sudah mengarahkan tamu ke /login. Cek ulang di sini (defense in depth).
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (!claims?.sub) redirect("/login");

  const email = typeof claims.email === "string" ? claims.email : "";
  return <TaskBoard email={email} />;
}

function TasksFallback() {
  return (
    <>
      <div className="h-[137px] border-b border-slate-200 bg-white" />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6">
        <div className="mb-5 h-10 animate-pulse rounded-lg bg-slate-100" />
        <TaskListSkeleton />
      </main>
    </>
  );
}
