"use client";

import { API_BASE } from "../../lib/auth-api";
import { GoogleMark } from "./google-mark";

export function GoogleButton({
  label = "Continue with Google",
  accountType = "CUSTOMER",
}: {
  label?: string;
  accountType?: "CUSTOMER" | "BUSINESS_OPERATOR";
}) {
  function startGoogle() {
    const url = new URL(`${API_BASE}/api/auth/google`);
    url.searchParams.set("accountType", accountType);
    window.location.assign(url.toString());
  }

  return (
    <button
      type="button"
      onClick={startGoogle}
      className="flex min-h-11 w-full items-center justify-center gap-3 rounded-[10px] border border-border bg-surface px-4 text-sm font-semibold text-text-primary transition hover:bg-surface-secondary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-ocean"
    >
      <GoogleMark />
      {label}
    </button>
  );
}
