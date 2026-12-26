"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { authPost } from "../../lib/auth-api";

export function VerifyEmailForm() {
  const router = useRouter();
  const refs = useRef<Array<HTMLInputElement | null>>([]);
  const [email, setEmail] = useState("");
  const [digits, setDigits] = useState(["", "", "", "", "", ""]);
  const [remaining, setRemaining] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const candidate = params.get("email") || sessionStorage.getItem("bb_pending_email") || "";
    setEmail(candidate);
    const sentAt = Number(sessionStorage.getItem("bb_otp_sent_at") || 0);
    if (sentAt) setRemaining(Math.max(0, 60 - Math.floor((Date.now() - sentAt) / 1000)));
  }, []);

  useEffect(() => {
    if (remaining <= 0) return;
    const timer = window.setTimeout(() => setRemaining((value) => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [remaining]);

  function fillCode(value: string) {
    const next = value.replace(/\D/g, "").slice(0, 6).split("");
    setDigits(Array.from({ length: 6 }, (_, index) => next[index] || ""));
    refs.current[Math.min(next.length, 5)]?.focus();
  }

  function changeDigit(index: number, value: string) {
    if (value.length > 1) {
      fillCode(value);
      return;
    }
    const digit = value.replace(/\D/g, "").slice(-1);
    setDigits((current) => current.map((item, i) => (i === index ? digit : item)));
    if (digit && index < 5) refs.current[index + 1]?.focus();
  }

  function keyDown(index: number, event: React.KeyboardEvent<HTMLInputElement>) {
    if (event.key === "Backspace" && !digits[index] && index > 0) refs.current[index - 1]?.focus();
  }

  async function verify(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setBusy(true);
    try {
      await authPost("auth/verify-email", { email, code: digits.join(""), platform: "web" });
      sessionStorage.removeItem("bb_pending_email");
      sessionStorage.removeItem("bb_otp_sent_at");
      router.replace("/workspace");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "The code could not be verified.");
    } finally {
      setBusy(false);
    }
  }

  async function resend() {
    setError("");
    try {
      await authPost("auth/resend-otp", { email });
      sessionStorage.setItem("bb_otp_sent_at", String(Date.now()));
      setRemaining(60);
      setDigits(["", "", "", "", "", ""]);
      refs.current[0]?.focus();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to resend the code.");
    }
  }

  const time = `${String(Math.floor(remaining / 60)).padStart(2, "0")}:${String(remaining % 60).padStart(2, "0")}`;

  return (
    <div>
      <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-[20px] border border-brand-ocean/20 bg-brand-ocean/10 text-brand-ocean">
        <svg width="34" height="34" viewBox="0 0 40 40" fill="none" aria-hidden="true">
          <path d="M6 12.5 20 22l14-9.5V29a3 3 0 0 1-3 3H9a3 3 0 0 1-3-3V12.5Z" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" />
          <path d="M6 12.5A3.5 3.5 0 0 1 9.5 9h21a3.5 3.5 0 0 1 3.5 3.5" stroke="currentColor" strokeWidth="2" />
          <circle cx="30" cy="29" r="7" fill="#0D9488" stroke="white" strokeWidth="1.5" />
          <path d="m27 29 2 2 4-4" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </div>
      <p className="text-center text-sm text-text-secondary">We sent a 6-digit verification code to</p>
      <p className="mt-1 break-all text-center text-sm font-bold">{email || "your email address"}</p>
      <form onSubmit={verify} className="mt-6">
        <div className="flex justify-center gap-2 sm:gap-2.5">
          {digits.map((digit, index) => (
            <input
              key={index}
              ref={(element) => { refs.current[index] = element; }}
              aria-label={`Verification digit ${index + 1}`}
              inputMode="numeric"
              autoComplete={index === 0 ? "one-time-code" : "off"}
              maxLength={1}
              value={digit}
              onChange={(event) => changeDigit(index, event.target.value)}
              onKeyDown={(event) => keyDown(index, event)}
              onPaste={(event) => { event.preventDefault(); fillCode(event.clipboardData.getData("text")); }}
              className={`h-13 min-w-0 flex-1 max-w-[52px] rounded-[9px] border bg-surface text-center text-xl font-bold outline-none transition focus:border-brand-ocean focus:ring-2 focus:ring-brand-ocean/15 ${digit ? "border-brand-ocean/50" : "border-border"}`}
            />
          ))}
        </div>
        <div className="mt-5 flex items-center justify-center gap-2 text-xs text-text-secondary">
          <span>↻</span>
          {remaining > 0 ? <span>Resend code in <strong className="text-brand-ocean">{time}</strong></span> : <button type="button" onClick={resend} className="font-semibold text-brand-ocean hover:underline">Resend code</button>}
        </div>
        {error ? <p role="alert" className="mt-4 rounded-lg border border-red-300/70 bg-red-50 px-3 py-2 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
        <button disabled={busy || digits.join("").length !== 6 || !email} className="mt-6 min-h-11 w-full rounded-[9px] bg-brand-ocean px-4 text-sm font-bold text-white disabled:opacity-50">
          {busy ? "Verifying…" : "Verify & Continue"}
        </button>
      </form>
      <p className="mt-5 text-center text-xs text-text-secondary">Need help? <Link href="/login" className="font-semibold text-brand-ocean">Contact support</Link></p>
    </div>
  );
}
