import {
  CalendarDays,
  CarFront,
  Hotel,
  MapPinned,
  Search,
  Ticket,
} from "lucide-react";
import { Button } from "@brellbook/ui";
import { BrandMark } from "../components/brand-mark";
import { ThemeToggle } from "../components/theme-toggle";

const bookingTypes = [
  { title: "Appointments", description: "Services with a date, time and provider.", icon: CalendarDays },
  { title: "Stays", description: "Rooms, lodges and other bookable resources.", icon: Hotel },
  { title: "Travel & experiences", description: "Tours, activities and scheduled experiences.", icon: MapPinned },
  { title: "Events", description: "Sessions, events and ticket reservations.", icon: Ticket },
  { title: "Vehicle hire", description: "Cars and other time-based rentals.", icon: CarFront },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-canvas text-text-primary">
      <header className="mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 sm:px-8">
        <BrandMark />
        <div className="flex items-center gap-3">
          <a className="hidden text-sm font-semibold text-text-secondary transition-colors hover:text-text-primary sm:inline" href="#business">
            For businesses
          </a>
          <a href="/login" className="rounded-[10px] px-3 py-2 text-sm font-semibold text-text-secondary hover:text-text-primary">Sign in</a>
          <a href="/signup" className="rounded-[10px] bg-brand-ocean px-4 py-2 text-sm font-bold text-white hover:brightness-95">Create account</a>
          <ThemeToggle />
        </div>
      </header>

      <section className="mx-auto grid min-h-[610px] w-full max-w-7xl content-center gap-10 px-5 pb-16 pt-12 sm:px-8 lg:grid-cols-[1.1fr_0.9fr] lg:items-center">
        <div className="max-w-2xl">
          <p className="mb-5 text-xs font-extrabold uppercase tracking-[0.18em] text-brand-ocean">
            Universal booking platform
          </p>
          <h1 className="max-w-xl text-4xl font-extrabold leading-[1.08] tracking-[-0.055em] sm:text-6xl">
            Make every booking feel straightforward.
          </h1>
          <p className="mt-6 max-w-lg text-base leading-7 text-text-secondary sm:text-lg">
            Discover services, reserve stays and manage appointments with one booking experience.
            Built for customers, independent businesses and agencies.
          </p>

          <form action="/explore" className="mt-9 flex max-w-xl flex-col gap-2 rounded-2xl border border-border bg-surface p-2 shadow-[0_8px_24px_rgba(15,23,42,0.05)] sm:flex-row">
            <label className="flex min-h-12 flex-1 items-center gap-3 px-3">
              <Search size={19} strokeWidth={1.8} className="shrink-0 text-muted" />
              <input
                aria-label="Search businesses or services"
                name="q"
                placeholder="What would you like to book?"
                className="min-w-0 flex-1 bg-transparent text-sm text-text-primary outline-none placeholder:text-muted"
              />
            </label>
            <Button variant="primary">Explore</Button>
          </form>

          <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs font-medium text-text-secondary">
            <span>Book directly with businesses</span>
            <span className="hidden h-1 w-1 rounded-full bg-border sm:inline-block" />
            <span>Manage your reservations in one place</span>
          </div>
        </div>

        <div className="rounded-[24px] border border-border bg-surface p-5 sm:p-7">
          <div className="flex items-center justify-between border-b border-border pb-5">
            <div>
              <p className="text-sm font-bold">Explore booking types</p>
              <p className="mt-1 text-xs text-text-secondary">Choose the service you need.</p>
            </div>
            <span className="rounded-full bg-surface-secondary px-3 py-1.5 text-xs font-semibold text-text-secondary">BrellBook</span>
          </div>
          <div className="divide-y divide-border">
            {bookingTypes.map(({ title, description, icon: Icon }) => (
              <a
                key={title}
                href={"/explore?category=" + encodeURIComponent(title.toLowerCase())}
                className="flex items-center gap-4 py-4 transition-colors hover:text-brand-ocean"
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-border bg-surface-secondary text-text-primary">
                  <Icon size={20} strokeWidth={1.7} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-bold">{title}</span>
                  <span className="mt-1 block text-xs leading-5 text-text-secondary">{description}</span>
                </span>
                <span aria-hidden="true" className="text-xl text-muted">›</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section id="business" className="border-t border-border bg-surface">
        <div className="mx-auto flex max-w-7xl flex-col gap-5 px-5 py-12 sm:px-8 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-xl font-extrabold tracking-tight">Run your bookings with less admin.</h2>
            <p className="mt-2 max-w-xl text-sm leading-6 text-text-secondary">
              Publish a booking page, manage your team and keep your availability up to date.
            </p>
          </div>
          <a href="/signup/business" className="inline-flex min-h-11 items-center justify-center rounded-[10px] border border-border px-5 text-sm font-bold text-text-primary transition-colors hover:bg-surface-secondary">
            Set up your business
          </a>
        </div>
      </section>
    </main>
  );
}
