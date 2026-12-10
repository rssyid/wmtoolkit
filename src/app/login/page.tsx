"use client";

import React, { Suspense, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertCircle, ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { toast } from "sonner";
import { signIn } from "next-auth/react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ThemeToggle } from "@/components/shared/theme-toggle";

function sanitizeCallbackUrl(rawCallback: string | null): string {
  if (
    rawCallback &&
    rawCallback.startsWith("/") &&
    !rawCallback.startsWith("//") &&
    !rawCallback.startsWith("/\\") &&
    !rawCallback.startsWith("/login")
  ) {
    return rawCallback;
  }
  return "/dashboard";
}

function CallbackUrlReader({ onResolve }: { onResolve: (url: string) => void }) {
  const searchParams = useSearchParams();
  const rawCallback = searchParams?.get("callbackUrl") ?? null;

  useEffect(() => {
    onResolve(sanitizeCallbackUrl(rawCallback));
  }, [onResolve, rawCallback]);

  return null;
}

export default function LoginPage() {
  const router = useRouter();
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  const [callbackUrl, setCallbackUrl] = useState("/dashboard");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setEmailError(null);
    setPasswordError(null);

    const cleanEmail = email.trim().toLowerCase();
    let hasFieldError = false;
    let firstInvalidTarget: HTMLInputElement | null = null;

    if (!cleanEmail) {
      setEmailError("Email wajib diisi.");
      hasFieldError = true;
      firstInvalidTarget = emailRef.current;
    } else if (!cleanEmail.includes("@")) {
      setEmailError("Format email belum valid (contoh: nama@perusahaan.co.id).");
      hasFieldError = true;
      firstInvalidTarget = emailRef.current;
    }

    if (!password) {
      setPasswordError("Kata sandi wajib diisi.");
      hasFieldError = true;
      if (!firstInvalidTarget) {
        firstInvalidTarget = passwordRef.current;
      }
    }

    if (hasFieldError) {
      firstInvalidTarget?.focus();
      return;
    }

    setIsLoading(true);

    try {
      const res = await signIn("credentials", {
        email: cleanEmail,
        password,
        redirect: false,
      });

      if (res?.error) {
        setErrorMessage(
          "Email atau kata sandi belum cocok, atau akun Anda sedang nonaktif."
        );
        toast.error("Gagal masuk. Periksa kembali email dan kata sandi Anda.");
        setIsLoading(false);
        return;
      }

      toast.success("Berhasil masuk. Mengalihkan ke dasbor...");
      router.push(callbackUrl);
      router.refresh();
    } catch {
      setErrorMessage(
        "Koneksi ke server verifikasi akun terganggu. Periksa jaringan Anda lalu coba lagi."
      );
      toast.error("Gagal terhubung ke server verifikasi akun.");
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-full w-full flex-col items-center justify-start bg-canvas px-3.5 py-4 text-ink-primary transition-colors duration-150 sm:justify-center sm:px-6 sm:py-8">
      <Suspense fallback={null}>
        <CallbackUrlReader onResolve={setCallbackUrl} />
      </Suspense>

      <div className="w-full max-w-[460px] md:max-w-[840px]">
        {/* Bar Identitas & Pengalih Tema */}
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 select-none items-center justify-center rounded-md bg-brand text-[13px] font-bold tracking-tight text-ink-on-accent">
              WM
            </div>
            <span className="text-[15px] font-bold tracking-tight text-ink-primary">
              WM-Toolkit
            </span>
          </div>

          <ThemeToggle variant="labeled" className="h-11 sm:h-8" />
        </div>

        {/* Kartu Editorial Dua Sisi */}
        <div className="grid w-full grid-cols-1 overflow-hidden rounded-lg border border-line bg-surface shadow-elevated md:grid-cols-[52fr_48fr]">
          {/* Panel Ilustrasi (Atas di Mobile/Tablet, Kanan di Desktop) */}
          <div className="order-1 h-[168px] border-b border-line-subtle bg-brand-subtle sm:h-[200px] md:order-2 md:h-auto md:min-h-[460px] md:border-b-0 md:border-l">
            <Image
              src="/images/login-peatland-illustration.webp"
              alt="Ilustrasi perkebunan kelapa sawit di lahan gambut dekat sungai dengan excavator, pekerjaan pintu air, dan tanggul"
              width={864}
              height={1152}
              priority
              quality={80}
              sizes="(min-width: 768px) 404px, 100vw"
              className="h-full w-full object-cover object-[center_82%] transition-[filter] duration-150 dark:brightness-[0.88] dark:contrast-[1.04] md:object-center"
            />
          </div>

          {/* Panel Formulir (Bawah di Mobile/Tablet, Kiri di Desktop) */}
          <div className="order-2 flex flex-col justify-center bg-surface p-5 sm:p-7 md:order-1 md:p-10">
            <h1 className="text-[20px] font-bold leading-tight tracking-tight text-ink-primary sm:text-[23px]">
              Selamat datang kembali
            </h1>
            <p className="mb-6 mt-2 text-sm text-ink-secondary">
              Masuk dengan email dan kata sandi Anda.
            </p>

            {errorMessage && (
              <div
                role="alert"
                className="mb-4 flex items-start gap-2.5 rounded-md border border-status-danger-border bg-status-danger-bg px-3 py-2.5 text-[13px] leading-snug text-status-danger-text"
              >
                <AlertCircle
                  className="mt-0.5 h-4 w-4 shrink-0 text-status-danger-text"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">{errorMessage}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="space-y-4" noValidate>
              <div className="space-y-1.5">
                <label
                  htmlFor="email"
                  className="block text-[13px] font-semibold text-ink-primary"
                >
                  Email
                </label>
                <div className="relative flex items-center">
                  <Mail
                    className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <Input
                    ref={emailRef}
                    id="email"
                    name="email"
                    type="email"
                    error={Boolean(emailError)}
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (emailError) setEmailError(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="nama@perusahaan.co.id"
                    autoComplete="email"
                    autoFocus
                    aria-describedby={emailError ? "email-error" : undefined}
                    className="h-11 bg-surface-elevated pl-10 pr-3.5 text-base sm:h-[42px] sm:text-sm"
                  />
                </div>
                {emailError && (
                  <p
                    id="email-error"
                    className="text-xs font-medium text-status-danger-text"
                  >
                    {emailError}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="password"
                  className="block text-[13px] font-semibold text-ink-primary"
                >
                  Kata sandi
                </label>
                <div className="relative flex items-center">
                  <Lock
                    className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <Input
                    ref={passwordRef}
                    id="password"
                    name="password"
                    type={showPassword ? "text" : "password"}
                    error={Boolean(passwordError)}
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(null);
                      if (errorMessage) setErrorMessage(null);
                    }}
                    placeholder="Masukkan kata sandi"
                    autoComplete="current-password"
                    aria-describedby={passwordError ? "password-error" : undefined}
                    className="h-11 bg-surface-elevated pl-10 pr-12 text-base sm:h-[42px] sm:text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={
                      showPassword
                        ? "Sembunyikan kata sandi"
                        : "Tampilkan kata sandi"
                    }
                    className="absolute right-1 inline-flex h-11 w-11 items-center justify-center rounded-sm text-ink-muted transition-colors duration-150 hover:bg-surface-hover hover:text-ink-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:right-1.5 sm:h-8 sm:w-8"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
                    )}
                  </button>
                </div>
                {passwordError && (
                  <p
                    id="password-error"
                    className="text-xs font-medium text-status-danger-text"
                  >
                    {passwordError}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                isLoading={isLoading}
                className="!mt-5 h-11 w-full text-sm font-semibold sm:h-[42px]"
              >
                {isLoading ? (
                  <span>Memverifikasi akun...</span>
                ) : (
                  <>
                    <span>Masuk</span>
                    <ArrowRight
                      className="h-4 w-4"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                  </>
                )}
              </Button>
            </form>

            <p className="mt-5 text-xs leading-relaxed text-ink-muted">
              Butuh bantuan akses? Hubungi{" "}
              <strong className="font-semibold text-ink-secondary">Admin</strong>.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
