"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, EyeOff, UserRound, Mail, Phone, LockKeyhole } from "lucide-react";
import { authPost } from "../../lib/auth-api";
import { GoogleButton } from "./google-button";

type AccountType = "CUSTOMER" | "BUSINESS_OPERATOR";

export function SignupForm() {
  const router = useRouter();
  const [accountType, setAccountType] = useState<AccountType>("CUSTOMER");

  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("type");
    if (requested === "BUSINESS_OPERATOR") setAccountType("BUSINESS_OPERATOR");
  }, []);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("+255");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const strength = password.length >= 14 && /[A-Z]/.test(password) && /[0-9]/.test(password) && /[^A-Za-z0-9]/.test(password)
    ? "Strong"
    : password.length >= 10 && /[0-9]/.test(password)
      ? "Good"
      : password.length > 0
        ? "Weak"
        : "—";

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await authPost("auth/register", {
        fullName,
        email,
        phone: phone.trim() === "+255" ? undefined : phone.trim(),
        password,
        accountType,
      });
      sessionStorage.setItem("bb_pending_email", email);
      sessionStorage.setItem("bb_otp_sent_at", String(Date.now()));
      router.push(`/verify-email?email=${encodeURIComponent(email)}`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to create your account.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div className="mb-5 grid grid-cols-2 rounded-full border border-border bg-surface-secondary p-1">
        {([{ key: "CUSTOMER", label: "Customer" }, { key: "BUSINESS_OPERATOR", label: "Business / Agency" }] as const).map((item) => (
          <button key={item.key} type="button" onClick={() => setAccountType(item.key)} className={`min-h-9 rounded-full px-2 text-xs font-semibold transition ${accountType === item.key ? "bg-brand-ocean text-white shadow-sm" : "text-text-secondary hover:text-text-primary"}`}>
            {item.label}
          </button>
        ))}
      </div>
      <GoogleButton label="Sign up with Google" accountType={accountType} />
      <div className="my-5 flex items-center gap-3 text-[11px] text-text-secondary">
        <span className="h-px flex-1 bg-border" /><span>or register with email</span><span className="h-px flex-1 bg-border" />
      </div>

      <form onSubmit={submit} className="space-y-3.5">
        <label className="block space-y-1.5">
          <span className="text-xs font-bold">Full Name</span>
          <span className="flex h-10 items-center gap-2 rounded-[9px] border border-border bg-surface px-3">
            <UserRound size={15} className="text-muted" />
            <input required minLength={2} maxLength={120} value={fullName} onChange={(event) => setFullName(event.target.value)} placeholder="Your full name" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
          </span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-bold">Work or Personal Email</span>
          <span className="flex h-10 items-center gap-2 rounded-[9px] border border-border bg-surface px-3">
            <Mail size={15} className="text-muted" />
            <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
          </span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-bold">Phone Number <span className="font-normal text-text-secondary">(optional)</span></span>
          <span className="flex h-10 items-center gap-2 rounded-[9px] border border-border bg-surface px-3">
            <Phone size={15} className="text-muted" />
            <input type="tel" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="+255 754 000 000" className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
          </span>
        </label>
        <label className="block space-y-1.5">
          <span className="text-xs font-bold">Create Password</span>
          <span className="flex h-10 items-center gap-2 rounded-[9px] border border-border bg-surface px-3">
            <LockKeyhole size={15} className="text-muted" />
            <input required minLength={10} maxLength={128} type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 bg-transparent text-sm outline-none" />
            <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((value) => !value)} className="text-muted">{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
          </span>
          <span className="flex items-center gap-2 text-[10px] text-text-secondary">
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-border"><span className={`block h-full rounded-full ${strength === "Strong" ? "w-full bg-brand-ocean" : strength === "Good" ? "w-2/3 bg-amber-500" : "w-1/3 bg-red-400"}`} /></span>
            Strength: <strong className="text-text-primary">{strength}</strong>
          </span>
        </label>
        {error ? <p role="alert" className="rounded-lg border border-red-300/70 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
        <button disabled={busy} className="min-h-11 w-full rounded-[9px] bg-brand-ocean px-4 text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-60">
          {busy ? "Creating account…" : "Create Account"}
        </button>
      </form>
      <p className="mt-5 text-center text-xs text-text-secondary">
        Already have an account? <Link href="/login" className="font-semibold text-brand-ocean hover:underline">Sign in</Link>
      </p>
    </div>
  );
}
