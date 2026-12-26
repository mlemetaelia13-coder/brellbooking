"use client";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="BrellBook">
      <span
        aria-hidden="true"
        className="inline-flex h-9 w-9 items-center justify-center rounded-[11px] bg-brand-ocean text-lg font-extrabold leading-none text-white"
      >
        B
      </span>
      {!compact ? <span className="text-[17px] font-extrabold tracking-[-0.04em]">BrellBook</span> : null}
    </span>
  );
}
