"use client";

import { use, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Clock, Loader2, QrCode, Smartphone, XCircle } from "lucide-react";
import { Button, Card, ErrorNote, Spinner } from "@/components/ui";
import { api, inr, useData, useNow } from "@/lib/client";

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
            {late ? `Your ${inr(order.total)} reached ${canteen} after the order had closed, so it is being refunded in full.` : `${order.cancelReason ?? order.history.at(-1)?.note ?? "The order was cancelled."} If money left your account, it is refunded automatically.`}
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
