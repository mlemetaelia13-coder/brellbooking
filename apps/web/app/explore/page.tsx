import Link from "next/link";
import { ArrowLeft, Search } from "lucide-react";

type ExplorePageProps = {
  searchParams: Promise<{ q?: string; category?: string }>;
};

export default async function ExplorePage({ searchParams }: ExplorePageProps) {
  const params = await searchParams;
  const query = params.q?.trim();
  const category = params.category?.trim();

  return (
    <main className="min-h-screen bg-canvas px-5 py-10 text-text-primary sm:px-8">
      <div className="mx-auto max-w-3xl">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-text-secondary hover:text-text-primary">
          <ArrowLeft size={17} /> Back to BrellBook
        </Link>
        <p className="mt-12 text-xs font-extrabold uppercase tracking-[0.16em] text-brand-ocean">
          Explore BrellBook
        </p>
        <h1 className="mt-3 text-3xl font-extrabold tracking-tight">Find a booking that fits.</h1>
        {query || category ? (
          <p className="mt-3 text-sm text-text-secondary">
            Search request: {[query, category].filter(Boolean).join(" · ")}
          </p>
        ) : (
          <p className="mt-3 text-sm text-text-secondary">
            Search and discovery are being connected to verified public business listings.
          </p>
        )}
        <div className="mt-8 rounded-2xl border border-border bg-surface p-6">
          <div className="flex items-center gap-3 text-text-secondary">
            <Search size={20} />
            <span className="text-sm font-semibold">No live listings are connected yet.</span>
          </div>
          <p className="mt-3 text-sm leading-6 text-text-secondary">
            BrellBook will show only businesses that have published their profiles. This preview does not
            invent business names, availability, ratings or reviews.
          </p>
        </div>
      </div>
    </main>
  );
}
