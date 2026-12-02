"use client";

import React, { useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Lock,
  Mail,
  ArrowRight,
  Eye,
  EyeOff,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const rawCallback = searchParams?.get("callbackUrl") || "/dashboard";
  const callbackUrl =
    rawCallback.startsWith("/") &&
    !rawCallback.startsWith("//") &&
    !rawCallback.startsWith("/\\") &&
    !rawCallback.startsWith("/login")
      ? rawCallback
      : "/dashboard";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !password) {
      setErrorMessage("Silakan masukkan email dan kata sandi Anda.");
      return;
    }

    setIsLoading(true);

    try {
      const res = await signIn("credentials", {
        email: cleanEmail,
        password: password,
        redirect: false,
      });

      if (res?.error) {
        setErrorMessage("Email atau kata sandi tidak cocok, atau akun Anda dinonaktifkan.");
        toast.error("Gagal masuk. Periksa kembali email dan kata sandi Anda.");
        setIsLoading(false);
        return;
      }

      toast.success("Autentikasi berhasil! Mengalihkan ke dashboard...");
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setErrorMessage("Terjadi gangguan koneksi ke server autentikasi.");
      toast.error("Gagal terhubung ke server autentikasi.");
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen w-full flex items-center justify-center p-4 sm:p-6 bg-canvas text-ink-primary transition-colors duration-150">
      <div className="w-full max-w-[400px] flex flex-col items-center">
        {/* Header Identitas Brand */}
        <div className="flex flex-col items-center text-center mb-8">
          <div className="w-12 h-12 rounded-lg bg-brand text-ink-on-accent font-bold text-lg flex items-center justify-center shadow-sm select-none mb-4">
            WM
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-ink-primary">
            WM-Toolkit
          </h1>
          <p className="text-sm font-medium text-ink-muted mt-1">
            Project Management
          </p>
        </div>

        {/* Card Formulir Login */}
        <div className="w-full bg-surface border border-line rounded-lg p-8 shadow-elevated">
          {errorMessage && (
            <div role="alert" className="mb-5 p-3 rounded-md bg-status-danger-bg border border-status-danger-border text-status-danger-text text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-status-danger-text" strokeWidth={1.75} aria-hidden="true" />
              <span className="flex-1 leading-relaxed">{errorMessage}</span>
            </div>
          )}

          <form onSubmit={handleLogin} className="space-y-4">
            {/* Input Email */}
            <div className="relative flex items-center">
              <label htmlFor="email" className="sr-only">
                Email
              </label>
              <Mail className="w-4 h-4 absolute left-3.5 text-ink-muted pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
              <Input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Email"
                autoComplete="email"
                autoFocus
                required
                className="w-full h-11 pl-10 pr-3.5 rounded-lg border-line-strong bg-surface-elevated text-ink-primary placeholder:text-ink-muted text-[15px]"
              />
            </div>

            {/* Input Kata Sandi */}
            <div className="relative flex items-center">
              <label htmlFor="password" className="sr-only">
                Kata sandi
              </label>
              <Lock className="w-4 h-4 absolute left-3.5 text-ink-muted pointer-events-none" strokeWidth={1.75} aria-hidden="true" />
              <Input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Kata sandi"
                autoComplete="current-password"
                required
                className="w-full h-11 pl-10 pr-11 rounded-lg border-line-strong bg-surface-elevated text-ink-primary placeholder:text-ink-muted text-[15px]"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3.5 text-ink-muted hover:text-ink-primary transition-colors duration-150 p-1 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] cursor-pointer"
                aria-label={showPassword ? "Sembunyikan kata sandi" : "Tampilkan kata sandi"}
              >
                {showPassword ? (
                  <EyeOff className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                ) : (
                  <Eye className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                )}
              </button>
            </div>

            {/* Tombol Masuk */}
            <Button
              type="submit"
              disabled={isLoading}
              className="w-full h-11 !mt-6 rounded-lg font-semibold text-[15px] gap-2"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
                  <span>Memverifikasi...</span>
                </>
              ) : (
                <>
                  <span>Masuk</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} aria-hidden="true" />
                </>
              )}
            </Button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center text-xs text-ink-muted bg-canvas">
          Memuat sesi login...
        </div>
      }
    >
      <LoginForm />
    </Suspense>
  );
}
