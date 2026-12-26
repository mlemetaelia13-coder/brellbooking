import Link from "next/link";
import { BrandMark } from "../brand-mark";
import { ThemeToggle } from "../theme-toggle";

export function AuthFrame({
  eyebrow,
  title,
  subtitle,
  children,
}: {
  eyebrow: string;
  title: string;
  subtitle: string;
  children: React.ReactNode;
}) {
  return (
    <main className="min-h-screen bg-canvas px-4 py-6 text-text-primary sm:px-6 sm:py-10">
      <header className="mx-auto flex w-full max-w-6xl items-center justify-between">
        <Link href="/" aria-label="BrellBook home"><BrandMark /></Link>
        <ThemeToggle />
      </header>
      <section className="mx-auto flex min-h-[calc(100vh-112px)] w-full max-w-[440px] flex-col justify-center py-8">
        <div className="mb-5 text-center">
          <p className="text-[10px] font-extrabold uppercase tracking-[0.2em] text-brand-ocean">{eyebrow}</p>
          <h1 className="mt-3 text-[27px] font-extrabold tracking-[-0.045em]">{title}</h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-text-secondary">{subtitle}</p>
        </div>
        <div className="bb-glass rounded-[22px] p-5 shadow-[0_18px_52px_rgba(15,23,42,0.08)] sm:p-7">
          {children}
        </div>
      </section>
    </main>
  );
}
