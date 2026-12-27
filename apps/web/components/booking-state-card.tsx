"use client";

import { useEffect, useState, type ReactNode } from "react";
import { CalendarClock, Clock3, ReceiptText, ShieldCheck } from "lucide-react";

export type BookingStateRecord = {
  id: string;
  bookingReference: string;
  status: string;
  startsAt: string;
  endsAt: string;
  holdExpiresAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  refundStatus?: string | null;
  passCode?: string | null;
  amount?: string;
  currency?: string;
  customerName?: string | null;
  serviceItem?: { name: string; durationMinutes?: number };
  location?: { name: string; city?: string | null };
  organization?: {
    slug?: string;
    businessProfile?: { displayName?: string | null } | null;
    policy?: { cancellationTerms?: string | null; cancellationWindowHours?: number; allowReschedule?: boolean } | null;
  };
  paymentTransactions?: Array<{ id: string; status: string; amount: string; currency: string; createdAt: string; merchantReference: string }>;
};

const styles: Record<string, string> = {
  HELD: "bg-amber-500/10 text-amber-700 dark:text-amber-200",
  PENDING_PAYMENT: "bg-amber-500/10 text-amber-700 dark:text-amber-200",
  PENDING_APPROVAL: "bg-sky-500/10 text-sky-700 dark:text-sky-200",
  CONFIRMED: "bg-brand-ocean text-white",
  RESCHEDULED: "bg-brand-ocean text-white",
  CANCELLED: "bg-rose-500/10 text-rose-700 dark:text-rose-200",
  DECLINED: "bg-rose-500/10 text-rose-700 dark:text-rose-200",
  EXPIRED: "bg-slate-500/10 text-slate-600 dark:text-slate-300",
  COMPLETED: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-200",
  NEEDS_MANUAL_RESOLUTION: "bg-orange-500/10 text-orange-700 dark:text-orange-200",
};

function label(status: string): string {
  if (["HELD", "PENDING_PAYMENT"].includes(status)) return "PENDING PAYMENT";
  if (["CONFIRMED", "RESCHEDULED"].includes(status)) return "CONFIRMED · QR PASS READY";
  if (status === "COMPLETED") return "COMPLETED · VERIFIED";
  if (status === "NEEDS_MANUAL_RESOLUTION") return "PAYMENT · MANUAL REVIEW";
  return status.replaceAll("_", " ");
}

function dateTime(value: string): string {
  return new Intl.DateTimeFormat("en-TZ", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(value));
}

export type BookingStateCardActions = {
  onCompletePayment?: () => void;
  onCancelHold?: () => void;
  onReschedule?: () => void;
  onCancelBooking?: () => void;
  onBookAgain?: () => void;
  onDownloadReceipt?: () => void;
  onLeaveReview?: () => void;
};

export function BookingStateCard({ booking, children, onOpen, actions }: {
  booking: BookingStateRecord;
  children?: ReactNode;
  onOpen?: () => void;
  actions?: BookingStateCardActions;
}) {
  const [secondsLeft, setSecondsLeft] = useState(0);
  useEffect(() => {
    if (!booking.holdExpiresAt || !["HELD", "PENDING_PAYMENT"].includes(booking.status)) return;
    const tick = () => setSecondsLeft(Math.max(0, Math.ceil((new Date(booking.holdExpiresAt!).getTime() - Date.now()) / 1000)));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [booking.holdExpiresAt, booking.status]);

  const pending = ["HELD", "PENDING_PAYMENT"].includes(booking.status);
  const confirmed = ["CONFIRMED", "RESCHEDULED"].includes(booking.status);
  const cancelled = ["CANCELLED", "DECLINED", "EXPIRED"].includes(booking.status);
  const completed = booking.status === "COMPLETED";

  return (
    <article className="rounded-2xl border border-border bg-surface p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={"rounded-full px-2.5 py-1 text-[10px] font-extrabold tracking-wide " + (styles[booking.status] || "bg-surface-secondary text-text-secondary")}>{label(booking.status)}</span>
        <div className="flex items-center gap-3">
          <span className="text-[11px] font-bold text-text-secondary">#{booking.bookingReference}</span>
          {onOpen ? <button onClick={onOpen} className="text-xs font-bold text-brand-ocean">Details</button> : null}
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-sm font-extrabold">{booking.serviceItem?.name || "Booking"}</h2>
          <p className="mt-1 text-xs text-text-secondary">{booking.location?.name || "Branch"} · {booking.customerName || "Customer"}</p>
          <p className="mt-1 text-xs text-text-secondary">{dateTime(booking.startsAt)}{booking.serviceItem?.durationMinutes ? " · " + booking.serviceItem.durationMinutes + " min" : ""}</p>
        </div>
        {booking.amount ? <strong className="text-sm">{booking.currency || "TZS"} {Number(booking.amount).toLocaleString()}</strong> : null}
      </div>
      {pending ? <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-500/20 bg-amber-500/5 px-3 py-2">
        <span className="inline-flex items-center gap-2 text-xs font-semibold"><Clock3 size={14}/>Complete payment before the hold expires</span>
        <strong className="text-xs tabular-nums text-amber-700 dark:text-amber-200">{Math.floor(secondsLeft / 60)}:{String(secondsLeft % 60).padStart(2, "0")} left</strong>
      </div> : null}
      {confirmed ? <div className="mt-3 flex items-center justify-between gap-3 rounded-xl bg-brand-ocean/5 p-3">
        <div><p className="text-[10px] font-extrabold tracking-widest text-brand-ocean">BRELLBOOK PASS READY</p><strong className="mt-1 block text-sm tracking-wider">{booking.passCode || booking.bookingReference}</strong></div>
        <ShieldCheck size={22} className="text-brand-ocean"/>
      </div> : null}
      {cancelled ? <div className="mt-3 rounded-xl bg-surface-secondary p-3 text-xs text-text-secondary">
        <p><strong>Closed:</strong> {booking.cancelledAt ? dateTime(booking.cancelledAt) : booking.status}</p>
        {booking.cancelReason ? <p className="mt-1">{booking.cancelReason}</p> : null}
        {booking.refundStatus && booking.refundStatus !== "NOT_APPLICABLE" ? <p className="mt-1">Refund: {booking.refundStatus.replaceAll("_", " ")}</p> : null}
      </div> : null}
      {booking.status === "NEEDS_MANUAL_RESOLUTION" ? <div className="mt-3 rounded-xl bg-orange-500/10 p-3 text-xs text-orange-800 dark:text-orange-200">Payment needs manual review. The merchant team has been alerted; do not create a duplicate payment.</div> : null}
      {completed ? <div className="mt-3 flex items-center gap-2 rounded-xl bg-emerald-500/5 p-3 text-xs text-emerald-700 dark:text-emerald-200"><ReceiptText size={15}/>Verified completed booking</div> : null}
      {pending && actions?.onCompletePayment ? <div className="mt-4 flex flex-wrap gap-2"><button onClick={actions.onCompletePayment} className="h-9 rounded-xl bg-brand-ocean px-3 text-xs font-bold text-white">Complete Payment</button>{actions.onCancelHold ? <button onClick={actions.onCancelHold} className="h-9 rounded-xl border border-border px-3 text-xs font-bold">Cancel Hold</button> : null}</div> : null}
      {confirmed && actions?.onReschedule ? <div className="mt-4 flex flex-wrap gap-2"><button onClick={actions.onReschedule} className="h-9 rounded-xl border border-border px-3 text-xs font-bold">Reschedule</button>{actions.onCancelBooking ? <button onClick={actions.onCancelBooking} className="h-9 rounded-xl border border-rose-300 px-3 text-xs font-bold text-rose-600">Cancel Booking</button> : null}</div> : null}
      {cancelled && actions?.onBookAgain ? <button onClick={actions.onBookAgain} className="mt-4 h-9 rounded-xl bg-brand-ocean px-3 text-xs font-bold text-white">Book Again</button> : null}
      {completed ? <div className="mt-4 flex flex-wrap gap-2">{actions?.onDownloadReceipt ? <button onClick={actions.onDownloadReceipt} className="h-9 rounded-xl border border-border px-3 text-xs font-bold">Download Receipt</button> : null}{actions?.onLeaveReview ? <button onClick={actions.onLeaveReview} className="h-9 rounded-xl bg-brand-ocean px-3 text-xs font-bold text-white">Leave Verified Review</button> : null}</div> : null}
      {children ? <div className="mt-4 flex flex-wrap gap-2">{children}</div> : null}
    </article>
  );
}

export function BookingDetailDrawer({ booking, open, onClose, cancellationTerms }: {
  booking: BookingStateRecord | null;
  open: boolean;
  onClose: () => void;
  cancellationTerms?: string | null;
}) {
  if (!open || !booking) return null;
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/45 p-3 sm:items-center" role="presentation" onClick={onClose}>
      <section role="dialog" aria-modal="true" aria-label={"Booking details " + booking.bookingReference} onClick={(event) => event.stopPropagation()} className="bb-glass max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-3xl p-5 text-text-primary">
        <div className="flex items-center justify-between"><h2 className="text-base font-extrabold">Booking details</h2><button onClick={onClose} className="rounded-lg border border-border px-3 py-2 text-xs font-bold">Close</button></div>
        <div className="mt-4 rounded-2xl border border-border bg-surface p-4">
          <p className="text-xs font-extrabold text-brand-ocean">{label(booking.status)}</p>
          <h3 className="mt-2 text-lg font-extrabold">{booking.serviceItem?.name || "Booking"} · {booking.bookingReference}</h3>
          <p className="mt-2 inline-flex items-center gap-2 text-xs text-text-secondary"><CalendarClock size={14}/>{dateTime(booking.startsAt)}</p>
          <p className="mt-2 text-xs text-text-secondary">{booking.location?.name || "Branch"} · {booking.customerName || "Customer"}</p>
          {booking.amount ? <p className="mt-3 text-sm font-extrabold">{booking.currency || "TZS"} {Number(booking.amount).toLocaleString()}</p> : null}
        </div>
        {["CONFIRMED", "RESCHEDULED"].includes(booking.status) && cancellationTerms ? <div className="mt-4 rounded-xl bg-surface-secondary p-3 text-xs leading-5"><strong>Cancellation policy</strong><p className="mt-1">{cancellationTerms}</p></div> : null}
        <p className="mt-4 text-xs text-text-secondary">Status changes are validated by BrellBook before a slot is released or confirmed.</p>
      </section>
    </div>
  );
}
