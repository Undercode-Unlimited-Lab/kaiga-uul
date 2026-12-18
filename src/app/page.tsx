import { Suspense } from "react";
import { TaigaApp } from "@/components/taiga/taiga-app";
import { getSession } from "@/lib/session";

async function SessionGate() {
  const session = await getSession();
  return <TaigaApp initialUserId={session?.userId ?? null} />;
}

export default function HomePage() {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center p-6 text-sm text-[var(--muted)]">
          Memuat sesi...
        </main>
      }
    >
      <SessionGate />
    </Suspense>
  );
}
