"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Check, CheckCircle2, Clock, Copy, Info, Loader2, QrCode, Smartphone, XCircle } from "lucide-react";
import { Button, Card, ErrorNote, Spinner, inputClass } from "@/components/ui";
import { api, clock, inr, useData, useNow } from "@/lib/client";

const tappedKey = (id: string) => `auf-upi-opened-${id}`;

function readTapped(id: string) {
  try {
    return sessionStorage.getItem(tappedKey(id)) === "1";
  } catch {
    return false;
  }
}

export default function PayPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const { data: order, error, reload } = useData(`/api/orders/${id}`, "customer");
  const now = useNow(1000);
  const [tapped, setTapped] = useState(false);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => setTapped(readTapped(id)), [id]);

  // Our server is the only judge of the result. While waiting, ask it every 3 s; it checks with Paytm.
  const waiting = order?.status === "payment_pending";
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(() => void reload(), 3000);
    return () => clearInterval(t);
  }, [waiting, reload]);

  if (error && !order) return <div className="p-4"><ErrorNote>{error}</ErrorNote></div>;
  if (!order) return <Spinner label="Opening payment" />;

  const openUpi = () => {
    setTapped(true);
    try { sessionStorage.setItem(tappedKey(id), "1"); } catch { /* the confirming screen still shows for this visit */ }
  };

  const retry = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api(`/api/orders/${id}`, { body: { op: "pay" } });
      setTapped(false);
      try { sessionStorage.removeItem(tappedKey(id)); } catch { /* nothing to clear */ }
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const canteen = order.canteen?.name ?? "the canteen";
  const header = (
    <div className="flex items-center gap-2">
      <Link href={waiting ? "/app/cart" : `/app/order/${id}`} aria-label="Back" className="-ml-2 grid h-10 w-10 place-items-center rounded-full"><ArrowLeft className="h-5 w-5 text-navy-900" aria-hidden /></Link>
      <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">Payment</h1>
    </div>
  );

  const closed = ["rejected", "cancelled", "refund_pending", "refunded"].includes(order.status);
  // Paid earlier, then rejected or cancelled: the order page explains the refund.
  if (order.placedAt && closed) {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center">
          <p className="text-lg font-extrabold text-navy-900">This order was paid and has since closed</p>
          <Link href={`/app/order/${id}`}><Button className="mt-4 w-full">View order</Button></Link>
        </Card>
      </div>
    );
  }

  // ✅ Paid: Paytm confirmed the money and the order has its token.
  if (order.token && order.placedAt) {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="overflow-hidden text-center">
          <div className="bg-green-800 p-6 text-white">
            <CheckCircle2 className="mx-auto h-12 w-12" aria-hidden />
            <p className="mt-2 text-xl font-extrabold">Payment successful</p>
            <p className="text-sm text-green-100">{inr(order.total)} paid to {canteen}</p>
          </div>
          <div className="space-y-3 p-5">
            <p className="text-xs font-semibold tracking-widest text-slate-500 uppercase">Your token</p>
            <p className="text-5xl font-extrabold tracking-tight text-navy-900" data-testid="token">{order.token}</p>
            {order.qr && <img src={order.qr} alt={`Pickup QR code for token ${order.token}`} className="mx-auto h-48 w-48" />}
            <p className="font-mono text-xs text-slate-500">Order {order.number}{order.payment?.utr ? ` · UPI ref ${order.payment.utr}` : ""}</p>
            <Link href={`/app/order/${id}?new=1`}><Button size="lg" className="w-full">Track my order</Button></Link>
          </div>
        </Card>
      </div>
    );
  }

  // Closed before payment completed: expired, cancelled, or paid too late (refunded automatically).
  if (!waiting) {
    const late = order.status === "refund_pending" || order.status === "refunded";
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center">
          <Clock className="mx-auto h-10 w-10 text-amber-700" aria-hidden />
          <p className="mt-3 text-xl font-extrabold text-navy-900">{late ? "Payment arrived too late" : "This payment has closed"}</p>
          <p className="mt-1 text-sm text-slate-600">
            {late ? `Your ${inr(order.total)} reached ${canteen} after the order had closed, so it is being refunded in full.` : `${order.cancelReason ?? order.history.at(-1)?.note ?? "The order was cancelled."} ${order.payment?.provider === "upi" ? `If you already paid, show your UPI reference at the ${canteen} counter for a refund.` : "If money left your account, it is refunded automatically."}`}
          </p>
          <Link href="/app/cart"><Button className="mt-4 w-full">Back to cart</Button></Link>
        </Card>
      </div>
    );
  }

  const pay = order.pay;
  const expiresIn = pay ? new Date(pay.expiresAt).getTime() - now : 0;
  const timedOut = expiresIn <= 0;
  const failed = order.payment?.status === "failed" || !pay?.deepLink;
  const mins = Math.max(0, Math.floor(expiresIn / 60_000));
  const secs = Math.max(0, Math.floor((expiresIn % 60_000) / 1000));

  const summary = (
    <Card className="p-5">
      <h2 className="font-bold text-navy-900">{canteen} · order summary</h2>
      <ul className="mt-3 space-y-1.5 text-sm">
        {order.lines.map((l: any, i: number) => (
          <li key={i} className="flex justify-between gap-3"><span className="text-slate-700">{l.qty} × {l.name}</span><span className="tabular-nums">{inr(l.lineTotal)}</span></li>
        ))}
      </ul>
      <dl className="mt-3 space-y-1.5 border-t border-slate-200 pt-3 text-sm">
        <div className="flex justify-between"><dt className="text-slate-600">Food total</dt><dd className="tabular-nums">{inr(order.subtotal)}</dd></div>
        <div className="flex justify-between"><dt className="text-slate-600">Platform fee</dt><dd className="tabular-nums">{inr(order.fee)}</dd></div>
        <div className="flex justify-between text-base font-extrabold text-navy-900"><dt>Total payable</dt><dd className="tabular-nums">{inr(order.total)}</dd></div>
      </dl>
    </Card>
  );

  if (pay?.mode === "upi") return <DirectUpi id={id} order={order} header={header} summary={summary} expiresIn={expiresIn} reload={reload} />;

  // ⏳ The window is over; the server cancels the order on its next sweep.
  if (timedOut) {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center">
          <Clock className="mx-auto h-10 w-10 text-amber-700" aria-hidden />
          <p className="mt-3 text-xl font-extrabold text-navy-900">Payment timed out</p>
          <p className="mt-1 text-sm text-slate-600">We didn&apos;t get a confirmation from Paytm in time. If money left your account, it is refunded automatically.</p>
          <Link href="/app/cart"><Button className="mt-4 w-full">Back to cart</Button></Link>
        </Card>
      </div>
    );
  }

  // ❌ Failed (or Paytm couldn't be reached): offer a fresh attempt.
  if (failed) {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center">
          <XCircle className="mx-auto h-10 w-10 text-red-700" aria-hidden />
          <p className="mt-3 text-xl font-extrabold text-navy-900">Payment failed</p>
          <p className="mt-1 text-sm text-slate-600">{(order.payment?.failureReason ?? "The payment couldn't be started.").replace(/([^.!?])$/, "$1.")} No money was taken for this attempt.</p>
          {actionError && <div className="mt-3"><ErrorNote>{actionError}</ErrorNote></div>}
          <Button size="lg" className="mt-4 w-full" loading={busy} onClick={retry}>Try again</Button>
        </Card>
        {summary}
      </div>
    );
  }

  // ⏳ Confirming: the student went to the UPI app. Whatever it showed, we wait for Paytm.
  if (tapped) {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center" >
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-navy-900" aria-hidden />
          <p className="mt-3 text-xl font-extrabold text-navy-900" role="status">Confirming payment…</p>
          <p className="mt-1 text-sm text-slate-600">Waiting for Paytm to confirm {inr(order.total)} to {canteen}. Please don&apos;t pay again.</p>
          <p className="mt-3 text-xs text-slate-500 tabular-nums">Still checking for {mins}:{String(secs).padStart(2, "0")}</p>
          <a href={pay.deepLink} className="mt-4 inline-block text-sm font-semibold text-navy-900 underline">UPI app didn&apos;t open? Try again</a>
        </Card>
        {summary}
      </div>
    );
  }

  return (
    <div className="space-y-4 px-4">
      {header}
      {summary}
      <Card className="space-y-3 p-5">
        <a href={pay.deepLink} onClick={openUpi} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 text-base font-semibold text-navy-950 transition active:scale-[0.98]">
          <Smartphone className="h-5 w-5" aria-hidden />Pay {inr(order.total)} with UPI
        </a>
        <p className="text-center text-xs text-slate-500">Choose GPay, PhonePe, Paytm, BHIM or any UPI app.</p>
        {pay.qr && (
          <details className="rounded-2xl border border-slate-200">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 text-sm font-semibold text-navy-900"><QrCode className="h-4 w-4" aria-hidden />Paying on a laptop? Scan a QR code</summary>
            <div className="flex flex-col items-center gap-2 p-4 pt-0">
              <img src={pay.qr} alt={`QR code to pay ${inr(order.total)} to ${canteen}`} className="h-48 w-48" data-testid="upi-qr" />
              <p className="text-center text-xs text-slate-500">Scan with any UPI app on your phone. This page updates by itself once the payment is confirmed.</p>
              <button type="button" onClick={openUpi} className="min-h-10 text-sm font-semibold text-navy-900 underline">I&apos;ve scanned it</button>
            </div>
          </details>
        )}
        <p className="text-center text-xs text-slate-500 tabular-nums">Pay within {mins}:{String(secs).padStart(2, "0")}</p>
      </Card>
      {pay.mock && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><strong>Demo:</strong> Paytm is simulated, so the button opens a pretend UPI app and no money moves.</p>}
      <p className="px-2 pb-2 text-center text-xs text-slate-500">Paid securely through Paytm, straight to {canteen}.</p>
    </div>
  );
}

/** Direct UPI: pay the UPI ID with the amount filled in, then give the 12-digit reference for staff to confirm. */
function DirectUpi({ id, order, header, summary, expiresIn, reload }: { id: string; order: any; header: React.ReactNode; summary: React.ReactNode; expiresIn: number; reload: () => Promise<unknown> }) {
  const [utr, setUtr] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const pay = order.pay;
  const payment = order.payment;
  const digits = utr.replace(/\s/g, "");
  const mins = Math.max(0, Math.floor(expiresIn / 60_000));
  const secs = Math.max(0, Math.floor((expiresIn % 60_000) / 1000));

  if (payment?.status === "submitted") {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center">
          <Loader2 className="mx-auto h-10 w-10 animate-spin text-navy-900" aria-hidden />
          <p className="mt-3 text-xl font-extrabold text-navy-900" role="status">Checking your payment…</p>
          <p className="mt-1 text-sm text-slate-600">Staff are checking that {inr(order.total)} has arrived. This page updates by itself as soon as they confirm.</p>
          <dl className="mt-4 space-y-1 rounded-xl bg-slate-50 p-3 text-left text-sm">
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Amount</dt><dd className="font-semibold tabular-nums">{inr(order.total)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">UPI reference</dt><dd className="font-mono font-semibold">{payment.utr}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-slate-500">Sent at</dt><dd>{clock(payment.submittedAt)}</dd></div>
          </dl>
        </Card>
        {summary}
        <p className="px-2 text-center text-xs text-slate-500">If nobody confirms in a few minutes, show this screen at the {order.canteen?.name} counter.</p>
      </div>
    );
  }

  if (expiresIn <= 0) {
    return (
      <div className="space-y-4 px-4">
        {header}
        <Card className="p-6 text-center">
          <Clock className="mx-auto h-10 w-10 text-amber-700" aria-hidden />
          <p className="mt-3 text-xl font-extrabold text-navy-900">Payment time is up</p>
          <p className="mt-1 text-sm text-slate-600">If you already paid, show your UPI reference at the {order.canteen?.name} counter for a refund.</p>
          <Link href="/app/cart"><Button className="mt-4 w-full">Back to cart</Button></Link>
        </Card>
      </div>
    );
  }

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setFormError(null);
    try {
      await api(`/api/orders/${id}`, { body: { op: "utr", utr: digits } });
      await reload();
    } catch (err) {
      setFormError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(pay.upiId);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard needs HTTPS; the UPI ID is on screen to type instead.
    }
  };

  return (
    <div className="space-y-4 px-4">
      {header}
      {summary}
      <Card className="space-y-3 p-5">
        <p className="text-sm font-semibold text-navy-900"><span className="mr-2 inline-grid h-6 w-6 place-items-center rounded-full bg-brand-100 text-xs text-brand-700">1</span>Pay {inr(order.total)} to {pay.payeeName}</p>
        <a href={pay.deepLink} className="flex h-14 w-full items-center justify-center gap-2 rounded-xl bg-brand-500 text-base font-semibold text-navy-950 transition active:scale-[0.98]">
          <Smartphone className="h-5 w-5" aria-hidden />Pay {inr(order.total)} with UPI
        </a>
        <p className="text-center text-xs text-slate-500">Opens GPay, PhonePe, Paytm, BHIM or any UPI app with the amount filled in.</p>
        {pay.qr && (
          <details className="rounded-2xl border border-slate-200">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-center gap-2 text-sm font-semibold text-navy-900"><QrCode className="h-4 w-4" aria-hidden />Paying on a laptop? Scan a QR code</summary>
            <div className="flex flex-col items-center gap-2 p-4 pt-0">
              <img src={pay.qr} alt={`UPI QR code to pay ${inr(order.total)} to ${pay.payeeName}`} className="h-48 w-48" data-testid="upi-qr" />
              <p className="text-center text-xs text-slate-500">Scan with any UPI app on your phone. The amount is filled in.</p>
            </div>
          </details>
        )}
        <button type="button" onClick={copy} className="mx-auto flex min-h-10 items-center gap-2 rounded-lg px-3 font-mono text-sm text-navy-900 hover:bg-slate-50" aria-label={`Copy UPI ID ${pay.upiId}`}>
          {pay.upiId}{copied ? <Check className="h-4 w-4 text-green-700" aria-hidden /> : <Copy className="h-4 w-4 text-slate-400" aria-hidden />}
        </button>
      </Card>
      <Card className="p-5">
        <form onSubmit={submit} className="space-y-3">
          <label htmlFor="utr" className="block text-sm font-semibold text-navy-900"><span className="mr-2 inline-grid h-6 w-6 place-items-center rounded-full bg-brand-100 text-xs text-brand-700">2</span>Enter your UPI reference</label>
          {payment?.status === "failed" && <ErrorNote>We couldn&apos;t find a payment with reference {payment.utr}. Check the number in your UPI app, or pay again.</ErrorNote>}
          <input id="utr" value={utr} onChange={(e) => setUtr(e.target.value.replace(/[^\d\s]/g, ""))} inputMode="numeric" autoComplete="off" maxLength={15} placeholder="12-digit number" className={`${inputClass} font-mono text-lg tracking-wider`} />
          <p className="flex items-start gap-1.5 text-xs text-slate-500"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden />In your UPI app, open the payment and look for UTR, UPI Ref No. or UPI transaction ID.</p>
          {formError && <ErrorNote>{formError}</ErrorNote>}
          <Button type="submit" size="lg" className="w-full" loading={busy} disabled={digits.length !== 12}>I&apos;ve paid</Button>
        </form>
      </Card>
      {pay.demo && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900"><strong>Demo:</strong> this UPI ID isn&apos;t real, so UPI apps will refuse it and no money moves. Enter any 12 digits as the reference.</p>}
      <p className="px-2 pb-2 text-center text-xs text-slate-500 tabular-nums">Pay and enter the reference within {mins}:{String(secs).padStart(2, "0")}. Your order goes to the kitchen once the payment is confirmed.</p>
    </div>
  );
}
