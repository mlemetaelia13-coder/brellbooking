"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock3, ShieldCheck, XCircle } from "lucide-react";

type PaymentResult = { paymentStatus?: "COMPLETED" | "FAILED" | "PENDING" | "PENDING_APPROVAL" | "MANUAL_REVIEW"; bookingStatus?: string; bookingReference?: string; message?: string };

export default function PesapalCompleteView() {
  const [state, setState] = useState<"checking" | "completed" | "failed" | "pending" | "missing">("checking");
  const [reference, setReference] = useState("");
  const [message, setMessage] = useState("Verifying the payment directly with Pesapal.");

  useEffect(() => {
    let active = true;
    const params = new URLSearchParams(window.location.search);
    const trackingId = params.get("OrderTrackingId") || params.get("orderTrackingId");
    const merchantReference = params.get("OrderMerchantReference") || params.get("orderMerchantReference");
    if (!trackingId || !merchantReference) {
      setState("missing");
      setMessage("The payment reference is missing. Contact Brell Spa with your checkout reference.");
      return;
    }
    const query = new URLSearchParams({ OrderTrackingId: trackingId, OrderMerchantReference: merchantReference });
    fetch("/api/payments/pesapal/ipn?" + query.toString(), { cache: "no-store", credentials: "omit" })
      .then(async (response) => {
        const data = await response.json().catch(() => ({})) as PaymentResult;
        if (!response.ok) throw new Error(data.message || "We could not verify your payment yet.");
        if (!active) return;
        setReference(data.bookingReference || "");
        if (data.paymentStatus === "COMPLETED") {
          setState("completed");
          setMessage("Your payment is verified and your booking is confirmed.");
        } else if (data.paymentStatus === "MANUAL_REVIEW") {
          setState("pending");
          setMessage("Your payment was received after the reservation hold closed. The payment is flagged for manual resolution/refund; the booking is not confirmed.");
        } else if (data.paymentStatus === "PENDING_APPROVAL") {
          setState("pending");
          setMessage("Your payment is verified. The business still needs to approve the booking before it becomes confirmed.");
        } else if (data.paymentStatus === "FAILED") {
          setState("failed");
          setMessage("Pesapal reported that this payment did not complete. Your slot may remain held briefly while you retry or contact the business.");
        } else {
          setState("pending");
          setMessage("Pesapal has not marked this payment as completed yet. We will only confirm the booking after provider verification.");
        }
      })
      .catch((error: unknown) => {
        if (!active) return;
        setState("pending");
        setMessage(error instanceof Error ? error.message : "Payment verification is still pending.");
      });
    return () => { active = false; };
  }, []);

  const Icon = state === "completed" ? CheckCircle2 : state === "failed" || state === "missing" ? XCircle : state === "checking" ? Clock3 : ShieldCheck;
  const heading = state === "completed" ? "Payment confirmed" : state === "failed" ? "Payment unsuccessful" : state === "missing" ? "Payment reference missing" : state === "checking" ? "Verifying your payment" : "Payment verification pending";
  return (
    <main className="grid min-h-screen place-items-center bg-canvas px-4 py-10 text-text-primary">
      <section className="w-full max-w-lg rounded-3xl border border-border bg-surface p-7 text-center sm:p-9">
        <div className={"mx-auto grid h-14 w-14 place-items-center rounded-2xl " + (state === "completed" ? "bg-brand-ocean/10 text-brand-ocean" : state === "failed" || state === "missing" ? "bg-red-500/10 text-red-600" : "bg-surface-secondary text-text-secondary")}><Icon size={26}/></div>
        <p className="mt-5 text-[10px] font-extrabold uppercase tracking-[.2em] text-brand-ocean">BRELLBOOK SECURE CHECKOUT</p>
        <h1 className="mt-2 text-2xl font-extrabold">{heading}</h1>
        <p className="mt-3 text-sm leading-6 text-text-secondary">{message}</p>
        {reference ? <p className="mt-5 rounded-xl bg-surface-secondary p-3 text-sm font-bold">Booking reference: {reference}</p> : null}
        <p className="mt-5 text-xs text-text-secondary">A browser redirect is not proof of payment. BrellBook confirms status only after checking the Pesapal transaction.</p>
        <Link href="/" className="mt-7 inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-border px-5 text-sm font-bold"><ArrowLeft size={15}/>Back to BrellBook</Link>
      </section>
    </main>
  );
}