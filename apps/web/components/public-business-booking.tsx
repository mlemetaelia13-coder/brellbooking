"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, CalendarDays, Check, Clock3, ShieldCheck, Star, Users } from "lucide-react";

type Location = { id: string; name: string; slug: string; addressLine1?: string | null; city?: string | null; currency: string; timezone: string };
type Service = { id: string; name: string; category?: string | null; description?: string | null; resourceType?: string | null; durationMinutes: number; bufferAfterMinutes: number; price: string; usdPrice?: string | null; currency: string; locationId?: string | null };
type Staff = { id: string; name: string; title?: string | null; bio?: string | null; avatarUrl?: string | null; locationId?: string | null };
type Review = { id: string; customerName: string; rating: number; body?: string | null; createdAt: string };
export type Business = {
  slug: string; name: string;
  profile: { description?: string | null; category?: string | null; logoUrl?: string | null; coverImageUrl?: string | null; isVerified: boolean; timezone: string; defaultCurrency: string };
  locations: Location[]; services: Service[]; staff: Staff[];
  photos: { id: string; url: string; altText?: string | null }[];
  policy?: { cancellationTerms?: string | null; depositRequired: boolean; depositPercentage: number; requireApproval: boolean } | null;
  rating: { average: number | null; count: number }; reviews: Review[];
};
type Slot = { startAt: string; endAt: string };
const bookingSteps: Array<{ label: string; index: number }> = [
  { label: "Service & branch", index: 1 },
  { label: "Specialist", index: 2 },
  { label: "Time", index: 3 },
  { label: "Your details", index: 4 },
];
type Hold = { bookingId: string; bookingReference: string; holdExpiresAt: string; status: string };
class BookingRequestError extends Error {
  constructor(message: string, readonly status: number, readonly code?: string, readonly alternatives: Slot[] = []) { super(message); }
}

function money(value: string | number, currency: string) {
  return new Intl.NumberFormat("en-TZ", { style: "currency", currency, maximumFractionDigits: 0 }).format(Number(value));
}
function localDate() {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Dar_es_Salaam", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const get = (name: string) => parts.find((part) => part.type === name)?.value || "";
  return get("year") + "-" + get("month") + "-" + get("day");
}
function prettyDate(date: string) {
  return new Intl.DateTimeFormat("en-TZ", { weekday: "short", day: "numeric", month: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(date + "T12:00:00+03:00"));
}
function timeLabel(date: string) {
  return new Intl.DateTimeFormat("en-TZ", { hour: "numeric", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(date));
}
async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, { ...init, cache: "no-store", headers: { "Content-Type": "application/json", ...(init?.headers || {}) } });
  const payload = await response.json().catch(() => ({})) as T & {
    code?: string;
    alternatives?: Slot[];
    message?: string | string[] | { code?: string; message?: string; alternatives?: Slot[] };
  };
  if (!response.ok) {
    const detail = payload.message && typeof payload.message === "object" && !Array.isArray(payload.message) ? payload.message : null;
    const message = detail?.message || (Array.isArray(payload.message) ? payload.message.join(", ") : typeof payload.message === "string" ? payload.message : "Request failed. Please try again.");
    throw new BookingRequestError(message, response.status, detail?.code || payload.code, detail?.alternatives || payload.alternatives || []);
  }
  return payload;
}

export function PublicBusinessBooking({ business }: { business: Business }) {
  const [serviceId, setServiceId] = useState(business.services[0]?.id || "");
  useEffect(() => {
    const requested = new URLSearchParams(window.location.search).get("serviceItemId");
    if (requested && business.services.some((item) => item.id === requested)) setServiceId(requested);
  }, [business.services]);
  const [locationId, setLocationId] = useState(business.locations[0]?.id || "");
  const [staffId, setStaffId] = useState("any");
  const [requestedSeats, setRequestedSeats] = useState(1);
  const [date, setDate] = useState(localDate());
  const [slots, setSlots] = useState<Slot[]>([]);
  const [slotLoading, setSlotLoading] = useState(false);
  const [selectedSlot, setSelectedSlot] = useState("");
  const [hold, setHold] = useState<Hold | null>(null);
  const [secondsLeft, setSecondsLeft] = useState(0);
  const [step, setStep] = useState(1);
  const [customer, setCustomer] = useState({ customerName: "", customerEmail: "", customerPhone: "", notes: "" });
  const [result, setResult] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflictRecovery, setConflictRecovery] = useState(false);
  const holdIdempotencyKey = useRef<string | null>(null);
  const checkoutIdempotencyKey = useRef<string | null>(null);

  const service = useMemo(() => business.services.find((item) => item.id === serviceId), [business.services, serviceId]);
  const location = useMemo(() => business.locations.find((item) => item.id === locationId), [business.locations, locationId]);
  const staff = useMemo(() => business.staff.filter((person) => !person.locationId || person.locationId === locationId), [business.staff, locationId]);

  useEffect(() => {
    if (step !== 3 || !serviceId || !locationId) return;
    let cancelled = false;
    setSlotLoading(true);
    setError("");
    const params = new URLSearchParams({ locationId, serviceItemId: serviceId, date, requestedSeats: String(requestedSeats) });
    if (staffId !== "any") params.set("staffProfileId", staffId);
    request<{ slots: Slot[] }>("/api/public/businesses/" + encodeURIComponent(business.slug) + "/availability?" + params.toString())
      .then((data) => { if (!cancelled) { setSlots(data.slots); setSelectedSlot(""); setConflictRecovery(false); } })
      .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : "Unable to load available times."); })
      .finally(() => { if (!cancelled) setSlotLoading(false); });
    return () => { cancelled = true; };
  }, [business.slug, date, locationId, requestedSeats, serviceId, staffId, step]);

  useEffect(() => {
    if (!hold) return;
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((new Date(hold.holdExpiresAt).getTime() - Date.now()) / 1000));
      setSecondsLeft(remaining);
      if (remaining === 0) {
        setHold(null);
        setStep(3);
        setError("Your 10-minute slot hold expired. Please select another time.");
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [hold]);

  const selectedPerson = staff.find((person) => person.id === staffId);
  const depositIsDue = Boolean(business.policy?.depositRequired && business.policy.depositPercentage > 0);
  const chosenSlot = slots.find((slot) => slot.startAt === selectedSlot);

  async function reserveSlot() {
    if (!selectedSlot || !service) return;
    setBusy(true); setError("");
    try {
      holdIdempotencyKey.current ||= crypto.randomUUID();
      const next = await request<Hold>("/api/public/businesses/" + encodeURIComponent(business.slug) + "/bookings/hold", {
        method: "POST",
        headers: { "Idempotency-Key": holdIdempotencyKey.current },
        body: JSON.stringify({ locationId, serviceItemId: service.id, ...(staffId !== "any" ? { staffProfileId: staffId } : {}), requestedSeats, startAt: selectedSlot }),
      });
      holdIdempotencyKey.current = null;
      setConflictRecovery(false);
      setHold(next);
      setStep(4);
    } catch (cause) {
      if (cause instanceof BookingRequestError && cause.code === "SLOT_ALREADY_TAKEN") {
        holdIdempotencyKey.current = null;
        setSelectedSlot("");
        setSlots(cause.alternatives);
        setConflictRecovery(true);
        setError(cause.alternatives.length ? "" : cause.message);
      } else if (cause instanceof TypeError) {
        setError("Network connection interrupted. Check your connection and retry; this request keeps the same idempotency key.");
      } else {
        setError(cause instanceof Error ? cause.message : "Unable to hold this time.");
      }
    } finally { setBusy(false); }
  }

  async function cancelHold() {
    if (!hold) return;
    setBusy(true);
    setError("");
    try {
      await request("/api/public/businesses/" + encodeURIComponent(business.slug) + "/bookings/" + hold.bookingId + "/hold", { method: "DELETE" });
      setHold(null);
      setSelectedSlot("");
      setStep(3);
      holdIdempotencyKey.current = null;
      checkoutIdempotencyKey.current = null;
      setError("");
      setNotice("Your booking hold has been released. You can choose another time whenever you are ready.");
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "Network connection interrupted. Your hold remains reserved until its expiry; retry when you are online."
        : cause instanceof Error ? cause.message : "Unable to cancel this hold.");
    } finally { setBusy(false); }
  }

  async function completeBooking(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!hold) return;
    setBusy(true); setError("");
    try {
      checkoutIdempotencyKey.current ||= crypto.randomUUID();
      const saved = await request<{ bookingId: string; bookingReference: string; status: string; paymentRequired: boolean; amount: string; currency: string }>(
        "/api/public/businesses/" + encodeURIComponent(business.slug) + "/bookings/" + hold.bookingId + "/checkout",
        { method: "POST", headers: { "Idempotency-Key": checkoutIdempotencyKey.current }, body: JSON.stringify(customer) },
      );
      if (saved.paymentRequired) {
        const payment = await request<{ redirectUrl: string }>("/api/payments/pesapal/initiate", {
          method: "POST", body: JSON.stringify({ bookingId: saved.bookingId }),
        });
        window.location.assign(payment.redirectUrl);
        return;
      }
      setResult(saved.bookingReference + " · " + saved.status.replaceAll("_", " "));
      setHold(null);
      checkoutIdempotencyKey.current = null;
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to complete your booking.");
    } finally { setBusy(false); }
  }

  if (!business.services.length || !business.locations.length) {
    return <div className="rounded-3xl border border-border bg-surface p-7 text-sm text-text-secondary">This business is preparing its booking catalogue. Please check back soon.</div>;
  }

  return (
    <section id="book" className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          {bookingSteps.map(({ label, index }) => (
            <div key={String(index)} className={"rounded-full px-3 py-2 text-[11px] font-bold " + (step === index ? "bg-brand-ocean text-white" : step > index ? "bg-brand-ocean/10 text-brand-ocean" : "bg-surface-secondary text-text-secondary")}>{String(index).padStart(2,"0")} · {label}</div>
          ))}
        </div>
        {result ? (
          <div className="rounded-3xl border border-brand-ocean/25 bg-surface p-7">
            <div className="grid h-12 w-12 place-items-center rounded-2xl bg-brand-ocean/10 text-brand-ocean"><Check size={24}/></div>
            <h2 className="mt-4 text-2xl font-extrabold">Booking received</h2>
            <p className="mt-2 text-sm text-text-secondary">Your reference is <strong className="text-text-primary">{result}</strong>. Keep it for your visit.</p>
            <button onClick={() => { setResult(""); setStep(1); setDate(localDate()); }} className="mt-6 rounded-xl bg-brand-ocean px-5 py-3 text-sm font-bold text-white">Make another booking</button>
          </div>
        ) : (
          <div className="rounded-3xl border border-border bg-surface p-5 sm:p-7">
            {step === 1 ? <>
              <h2 className="text-xl font-extrabold">Choose your treatment</h2>
              <p className="mt-1 text-sm text-text-secondary">Select a service and the Brell Spa branch you want to visit.</p>
              <div className="mt-5 grid gap-3">
                {business.services.map((item) => (
                  <button key={item.id} onClick={() => { setServiceId(item.id); setRequestedSeats(1); }} className={"flex items-start justify-between gap-4 rounded-2xl border p-4 text-left " + (serviceId === item.id ? "border-brand-ocean bg-brand-ocean/5" : "border-border hover:bg-surface-secondary")}>
                    <span className="min-w-0"><span className="block text-sm font-extrabold">{item.name}</span><span className="mt-1 block text-xs text-text-secondary">{item.category || "Treatment"} · {item.durationMinutes} min · {item.bufferAfterMinutes || 0} min turnaround</span>{item.description ? <span className="mt-2 block text-xs leading-5 text-text-secondary">{item.description}</span> : null}</span>
                    <span className="shrink-0 text-right"><strong className="block text-sm">{money(item.price,item.currency)}</strong>{item.usdPrice ? <span className="mt-1 block text-[11px] text-text-secondary">{money(item.usdPrice,"USD")}</span> : null}<span className="mt-2 block text-[10px] font-bold text-brand-ocean">{serviceId===item.id ? "Selected" : "Choose"}</span></span>
                  </button>
                ))}
              </div>
              <label className="mt-5 block text-xs font-bold">Branch location<select value={locationId} onChange={(event) => setLocationId(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-border bg-canvas px-3 text-sm font-medium">{business.locations.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.city || "Tanzania"}</option>)}</select></label>
              {service?.resourceType ? <label className="mt-5 block text-xs font-bold">Number of seats
                <input type="number" min={1} max={100} value={requestedSeats} onChange={(event) => setRequestedSeats(Math.max(1, Math.min(100, Number(event.target.value) || 1)))} className="mt-2 h-12 w-full rounded-xl border border-border bg-canvas px-3 text-sm font-semibold"/>
                <span className="mt-1 block text-[11px] font-normal text-text-secondary">Group capacity is checked against the selected resource when you reserve.</span>
              </label> : null}
              <button onClick={() => setStep(2)} disabled={!serviceId || !locationId} className="mt-6 inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand-ocean px-5 text-sm font-bold text-white disabled:opacity-40">Continue <ArrowRight size={16}/></button>
            </> : null}
            {step === 2 ? <>
              <h2 className="text-xl font-extrabold">Choose your specialist</h2>
              <p className="mt-1 text-sm text-text-secondary">You can select a person or let us find the first available specialist.</p>
              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <button onClick={() => setStaffId("any")} className={"rounded-2xl border p-4 text-left " + (staffId==="any" ? "border-brand-ocean bg-brand-ocean/5" : "border-border")}>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-brand-ocean/10 text-brand-ocean"><Users size={19}/></div>
                  <strong className="mt-3 block text-sm">Any available specialist</strong><span className="mt-1 block text-xs text-text-secondary">Find the earliest available team member.</span>
                </button>
                {staff.map((person) => <button key={person.id} onClick={() => setStaffId(person.id)} className={"rounded-2xl border p-4 text-left " + (staffId===person.id ? "border-brand-ocean bg-brand-ocean/5" : "border-border")}>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-surface-secondary text-sm font-extrabold">{person.name.split(" ").map((part)=>part[0]).slice(0,2).join("")}</div>
                  <strong className="mt-3 block text-sm">{person.name}</strong><span className="mt-1 block text-xs text-text-secondary">{person.title || "Spa specialist"}</span>
                </button>)}
              </div>
              <div className="mt-6 flex gap-2"><button onClick={() => setStep(1)} className="min-h-12 rounded-xl border border-border px-5 text-sm font-bold">Back</button><button onClick={() => setStep(3)} className="inline-flex min-h-12 flex-1 items-center justify-center gap-2 rounded-xl bg-brand-ocean px-5 text-sm font-bold text-white">See available times <ArrowRight size={16}/></button></div>
            </> : null}
            {step === 3 ? <>
              <h2 className="text-xl font-extrabold">Pick a date and time</h2>
              <p className="mt-1 text-sm text-text-secondary">{service?.name} · {selectedPerson?.name || "Any available specialist"}</p>
              <label className="mt-5 block text-xs font-bold">Appointment date<input type="date" min={localDate()} value={date} onChange={(event) => setDate(event.target.value)} className="mt-2 h-12 w-full rounded-xl border border-border bg-canvas px-3 text-sm"/></label>
              <div className="mt-5 flex items-center justify-between"><h3 className="text-sm font-extrabold">Available time slots</h3><span className="text-[11px] text-text-secondary">{conflictRecovery ? "Nearest available times" : prettyDate(date)}</span></div>
              {conflictRecovery ? <div role="alert" className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs text-amber-800 dark:text-amber-200">That slot was just taken. Choose one of the nearest available times below.</div> : null}
              {slotLoading ? <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{Array.from({length:6},(_,i)=><div key={i} className="h-11 animate-pulse rounded-xl bg-surface-secondary"/>)}</div> : slots.length ? <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">{slots.map((slot) => <button key={slot.startAt} onClick={() => { if (selectedSlot !== slot.startAt) holdIdempotencyKey.current = null; setSelectedSlot(slot.startAt); setConflictRecovery(false); setError(""); }} className={"min-h-11 rounded-xl border px-3 text-xs font-bold " + (selectedSlot===slot.startAt ? "border-brand-ocean bg-brand-ocean text-white" : "border-border hover:border-brand-ocean")}>{conflictRecovery ? new Intl.DateTimeFormat("en-TZ", { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(slot.startAt)) : timeLabel(slot.startAt)}</button>)}</div> : <p className="mt-3 rounded-xl bg-surface-secondary p-4 text-sm text-text-secondary">No available times for this date. Try another day or specialist.</p>}
              <div className="mt-6 flex gap-2"><button onClick={() => setStep(2)} className="min-h-12 rounded-xl border border-border px-5 text-sm font-bold">Back</button><button onClick={() => void reserveSlot()} disabled={!selectedSlot || busy || slotLoading} className="min-h-12 flex-1 rounded-xl bg-brand-ocean px-5 text-sm font-bold text-white disabled:opacity-40">{busy ? "Holding your slot…" : "Hold this time for 10 min"}</button></div>
            </> : null}
            {step === 4 && hold ? <>
              <h2 className="text-xl font-extrabold">Complete your booking</h2>
              <div className="mt-4 flex items-center justify-between rounded-2xl bg-brand-ocean/10 p-4"><span className="text-xs font-bold text-brand-ocean">Slot held · {hold.bookingReference}</span><span className="text-sm font-extrabold tabular-nums text-brand-ocean">{Math.floor(secondsLeft/60)}:{String(secondsLeft%60).padStart(2,"0")}</span></div>
              <div className="mt-4 rounded-2xl border border-border p-4 text-sm"><div className="flex justify-between gap-3"><span className="text-text-secondary">Treatment</span><strong>{service?.name}</strong></div><div className="mt-2 flex justify-between gap-3"><span className="text-text-secondary">Branch</span><strong>{location?.name}</strong></div><div className="mt-2 flex justify-between gap-3"><span className="text-text-secondary">Time</span><strong>{chosenSlot ? prettyDate(date) + " · " + timeLabel(chosenSlot.startAt) : timeLabel(hold.holdExpiresAt)}</strong></div><div className="mt-3 border-t border-border pt-3 flex justify-between"><strong>Total</strong><strong>{service ? money(service.price,service.currency) : ""}</strong></div></div>
              <form onSubmit={completeBooking} className="mt-5 grid gap-3">
                <label className="text-xs font-bold">Full name<input required autoComplete="name" value={customer.customerName} onChange={(event)=>setCustomer({...customer,customerName:event.target.value})} className="mt-1 h-11 w-full rounded-xl border border-border bg-canvas px-3 text-sm font-normal"/></label>
                <label className="text-xs font-bold">Email<input required type="email" autoComplete="email" value={customer.customerEmail} onChange={(event)=>setCustomer({...customer,customerEmail:event.target.value})} className="mt-1 h-11 w-full rounded-xl border border-border bg-canvas px-3 text-sm font-normal"/></label>
                <label className="text-xs font-bold">Phone number<input required type="tel" autoComplete="tel" placeholder="+255…" value={customer.customerPhone} onChange={(event)=>setCustomer({...customer,customerPhone:event.target.value})} className="mt-1 h-11 w-full rounded-xl border border-border bg-canvas px-3 text-sm font-normal"/></label>
                <label className="text-xs font-bold">Notes (optional)<textarea rows={2} value={customer.notes} onChange={(event)=>setCustomer({...customer,notes:event.target.value})} className="mt-1 w-full rounded-xl border border-border bg-canvas p-3 text-sm font-normal"/></label>
                {business.policy?.cancellationTerms ? <p className="rounded-xl bg-surface-secondary p-3 text-xs leading-5 text-text-secondary">{business.policy.cancellationTerms}</p> : null}
                {depositIsDue ? <p className="text-xs text-text-secondary">Deposit required: {business.policy?.depositPercentage}% payable securely through Pesapal.</p> : null}
                <div className="grid gap-2 sm:grid-cols-[1fr_auto]">
                  <button disabled={busy || secondsLeft===0} className="min-h-12 rounded-xl bg-brand-ocean px-5 text-sm font-bold text-white disabled:opacity-40">{busy ? "Submitting…" : depositIsDue ? "Complete Payment" : "Confirm booking"}</button>
                  <button type="button" disabled={busy} onClick={() => void cancelHold()} className="min-h-12 rounded-xl border border-border px-5 text-sm font-bold text-text-secondary disabled:opacity-40">Cancel Hold</button>
                </div>
              </form>
            </> : null}
          </div>
        )}
        {notice ? <p role="status" className="mt-4 rounded-xl border border-brand-ocean/25 bg-brand-ocean/5 p-3 text-xs text-brand-ocean">{notice}</p> : null}
        {error ? <p role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
      </div>

      <aside className="space-y-4">
        <div className="rounded-3xl border border-border bg-surface p-5">
          <div className="flex items-center gap-2 text-brand-ocean"><ShieldCheck size={17}/><span className="text-[11px] font-extrabold uppercase tracking-widest">Booking details</span></div>
          <h3 className="mt-3 text-lg font-extrabold">{business.name}</h3>
          <p className="mt-1 text-xs text-text-secondary">{location?.name || business.locations[0]?.name}</p>
          <div className="mt-4 space-y-3 text-xs"><div className="flex gap-2"><Clock3 size={15} className="text-brand-ocean"/><span>10-minute secure slot hold</span></div><div className="flex gap-2"><ShieldCheck size={15} className="text-brand-ocean"/><span>Payment confirmation is verified server-side</span></div><div className="flex gap-2"><CalendarDays size={15} className="text-brand-ocean"/><span>Times displayed in East Africa Time</span></div></div>
        </div>
        <div className="rounded-3xl border border-border bg-surface p-5"><h3 className="text-sm font-extrabold">Need help?</h3><p className="mt-2 text-xs leading-5 text-text-secondary">Choose a branch and treatment above. The available times update from the branch schedule and active bookings.</p><p className="mt-3 text-xs text-text-secondary">{business.profile.timezone}</p></div>
      </aside>
    </section>
  );
}

export function PublicBusinessHeader({ business }: { business: Business }) {
  const image = business.profile.coverImageUrl || business.photos[0]?.url;
  return (
    <header className="overflow-hidden rounded-[28px] border border-border bg-surface">
      <div className="relative h-52 bg-surface-secondary sm:h-64" style={image ? { backgroundImage: "linear-gradient(90deg,rgba(0,0,0,.42),rgba(0,0,0,.03)),url(" + image + ")", backgroundSize: "cover", backgroundPosition: "center" } : {}}>
        <div className="absolute inset-x-0 bottom-0 p-6 text-white"><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-white/75">BOOK YOUR NEXT MOMENT</p><h1 className="mt-2 text-3xl font-extrabold sm:text-4xl">{business.name}</h1><p className="mt-2 max-w-xl text-sm text-white/85">{business.profile.description || "A calm space to rest, recharge and feel your best."}</p></div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 p-5">
        <div className="flex min-w-0 items-center gap-3">
          {business.profile.logoUrl ? <img src={business.profile.logoUrl} alt={business.name + " logo"} className="h-14 w-14 rounded-2xl border border-border object-cover"/> : <div className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-ocean/10 text-lg font-extrabold text-brand-ocean">{business.name.split(" ").map((part)=>part[0]).slice(0,2).join("")}</div>}
          <div><div className="flex flex-wrap items-center gap-2"><h2 className="text-base font-extrabold">{business.name}</h2>{business.profile.isVerified ? <span className="inline-flex items-center gap-1 rounded-full bg-brand-ocean/10 px-2 py-1 text-[10px] font-bold text-brand-ocean"><ShieldCheck size={12}/>Verified</span> : null}</div><p className="mt-1 text-xs text-text-secondary">{business.profile.category || "Wellness & spa"} · {business.locations.length} branch{business.locations.length===1?"":"es"}</p></div>
        </div>
        <div className="flex items-center gap-2 rounded-xl bg-surface-secondary px-3 py-2 text-xs">{business.rating.average ? <><Star size={14} className="fill-amber-400 text-amber-400"/><strong>{business.rating.average.toFixed(2)}</strong><span className="text-text-secondary">({business.rating.count} verified reviews)</span></> : <span className="text-text-secondary">No verified reviews yet</span>}</div>
      </div>
    </header>
  );
}