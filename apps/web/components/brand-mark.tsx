import Image from "next/image";

export function BrandMark({ compact = false }: { compact?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5" aria-label="BrellBook">
      <Image
        src="/brand/brellbook-app-icon.svg"
        alt=""
        aria-hidden="true"
        width={36}
        height={36}
        priority
        className="h-9 w-9 rounded-[10px]"
      />
      {!compact ? <span className="text-[17px] font-extrabold tracking-[-0.04em]">BrellBook</span> : null}
    </span>
  );
}
