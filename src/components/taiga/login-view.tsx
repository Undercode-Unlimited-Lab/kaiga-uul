import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, RefreshCw } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { ThemeSelect } from "@/components/theme-select";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { readTaigaSessionFromOpenTab, saveSession, type ExtensionSession } from "@/lib/ext-session";
import { loginSchema, type LoginInput } from "@/lib/schemas";
import { TaigaClient } from "@/lib/taiga-client";

interface LoginViewProps {
  onSuccess: (session: ExtensionSession) => void;
  sessionNotice?: string | null;
}

export function LoginView({ onSuccess, sessionNotice }: LoginViewProps) {
  const [showToken, setShowToken] = useState(false);
  const [syncingTab, setSyncingTab] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      authToken: "",
      userId: "",
    },
  });

  const verifyAndSave = async (session: ExtensionSession) => {
    const client = new TaigaClient(session.authToken);
    await client.listProjects(session.userId);
    await saveSession(session);
    onSuccess(session);
  };

  const handleAutoSync = async () => {
    setServerError(null);
    setSyncingTab(true);
    try {
      const session = await readTaigaSessionFromOpenTab();
      await verifyAndSave(session);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Gagal mengambil sesi dari tab Taiga.");
    } finally {
      setSyncingTab(false);
    }
  };

  const onSubmit = async (values: unknown) => {
    const parsed = values as LoginInput;
    setServerError(null);
    try {
      await verifyAndSave({ authToken: parsed.authToken, userId: parsed.userId });
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Gagal memverifikasi token.");
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="mx-auto w-full max-w-4xl px-4 pt-4 flex flex-wrap items-center justify-between gap-2 pb-3">
        <p className="text-xs font-bold text-[var(--muted)]">
          projects.digitaltelkom.id
        </p>
        <ThemeSelect id="login-theme-select" />
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-6">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-5"
        >
          <div className="mb-4 flex items-center gap-3">
            <img
              src="/icons/icon-128.png"
              alt="Logo kaiga-uul"
              width={52}
              height={52}
              className="h-[52px] w-[52px] shrink-0 rounded-sm border border-[var(--border-soft)] bg-white p-0.5 object-contain"
            />
            <div>
              <h1 className="text-xl font-bold text-[var(--ink)]">kaiga-uul</h1>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Berjalan langsung dari browser Anda tanpa server perantara.
              </p>
            </div>
          </div>

          {sessionNotice ? (
            <div
              role="status"
              className="mb-4 rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2.5 text-sm text-[var(--err-ink)]"
            >
              {sessionNotice}
            </div>
          ) : null}

          {serverError ? (
            <div
              role="alert"
              className="mb-4 rounded-sm border border-[var(--err-ink)] bg-[var(--err-bg)] px-3 py-2.5 text-sm text-[var(--err-ink)]"
            >
              {serverError}
            </div>
          ) : null}

          <div className="mb-5">
            <Button
              type="button"
              variant="primary"
              className="w-full"
              onClick={handleAutoSync}
              disabled={syncingTab || isSubmitting}
            >
              <RefreshCw className="h-4 w-4" aria-hidden="true" />
              <span>
                {syncingTab ? "Membaca Tab Taiga..." : "Ambil Sesi dari Tab Taiga Aktif"}
              </span>
            </Button>
            <p className="mt-1.5 text-xs text-[var(--muted)]">
              Pastikan tab <code>projects.digitaltelkom.id</code> sudah terbuka dan login.
            </p>
          </div>

          <div className="border-t border-[var(--border-soft)] pt-4">
            <p className="mb-3 text-xs font-bold text-[var(--muted)]">
              ATAU MASUKKAN MANUAL
            </p>

            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label htmlFor="authToken" className="block text-sm font-semibold text-[var(--ink)]">
                  TAIGA_AUTH_TOKEN
                </label>
                <div className="flex gap-2">
                  <Input
                    id="authToken"
                    type={showToken ? "text" : "password"}
                    autoComplete="off"
                    placeholder="Tempel JWT auth_token dari Taiga..."
                    {...register("authToken")}
                  />
                  <Button
                    type="button"
                    onClick={() => setShowToken((v) => !v)}
                    aria-label={showToken ? "Sembunyikan token" : "Tampilkan token"}
                    className="shrink-0 px-3"
                  >
                    {showToken ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </Button>
                </div>
                {errors.authToken ? (
                  <p className="text-sm text-[var(--err-ink)]">{errors.authToken.message}</p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="userId" className="block text-sm font-semibold text-[var(--ink)]">
                  TAIGA_USER_ID
                </label>
                <Input
                  id="userId"
                  type="number"
                  inputMode="numeric"
                  placeholder="Contoh: 3715"
                  {...register("userId")}
                />
                {errors.userId ? (
                  <p className="text-sm text-[var(--err-ink)]">{errors.userId.message}</p>
                ) : null}
              </div>

              <Button type="submit" className="w-full" disabled={isSubmitting || syncingTab}>
                {isSubmitting ? "Memverifikasi ke Taiga..." : "Masuk Manual"}
              </Button>
            </form>
          </div>
        </motion.section>
      </main>
    </div>
  );
}
