"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Eye, EyeOff, LockKeyhole, Mail } from "lucide-react";
import { authPost } from "../../lib/auth-api";
import { GoogleButton } from "./google-button";

export function LoginForm() {
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "forgot">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (mode === "forgot") {
        await authPost("auth/forgot-password", { email });
        sessionStorage.setItem("bb_reset_email", email);
        router.push(`/reset-password?email=${encodeURIComponent(email)}`);
        return;
      }
      const result = await authPost<{ user: { emailVerifiedAt: string | null } }>("auth/login", {
        email,
        password,
        platform: "web",
      });
      if (!result.user.emailVerifiedAt) {
        sessionStorage.setItem("bb_pending_email", email);
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
        return;
      }
      router.replace("/workspace");
    } catch (cause) {
      const text = cause instanceof Error ? cause.message : "Unable to sign in.";
      if (text.includes("EMAIL_NOT_VERIFIED") || text.toLowerCase().includes("verify your email")) {
        sessionStorage.setItem("bb_pending_email", email);
        router.push(`/verify-email?email=${encodeURIComponent(email)}`);
      } else {
        setError(text);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      {mode === "login" ? (
        <>
          <GoogleButton />
          <div className="my-5 flex items-center gap-3 text-[11px] text-text-secondary">
            <span className="h-px flex-1 bg-border" /><span>or continue with email</span><span className="h-px flex-1 bg-border" />
          </div>
        </>
      ) : (
        <p className="mb-5 text-sm leading-6 text-text-secondary">Enter your account email. We will send a one-time reset code when an account matches.</p>
      )}

      <form onSubmit={submit} className="space-y-4">
        <label className="block space-y-1.5">
          <span className="text-xs font-bold">Email Address</span>
          <span className="flex h-11 items-center gap-2 rounded-[9px] border border-border bg-surface px-3">
            <Mail size={16} className="text-muted" />
            <input required type="email" autoComplete="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
          </span>
        </label>

        {mode === "login" ? (
          <label className="block space-y-1.5">
            <span className="text-xs font-bold">Password</span>
            <span className="flex h-11 items-center gap-2 rounded-[9px] border border-border bg-surface px-3">
              <LockKeyhole size={16} className="text-muted" />
              <input required type={showPassword ? "text" : "password"} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
              <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)} className="text-muted hover:text-text-primary">{showPassword ? <EyeOff size={17} /> : <Eye size={17} />}</button>
            </span>
          </label>
        ) : null}

        {mode === "login" ? (
          <div className="-mt-1 flex justify-end">
            <button type="button" onClick={() => { setMode("forgot"); setError(""); }} className="text-xs font-semibold text-brand-ocean hover:underline">Forgot password?</button>
          </div>
        ) : null}

        {error ? <p role="alert" className="rounded-lg border border-red-300/70 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
        {message ? <p role="status" className="text-xs text-brand-ocean">{message}</p> : null}

        <button disabled={busy} className="min-h-11 w-full rounded-[9px] bg-brand-ocean px-4 text-sm font-bold text-white transition hover:brightness-95 disabled:cursor-wait disabled:opacity-60">
          {busy ? "Please wait…" : mode === "login" ? "Sign In" : "Send reset code"}
        </button>
      </form>

      <div className="mt-5 text-center text-xs text-text-secondary">
        {mode === "forgot" ? (
          <button type="button" onClick={() => setMode("login")} className="font-semibold text-brand-ocean">Back to sign in</button>
        ) : (
          <>Don&apos;t have an account? <Link href="/signup" className="font-semibold text-brand-ocean hover:underline">Create account</Link></>
        )}
      </div>
    </div>
  );
}
