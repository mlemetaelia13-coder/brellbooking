"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Activity, ArrowLeft, Bell, CheckCircle2, Clock3, Mail, MessageCircle, Phone, RefreshCw, RotateCcw, Smartphone, XCircle } from "lucide-react";
import { authGet, authPost } from "../lib/auth-api";
import { ThemeToggle } from "./theme-toggle";

type Channel = "EMAIL" | "SMS" | "WHATSAPP" | "PUSH";
type Status = "PENDING" | "QUEUED" | "DELIVERED" | "FAILED" | "SKIPPED_PREFERENCE";
type NotificationLog = {
  id: string;
  bookingId: string | null;
  recipientType: "CUSTOMER" | "MERCHANT";
  recipientAddress: string;
  channel: Channel;
  eventType: string;
  templateKey: string;
  status: Status;
  attempts: number;
  providerName: string | null;
  providerMessageId: string | null;
  lastError: string | null;
  scheduledFor: string;
  sentAt: string | null;
  createdAt: string;
};

const channels: Array<"ALL" | Channel> = ["ALL", "EMAIL", "SMS", "WHATSAPP", "PUSH"];
const statuses: Array<"ALL" | Status> = ["ALL", "DELIVERED", "QUEUED", "PENDING", "FAILED", "SKIPPED_PREFERENCE"];

const channelIcon = {
  EMAIL: Mail,
  SMS: Phone,
  WHATSAPP: MessageCircle,
  PUSH: Smartphone,
} satisfies Record<Channel, typeof Mail>;

function formatDate(value: string): string {
  return new Intl.DateTimeFormat("en-TZ", { dateStyle: "medium", timeStyle: "short", timeZone: "Africa/Dar_es_Salaam" }).format(new Date(value));
}

function statusStyle(status: Status): string {
  if (status === "DELIVERED") return "bg-emerald-500/10 text-emerald-600";
  if (status === "FAILED") return "bg-red-500/10 text-red-600";
  if (status === "QUEUED" || status === "PENDING") return "bg-amber-500/10 text-amber-600";
  return "bg-surface-secondary text-text-secondary";
}

export function BusinessNotificationLogs() {
  const [rows, setRows] = useState<NotificationLog[]>([]);
  const [channel, setChannel] = useState<"ALL" | Channel>("ALL");
  const [status, setStatus] = useState<"ALL" | Status>("ALL");
  const [bookingId, setBookingId] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (channel !== "ALL") params.set("channel", channel);
    if (status !== "ALL") params.set("status", status);
    if (bookingId.trim()) params.set("bookingId", bookingId.trim());
    return params.toString();
  }, [channel, status, bookingId]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await authGet<NotificationLog[]>("business/notifications/logs" + (query ? "?" + query : ""));
      setRows(Array.isArray(data) ? data : []);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load notification delivery logs.");
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { void load(); }, [load]);

  async function retry(id: string) {
    setBusy(id);
    setError("");
    setNotice("");
    try {
      const result = await authPost<{ message?: string }>("business/notifications/logs/" + id + "/retry", {});
      setNotice(result.message || "Retry request submitted.");
      await load();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to retry notification.");
    } finally {
      setBusy("");
    }
  }

  const delivered = rows.filter((row) => row.status === "DELIVERED").length;
  const queued = rows.filter((row) => row.status === "QUEUED" || row.status === "PENDING").length;
  const failed = rows.filter((row) => row.status === "FAILED").length;

  return (
    <main className="min-h-screen bg-canvas px-4 py-5 text-text-primary sm:px-6">
      <div className="mx-auto max-w-7xl">
        <header className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link href="/workspace/business" aria-label="Back to workspace" className="grid h-9 w-9 place-items-center rounded-xl border border-border"><ArrowLeft size={16} /></Link>
            <div><p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-brand-ocean">BUSINESS WORKSPACE</p><h1 className="text-xl font-extrabold">Notification delivery</h1></div>
          </div>
          <div className="flex items-center gap-2"><ThemeToggle /><button onClick={() => void load()} aria-label="Refresh notifications" className="grid h-9 w-9 place-items-center rounded-xl border border-border"><RefreshCw size={15} /></button></div>
        </header>

        <p className="mt-5 max-w-2xl text-xs leading-5 text-text-secondary">Track transactional email, SMS, WhatsApp and push messages. Failed notifications can be retried from this view.</p>

        <section className="mt-6 grid gap-3 sm:grid-cols-3">
          <article className="rounded-2xl border border-border bg-surface p-4"><div className="flex items-center gap-2 text-xs text-text-secondary"><CheckCircle2 size={15} />Delivered</div><p className="mt-2 text-2xl font-extrabold tabular-nums">{delivered}</p></article>
          <article className="rounded-2xl border border-border bg-surface p-4"><div className="flex items-center gap-2 text-xs text-text-secondary"><Clock3 size={15} />Queued / pending</div><p className="mt-2 text-2xl font-extrabold tabular-nums">{queued}</p></article>
          <article className="rounded-2xl border border-border bg-surface p-4"><div className="flex items-center gap-2 text-xs text-text-secondary"><XCircle size={15} />Failed</div><p className="mt-2 text-2xl font-extrabold tabular-nums">{failed}</p></article>
        </section>

        <section className="mt-6 flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-surface p-3">
          <label className="flex items-center gap-2 text-[11px] font-bold text-text-secondary">Channel
            <select value={channel} onChange={(event) => setChannel(event.target.value as typeof channel)} className="h-9 rounded-xl border border-border bg-canvas px-2 text-xs text-text-primary">
              {channels.map((item) => <option key={item} value={item}>{item === "ALL" ? "All channels" : item}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[11px] font-bold text-text-secondary">Status
            <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)} className="h-9 rounded-xl border border-border bg-canvas px-2 text-xs text-text-primary">
              {statuses.map((item) => <option key={item} value={item}>{item === "ALL" ? "All statuses" : item.replaceAll("_", " ")}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[11px] font-bold text-text-secondary">Booking ID
            <input value={bookingId} onChange={(event) => setBookingId(event.target.value)} placeholder="Filter by booking ID" className="h-9 w-48 rounded-xl border border-border bg-canvas px-3 text-xs font-normal text-text-primary" />
          </label>
          <span className="ml-auto text-[10px] text-text-secondary">{rows.length} records · latest 100</span>
        </section>

        {error ? <p role="alert" className="mt-4 rounded-xl border border-red-300/70 bg-red-50 px-4 py-3 text-xs text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p> : null}
        {notice ? <p role="status" className="mt-4 rounded-xl bg-brand-ocean/10 px-4 py-3 text-xs font-semibold text-brand-ocean">{notice}</p> : null}

        {loading ? <div className="py-16 text-center text-sm text-text-secondary"><Activity size={18} className="mx-auto mb-2 animate-pulse" />Loading delivery history…</div> : rows.length === 0 ? (
          <div className="mt-5 rounded-3xl border border-dashed border-border p-10 text-center"><Bell size={28} className="mx-auto text-brand-ocean" /><h2 className="mt-3 text-base font-extrabold">No notification records</h2><p className="mt-2 text-xs text-text-secondary">New booking and payment updates will appear here.</p></div>
        ) : (
          <section className="mt-4 space-y-3">
            {rows.map((row) => {
              const Icon = channelIcon[row.channel];
              return (
                <article key={row.id} className="bb-glass rounded-2xl border border-border p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex min-w-0 items-start gap-3">
                      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-ocean/10 text-brand-ocean"><Icon size={17} /></div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2"><strong className="text-xs font-extrabold">{row.eventType.replaceAll("_", " ")}</strong><span className={"rounded-full px-2.5 py-1 text-[9px] font-extrabold " + statusStyle(row.status)}>{row.status.replaceAll("_", " ")}</span></div>
                        <p className="mt-1 truncate text-xs text-text-secondary">{row.recipientType} · {row.recipientAddress}</p>
                        <p className="mt-1 text-[10px] text-text-secondary">{row.channel} · {formatDate(row.createdAt)} · {row.attempts} attempt{row.attempts === 1 ? "" : "s"}</p>
                        {row.providerName ? <p className="mt-1 text-[10px] text-text-secondary">Provider: {row.providerName}</p> : null}
                        {row.lastError ? <p className="mt-2 break-words text-[10px] text-red-600">{row.lastError}</p> : null}
                      </div>
                    </div>
                    {row.status === "FAILED" ? <button onClick={() => void retry(row.id)} disabled={busy === row.id} className="inline-flex h-9 shrink-0 items-center gap-2 rounded-xl bg-brand-ocean px-3 text-[10px] font-bold text-white disabled:opacity-50"><RotateCcw size={13} />{busy === row.id ? "Retrying…" : "Retry"}</button> : null}
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </div>
    </main>
  );
}
