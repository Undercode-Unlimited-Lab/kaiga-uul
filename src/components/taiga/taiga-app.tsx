import { useEffect, useState } from "react";
import { loadSession, type ExtensionSession } from "@/lib/ext-session";
import { LoginView } from "./login-view";
import { Workbench } from "./workbench";

export function TaigaApp() {
  const [session, setSession] = useState<ExtensionSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    loadSession()
      .then((saved) => {
        if (!cancelled) setSession(saved);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (loading) {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center justify-center p-6 text-sm text-[var(--muted)]">
        Memuat sesi...
      </main>
    );
  }

  if (!session) {
    return (
      <LoginView
        sessionNotice={sessionNotice}
        onSuccess={(next) => {
          setSessionNotice(null);
          setSession(next);
        }}
      />
    );
  }

  return (
    <Workbench
      session={session}
      onLogout={(notice) => {
        setSessionNotice(notice ?? null);
        setSession(null);
      }}
    />
  );
}
