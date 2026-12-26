import Link from "next/link";
import { ArrowLeft, Building2 } from "lucide-react";

export default function BusinessSignupPage() {
  return (
    <main className="min-h-screen bg-canvas px-5 py-10 text-text-primary sm:px-8">
      <div className="mx-auto max-w-2xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-text-secondary hover:text-text-primary">
          <ArrowLeft size={17} /> Back to BrellBook
        </Link>
        <div className="mt-16 rounded-2xl border border-border bg-surface p-7 sm:p-9">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-surface-secondary text-brand-ocean">
            <Building2 size={23} />
          </div>
          <h1 className="mt-6 text-2xl font-extrabold tracking-tight">Business onboarding is coming next.</h1>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            The Phase 01 preview establishes the design system and application infrastructure. Business
            registration, organization setup and service publishing are scheduled for the next implementation
            phases.
          </p>
          <p className="mt-5 text-xs font-semibold text-text-secondary">
            This is a product scaffold, not an active registration form.
          </p>
        </div>
      </div>
    </main>
  );
}
