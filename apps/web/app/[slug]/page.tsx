import { notFound } from "next/navigation";
import { ArrowLeft, MapPin, Star } from "lucide-react";
import Link from "next/link";
import { PublicBusinessBooking, PublicBusinessHeader } from "../../components/public-business-booking";

export const dynamic = "force-dynamic";

type BusinessData = {
  slug: string;
  name: string;
  profile: { displayName: string; description?: string | null; category?: string | null; isVerified: boolean; timezone: string; logoUrl?: string | null; coverImageUrl?: string | null };
  locations: { id: string; name: string; addressLine1?: string | null; city?: string | null; timezone: string }[];
  services: { id: string; name: string; category?: string | null; description?: string | null; durationMinutes: number; bufferAfterMinutes: number; price: string; usdPrice?: string | null; currency: string; locationId?: string | null }[];
  staff: { id: string; name: string; title?: string | null; bio?: string | null; avatarUrl?: string | null; locationId?: string | null }[];
  photos: { id: string; url: string; altText?: string | null }[];
  policy?: { cancellationTerms?: string | null; depositRequired: boolean; depositPercentage: number; requireApproval: boolean } | null;
  rating: { average: number | null; count: number };
  reviews: { id: string; customerName: string; rating: number; body?: string | null; createdAt: string }[];
};

export default async function PublicBusinessPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const base = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000").replace(/\/$/, "");
  let business: BusinessData;
  try {
    const response = await fetch(base + "/api/public/businesses/" + encodeURIComponent(slug), { cache: "no-store" });
    if (response.status === 404) notFound();
    if (!response.ok) throw new Error("Unable to load public business profile.");
    business = await response.json() as BusinessData;
  } catch {
    notFound();
  }

  return (
    <main className="min-h-screen bg-canvas px-4 py-5 text-text-primary sm:px-6">
      <div className="mx-auto max-w-6xl">
        <nav className="mb-5 flex items-center justify-between"><Link href="/" className="inline-flex items-center gap-2 text-xs font-bold text-text-secondary"><ArrowLeft size={15}/>BrellBook</Link><span className="rounded-full border border-border bg-surface px-3 py-2 text-[10px] font-bold text-text-secondary">BOOK DIRECT · SECURE CHECKOUT</span></nav>
        <PublicBusinessHeader business={business}/>
        <section className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
          <div className="space-y-5">
            <div className="rounded-3xl border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Our branches</h2><div className="mt-3 grid gap-3 sm:grid-cols-2">{business.locations.map((location)=><div key={location.id} className="flex gap-3 rounded-2xl bg-surface-secondary p-3"><MapPin size={17} className="mt-1 shrink-0 text-brand-ocean"/><div><strong className="text-xs">{location.name}</strong><p className="mt-1 text-xs text-text-secondary">{[location.addressLine1,location.city].filter(Boolean).join(", ") || "Tanzania"}</p></div></div>)}</div></div>
            {business.photos.length ? <div className="rounded-3xl border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Inside {business.name}</h2><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">{business.photos.map((photo)=><img key={photo.id} src={photo.url} alt={photo.altText || business.name + " gallery"} className="aspect-[4/3] w-full rounded-2xl object-cover"/>)}</div></div> : null}
            <div className="rounded-3xl border border-border bg-surface p-5"><h2 className="text-sm font-extrabold">Guest reviews</h2>{business.reviews.length ? <div className="mt-3 space-y-3">{business.reviews.map((review)=><article key={review.id} className="rounded-2xl bg-surface-secondary p-4"><div className="flex items-center justify-between"><strong className="text-xs">{review.customerName}</strong><span className="flex items-center gap-1 text-xs text-amber-500"><Star size={13} className="fill-current"/>{review.rating}/5</span></div>{review.body ? <p className="mt-2 text-xs leading-5 text-text-secondary">{review.body}</p> : null}</article>)}</div> : <p className="mt-2 text-xs text-text-secondary">No verified reviews have been published yet.</p>}</div>
          </div>
          <aside className="h-fit rounded-3xl border border-border bg-surface p-5"><p className="text-[10px] font-extrabold uppercase tracking-widest text-brand-ocean">BEFORE YOU VISIT</p><h2 className="mt-2 text-sm font-extrabold">Booking policies</h2><p className="mt-2 text-xs leading-5 text-text-secondary">{business.policy?.cancellationTerms || "Please arrive a few minutes before your appointment. Changes are subject to availability."}</p>{business.policy?.depositRequired ? <p className="mt-3 rounded-xl bg-brand-ocean/10 p-3 text-xs font-semibold text-brand-ocean">A {business.policy.depositPercentage}% deposit is required to confirm your appointment.</p> : <p className="mt-3 rounded-xl bg-surface-secondary p-3 text-xs text-text-secondary">No upfront deposit is currently required.</p>}</aside>
        </section>
        <div className="mt-8"><PublicBusinessBooking business={business}/></div>
        <footer className="py-8 text-center text-[10px] text-text-secondary">Powered by BrellBook · Connect. Book. Discover.</footer>
      </div>
    </main>
  );
}