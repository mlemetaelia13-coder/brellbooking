"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowLeft, CalendarClock, Check, CircleX, Clock3, RefreshCw, X } from "lucide-react";
import Link from "next/link";
import { authGet, authPatch } from "../lib/auth-api";
import { ThemeToggle } from "./theme-toggle";
import { BookingStateCard, BookingDetailDrawer, type BookingStateRecord } from "./booking-state-card";

type Booking = {
  id: string; bookingReference: string; customerName?: string | null; customerEmail?: string | null; customerPhone?: string | null;
  startsAt: string; endsAt: string; status: string; amount: string; currency: string; passCode?: string | null;
  holdExpiresAt?: string | null; cancelledAt?: string | null; cancelReason?: string | null; refundStatus?: string | null;
  location: { id: string; name: string }; serviceItem: { id: string; name: string; durationMinutes: number };
  staffProfile?: { id: string; name: string } | null;
  paymentTransactions?: { status: string; amount: string; currency: string }[];
  organization?: { policy?: { cancellationTerms?: string | null; cancellationWindowHours?: number } | null };
};

const statuses = ["ALL","HELD","PENDING_PAYMENT","PENDING_APPROVAL","CONFIRMED","RESCHEDULED","COMPLETED","NEEDS_MANUAL_RESOLUTION","DECLINED","CANCELLED","EXPIRED"];
function when(value: string) {
  return new Intl.DateTimeFormat("en-TZ", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(value));
}
export default function BusinessBookingsPage() {
  const [rows,setRows] = useState<Booking[]>([]);
  const [status,setStatus] = useState("ALL");
  const [loading,setLoading] = useState(true);
  const [error,setError] = useState("");
  const [busy,setBusy] = useState("");
  const [editing,setEditing] = useState<Booking | null>(null);
  const [viewing,setViewing] = useState<Booking | null>(null);
  const [newDate,setNewDate] = useState("");
  const [reason,setReason] = useState("");
  const confirmKeys = useRef<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const path = "business/bookings" + (status === "ALL" ? "" : "?status=" + encodeURIComponent(status));
      const data = await authGet<unknown>(path);
      setRows(Array.isArray(data) ? data as Booking[] : []);
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Unable to load bookings."); }
    finally { setLoading(false); }
  },[status]);

  useEffect(()=>{void load();},[load]);

  async function action(id:string, kind:"confirm"|"decline"|"cancel", body:Record<string,unknown>={}) {
    setBusy(id); setError("");
    try {
      const idempotencyKey = kind === "confirm"
        ? (confirmKeys.current[id] ??= crypto.randomUUID())
        : null;
      await authPatch("business/bookings/"+id+"/"+kind,body,idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {});
      if (kind === "confirm") delete confirmKeys.current[id];
      await load();
    }
    catch(cause) { setError(cause instanceof Error ? cause.message : "Unable to update booking."); }
    finally { setBusy(""); }
  }

  async function reschedule() {
    if(!editing || !newDate) return;
    setBusy(editing.id); setError("");
    try {
      await authPatch("business/bookings/"+editing.id+"/reschedule",{startAt:new Date(newDate).toISOString(),reason:reason || "Rescheduled by business"});
      setEditing(null); setNewDate(""); setReason(""); await load();
    } catch(cause) { setError(cause instanceof Error ? cause.message : "Unable to reschedule booking."); }
    finally { setBusy(""); }
  }

  const active = rows.filter((item)=>!["CANCELLED","DECLINED","EXPIRED","COMPLETED"].includes(item.status));
  const confirmed = rows.filter((item)=>["CONFIRMED","RESCHEDULED"].includes(item.status)).length;

  return (
    <main className="min-h-screen bg-canvas px-4 py-5 text-text-primary sm:px-6">
      <div className="mx-auto max-w-6xl">
        <header className="flex items-center justify-between"><div className="flex items-center gap-3"><Link href="/workspace/business" aria-label="Back to workspace" className="grid h-9 w-9 place-items-center rounded-xl border border-border"><ArrowLeft size={16}/></Link><div><p className="text-[10px] font-extrabold uppercase tracking-widest text-brand-ocean">MERCHANT WORKSPACE</p><h1 className="text-xl font-extrabold">Booking management</h1></div></div><div className="flex items-center gap-2"><ThemeToggle/><button onClick={()=>void load()} className="grid h-9 w-9 place-items-center rounded-xl border border-border" aria-label="Refresh"><RefreshCw size={15}/></button></div></header>
        <section className="mt-7 grid gap-3 sm:grid-cols-3"><article className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-text-secondary">All records</p><p className="mt-2 text-2xl font-extrabold">{rows.length}</p></article><article className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-text-secondary">Active bookings</p><p className="mt-2 text-2xl font-extrabold">{active.length}</p></article><article className="rounded-2xl border border-border bg-surface p-4"><p className="text-xs text-text-secondary">Confirmed</p><p className="mt-2 text-2xl font-extrabold">{confirmed}</p></article></section>
        <nav className="mt-6 flex gap-2 overflow-x-auto border-b border-border pb-3">{statuses.map((item)=><button key={item} onClick={()=>setStatus(item)} className={"shrink-0 rounded-xl px-3 py-2 text-[11px] font-bold "+(status===item?"bg-brand-ocean text-white":"text-text-secondary hover:bg-surface-secondary")}>{item.replaceAll("_"," ")}</button>)}</nav>
        {error?<p role="alert" className="mt-4 rounded-xl border border-red-300 bg-red-50 p-3 text-xs text-red-700">{error}</p>:null}
        {loading?<p className="py-16 text-center text-sm text-text-secondary">Loading bookings…</p>:rows.length===0?<div className="mt-5 rounded-3xl border border-dashed border-border p-10 text-center"><CalendarClock size={28} className="mx-auto text-brand-ocean"/><h2 className="mt-3 text-base font-extrabold">No bookings found</h2><p className="mt-2 text-xs text-text-secondary">Customer bookings will appear here after they reserve a time.</p></div>:<div className="mt-5 space-y-3">{rows.map((item)=><BookingStateCard key={item.id} booking={item as BookingStateRecord} onOpen={()=>setViewing(item)}><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex flex-wrap items-center gap-2"><strong className="text-sm">{item.bookingReference}</strong></div><h2 className="mt-2 text-sm font-extrabold">{item.customerName || "Customer details pending"} · {item.serviceItem.name}</h2><p className="mt-1 text-xs text-text-secondary">{item.location.name} · {item.staffProfile?.name || "Unassigned specialist"}</p><p className="mt-1 text-xs text-text-secondary">{when(item.startsAt)} · {item.serviceItem.durationMinutes} min</p><p className="mt-1 text-xs text-text-secondary">{item.customerEmail || "—"} · {item.customerPhone || "—"}</p></div><div className="text-right"><strong className="text-sm">{item.currency} {Number(item.amount).toLocaleString()}</strong><p className="mt-1 text-[10px] text-text-secondary">{item.paymentTransactions?.[0]?.status || "No payment record"}</p></div></div>
          <div className="mt-4 flex flex-wrap gap-2">{item.status==="PENDING_APPROVAL"?<button disabled={busy===item.id} onClick={()=>void action(item.id,"confirm")} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-brand-ocean px-3 text-[11px] font-bold text-white"><Check size={14}/>Confirm</button>:null}{["HELD","PENDING_PAYMENT","PENDING_APPROVAL"].includes(item.status)?<button disabled={busy===item.id} onClick={()=>void action(item.id,"decline",{reason:"Declined by merchant"})} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-[11px] font-bold"><CircleX size={14}/>Decline</button>:null}{["CONFIRMED","RESCHEDULED"].includes(item.status)?<button onClick={()=>{setEditing(item);setReason("");}} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-border px-3 text-[11px] font-bold"><Clock3 size={14}/>Reschedule</button>:null}{["HELD","PENDING_PAYMENT","PENDING_APPROVAL","CONFIRMED","RESCHEDULED","NEEDS_MANUAL_RESOLUTION"].includes(item.status)?<button disabled={busy===item.id} onClick={()=>void action(item.id,"cancel",{reason:"Cancelled by merchant"})} className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-red-300 px-3 text-[11px] font-bold text-red-600"><X size={14}/>Cancel</button>:null}</div>
        </BookingStateCard>)}</div>}
        <BookingDetailDrawer booking={viewing as BookingStateRecord | null} open={Boolean(viewing)} onClose={()=>setViewing(null)} cancellationTerms={viewing?.organization?.policy?.cancellationTerms ?? null} />
        {editing?<div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45 p-3 sm:items-center"><div className="bb-glass w-full max-w-md rounded-3xl p-5"><div className="flex items-center justify-between"><h2 className="text-base font-extrabold">Reschedule {editing.bookingReference}</h2><button onClick={()=>setEditing(null)} aria-label="Close" className="grid h-8 w-8 place-items-center rounded-lg border border-border"><X size={15}/></button></div><label className="mt-5 block text-xs font-bold">New appointment time<input type="datetime-local" value={newDate} onChange={(event)=>setNewDate(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-border bg-canvas px-3 text-sm"/></label><label className="mt-3 block text-xs font-bold">Reason<textarea value={reason} onChange={(event)=>setReason(event.target.value)} rows={3} className="mt-2 w-full rounded-xl border border-border bg-canvas p-3 text-sm"/></label><button onClick={()=>void reschedule()} disabled={!newDate||Boolean(busy)} className="mt-4 h-11 w-full rounded-xl bg-brand-ocean text-sm font-bold text-white">Save new time</button></div></div>:null}
      </div>
    </main>
  );
}