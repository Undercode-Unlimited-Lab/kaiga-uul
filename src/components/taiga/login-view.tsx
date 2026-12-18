"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Eye, EyeOff, KeyRound } from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTheme } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/lib/schemas";
import { apiFetch } from "./types";

interface LoginViewProps {
  onSuccess: (userId: number) => void;
  sessionNotice?: string | null;
}

export function LoginView({ onSuccess, sessionNotice }: LoginViewProps) {
  const { theme, toggleTheme } = useTheme();
  const [showToken, setShowToken] = useState(false);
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

  const onSubmit = async (values: unknown) => {
    const parsed = values as LoginInput;
    setServerError(null);
    try {
      const res = await apiFetch<{ authenticated: boolean; userId: number }>("/api/auth/session", {
        method: "POST",
        body: JSON.stringify(parsed),
      });
      onSuccess(res.userId);
    } catch (err) {
      setServerError(err instanceof Error ? err.message : "Gagal memverifikasi token.");
    }
  };

  return (
    <div className="min-h-dvh flex flex-col">
      <header className="mx-auto w-full max-w-4xl px-4 pt-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-[var(--muted)]">
            Draft without direction (ENERGY 1 / RHYTHM 1 / MOTION 2)
          </p>
        </div>
        <Button onClick={toggleTheme} aria-pressed={theme === "dark"}>
          {theme === "dark" ? "Mode Terang" : "Mode Gelap"}
        </Button>
      </header>

      <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-8">
        <motion.section
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="rounded-md border border-[var(--border-soft)] bg-[var(--surface)] p-6"
        >
          <div className="mb-5 flex items-start gap-3">
            <div className="mt-0.5 rounded-sm border border-[var(--border-soft)] bg-[var(--surface-alt)] p-2">
              <KeyRound className="h-5 w-5 text-[var(--accent-text)]" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-[var(--ink)]">Masuk ke Taiga Quick Task</h1>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Sesi disimpan per perangkat agar setiap pengguna memakai akun masing-masing.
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
                  {showToken ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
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

            <Button type="submit" variant="primary" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "Memverifikasi ke Taiga..." : "Masuk & Muat Epic Saya"}
            </Button>
          </form>

          <p className="mt-4 text-xs text-[var(--muted)]">
            Token dan User ID dapat disalin dari response login <code>/api/v1/auth</code> atau
            <code> localStorage</code> pada sesi aktif <code>projects.digitaltelkom.id</code>.
          </p>
        </motion.section>
      </main>
    </div>
  );
}
