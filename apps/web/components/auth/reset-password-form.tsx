"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { authPost } from "../../lib/auth-api";

export function ResetPasswordForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setEmail(params.get("email") || sessionStorage.getItem("bb_reset_email") || "");
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await authPost("auth/reset-password", { email, code, newPassword });
      sessionStorage.removeItem("bb_reset_email");
      router.replace("/login?reset=success");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to reset password.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <label className="block space-y-1.5 text-xs font-bold">Email Address
        <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="h-11 w-full rounded-[9px] border border-border bg-surface px-3 text-sm font-normal outline-none focus:border-brand-ocean" />
      </label>
      <label className="block space-y-1.5 text-xs font-bold">6-Digit Reset Code
        <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))} className="h-11 w-full rounded-[9px] border border-border bg-surface px-3 text-sm tracking-[0.35em] outline-none focus:border-brand-ocean" />
      </label>
      <label className="block space-y-1.5 text-xs font-bold">New Password
        <input required type="password" minLength={10} maxLength={128} value={newPassword} onChange={(event) => setNewPassword(event.target.value)} className="h-11 w-full rounded-[9px] border border-border bg-surface px-3 text-sm outline-none focus:border-brand-ocean" />
      </label>
      {error ? <p role="alert" className="text-xs text-red-600">{error}</p> : null}
      <button disabled={busy || code.length !== 6} className="min-h-11 w-full rounded-[9px] bg-brand-ocean text-sm font-bold text-white disabled:opacity-50">{busy ? "Saving…" : "Reset Password"}</button>
      <p className="text-center text-xs text-text-secondary"><Link href="/login" className="font-semibold text-brand-ocean">Back to sign in</Link></p>
    </form>
  );
}
