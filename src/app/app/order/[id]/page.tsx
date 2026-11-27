"use client";

import { use, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, Check, Circle, Clock, MessageSquareWarning, PartyPopper, RotateCcw, Star, X } from "lucide-react";
import { motion } from "motion/react";
import { useCustomer } from "@/components/customer";
import { LetterReveal } from "@/components/motion";
import { Button, Card, ErrorNote, Field, Modal, Spinner, StatusBadge, VegMark, inputClass } from "@/components/ui";
import { api, chime, clock, dateTime, inr, useData } from "@/lib/client";

const STEPS = [
  { key: "placed", label: "Order placed", hint: "The canteen has your order" },
  { key: "accepted", label: "Accepted", hint: "The kitchen has confirmed it" },
  { key: "preparing", label: "Preparing", hint: "Your food is being made" },
  { key: "ready", label: "Ready for pickup", hint: "Show your QR at the counter" },
  { key: "collected", label: "Collected", hint: "Enjoy your meal!" },
];

const CLOSED = ["rejected", "cancelled", "refund_pending", "refunded"];

export default function OrderPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const isNew = useSearchParams().get("new") === "1";
  const router = useRouter();
  const { setCart, notify } = useCustomer();
  const { data: order, error, reload } = useData(`/api/orders/${id}`, "customer");
  const [cancelOpen, setCancelOpen] = useState(false);
  const [complaintOpen, setComplaintOpen] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const lastStatus = useRef<string | null>(null);
  useEffect(() => {
    if (!order) return;
    if (lastStatus.current && lastStatus.current !== order.status && order.status === "ready") chime("ready");
    lastStatus.current = order.status;
  }, [order]);

  if (error && !order) return <div className="p-4"><ErrorNote>{error}</ErrorNote></div>;
  if (!order) return <Spinner label="Loading your order" />;

  const closed = CLOSED.includes(order.status);
  const reached = order.history.map((h: any) => h.status);
  const currentIndex = STEPS.findIndex((s) => s.key === order.status);

  const cancel = async () => {
    setBusy(true);
    setActionError(null);
    try {
      await api(`/api/orders/${id}`, { body: { op: "cancel" } });
      setCancelOpen(false);
      await reload();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const reorder = async () => {
    try {
      setCart(await api("/api/cart", { body: { op: "reorder", orderId: id } }));
      router.push("/app/cart");
    } catch (e) {
      notify("Couldn't reorder", (e as Error).message);
    }
  };

  return (
    <div className="space-y-4 px-4">
      <div className="flex items-center gap-2">
        <Link href="/app/orders" aria-label="Back to orders" className="-ml-2 grid h-10 w-10 place-items-center rounded-full"><ArrowLeft className="h-5 w-5 text-navy-900" aria-hidden /></Link>
        <div className="min-w-0 flex-1"><h1 className="truncate text-lg font-extrabold tracking-tight text-navy-900">{order.canteen?.name}</h1><p className="text-xs text-slate-500">{order.number}</p></div>
        <StatusBadge status={order.status} />
      </div>

      {isNew && order.token && !closed && order.status === "placed" && (
        <p role="status" className="flex animate-pop items-center gap-2 rounded-2xl bg-green-100 p-3 text-sm font-semibold text-green-900"><PartyPopper className="h-5 w-5 shrink-0" aria-hidden />Payment confirmed. No queue for you today!</p>
      )}

      {order.status === "payment_pending" && (
        <Card className="p-4"><p className="font-semibold text-navy-900">Payment not completed</p><p className="mt-1 text-sm text-slate-600">{order.payment?.failureReason ?? "This order is confirmed once Paytm confirms your UPI payment."}</p><Link href={`/app/pay/${id}`}><Button className="mt-3 w-full">Go to payment</Button></Link></Card>
      )}

      {closed && (
        <Card className="border-red-200 p-4">
          <p className="font-bold text-navy-900">{order.rejectReason ? "The canteen couldn't take this order" : "This order was cancelled"}</p>
          {(order.rejectReason || order.cancelReason) && <p className="mt-1 text-sm text-slate-600">{order.rejectReason ?? order.cancelReason}</p>}
          {order.status === "refund_pending" && <p className="mt-2 text-sm font-medium text-amber-900">Your full {inr(order.total)} refund is being processed.</p>}
          {order.status === "refunded" && <p className="mt-2 text-sm font-medium text-green-900">{inr(order.total)} has been refunded to you.</p>}
        </Card>
      )}

      {order.token && !closed && order.status !== "collected" && (
        <Card className={`overflow-hidden ${order.status === "ready" ? "ring-2 ring-green-600" : ""}`}>
          <div className={`p-5 text-center text-white ${order.status === "ready" ? "bg-green-800" : "bg-navy-900"}`}>
            <p className="text-xs font-semibold tracking-widest uppercase opacity-80">Your token</p>
            <p className="mt-1 font-display text-6xl tracking-wider" style={{ perspective: 500 }}><LetterReveal key={order.token} text={order.token} delay={0.2} stagger={0.12} /></p>
            <p className="mt-1.5 flex items-center justify-center gap-1.5 text-sm opacity-90">
              {order.status === "ready" ? `Ready now at ${order.canteen?.name}` : <><Clock className="h-3.5 w-3.5" aria-hidden />Estimated pickup {clock(order.pickupAt)}</>}
            </p>
          </div>
          {order.qr && (
            <div className="flex flex-col items-center p-5">
              <img src={order.qr} alt={`Pickup QR code for token ${order.token}`} className="h-52 w-52" data-testid="pickup-qr" />
              <p className="mt-2 text-center text-xs text-slate-500">Show this code at the {order.canteen?.name} counter. It can only be used once.</p>
            </div>
          )}
        </Card>
      )}

      {!closed && order.status !== "payment_pending" && (
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-navy-900">Live status</h2>
          <ol>
            {STEPS.map((step, i) => {
              const done = reached.includes(step.key);
              const current = i === currentIndex;
              const at = order.history.find((h: any) => h.status === step.key)?.at;
              return (
                <li key={step.key} className="relative flex gap-3 pb-5 last:pb-0">
                  {i < STEPS.length - 1 && (
                    <span aria-hidden className="absolute top-7 bottom-0 left-[13px] w-0.5 overflow-hidden bg-slate-200">
                      <motion.span className="block h-full w-full origin-top bg-green-700" initial={false} animate={{ scaleY: done && i < currentIndex ? 1 : 0 }} transition={{ duration: 0.7, ease: "easeInOut" }} />
                    </span>
                  )}
                  <motion.span animate={current && order.status !== "collected" ? { scale: [1, 1.15, 1] } : { scale: 1 }} transition={{ duration: 1.6, repeat: current && order.status !== "collected" ? Infinity : 0 }} className={`relative grid h-7 w-7 shrink-0 place-items-center rounded-full transition-colors duration-500 ${done ? "bg-green-700 text-white" : "bg-slate-100 text-slate-400"} ${current && order.status !== "collected" ? "ring-4 ring-green-100" : ""}`}>
                    {done ? <Check className="h-4 w-4" aria-hidden /> : <Circle className="h-2.5 w-2.5" aria-hidden />}
                  </motion.span>
                  <div className="min-w-0 flex-1 pt-0.5" aria-current={current ? "step" : undefined}>
                    <p className={`text-sm font-semibold ${done ? "text-navy-900" : "text-slate-500"}`}>{step.label}</p>
                    {current && <p className="text-xs text-slate-600">{step.hint}</p>}
                  </div>
                  {at && <span className="pt-1 text-xs tabular-nums text-slate-500">{clock(at)}</span>}
                </li>
              );
            })}
          </ol>
        </Card>
      )}

      {order.status === "collected" && <ReviewCard order={order} reload={reload} />}

      <Card className="p-4">
        <h2 className="mb-3 font-bold text-navy-900">Items</h2>
        <ul className="space-y-3">
          {order.lines.map((l: any, i: number) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="mt-0.5"><VegMark veg={l.isVeg} /></span>
              <div className="min-w-0 flex-1">
                <p className="font-medium text-slate-800">{l.qty} × {l.name}</p>
                {l.options.length > 0 && <p className="text-xs text-slate-500">{l.options.map((o: any) => o.name).join(", ")}</p>}
                {l.instructions && <p className="text-xs text-slate-500">&ldquo;{l.instructions}&rdquo;</p>}
              </div>
              <span className="tabular-nums text-slate-700">{inr(l.lineTotal)}</span>
            </li>
          ))}
        </ul>
        <div className="mt-4 space-y-1.5 border-t border-dashed border-slate-200 pt-3 text-sm">
          <div className="flex justify-between text-slate-600"><span>Food subtotal</span><span className="tabular-nums">{inr(order.subtotal)}</span></div>
          <div className="flex justify-between text-slate-600"><span>Convenience fee</span><span className="tabular-nums">{inr(order.fee)}</span></div>
          <div className="flex justify-between pt-1 text-base font-extrabold text-navy-900"><span>Total paid</span><span className="tabular-nums">{inr(order.total)}</span></div>
        </div>
        {order.payment?.gatewayPaymentId && (
          <dl className="mt-3 space-y-1 rounded-xl bg-slate-50 p-3 text-xs text-slate-600">
            <div className="flex justify-between gap-3"><dt>Payment</dt><dd className="truncate font-medium uppercase">{order.payment.method}</dd></div>
            <div className="flex justify-between gap-3"><dt>UPI reference</dt><dd className="truncate font-mono">{order.payment.utr ?? order.payment.gatewayPaymentId}</dd></div>
            <div className="flex justify-between gap-3"><dt>Paid at</dt><dd>{dateTime(order.payment.capturedAt)}</dd></div>
          </dl>
        )}
      </Card>

      <div className="grid gap-2">
        {order.status === "placed" && <Button variant="outline" onClick={() => setCancelOpen(true)}><X className="h-4 w-4" aria-hidden />Cancel order</Button>}
        {["collected", "refunded", "cancelled", "refund_pending"].includes(order.status) && <Button variant="outline" onClick={reorder}><RotateCcw className="h-4 w-4" aria-hidden />Order again</Button>}
        {order.placedAt && !order.complaint && <Button variant="ghost" onClick={() => setComplaintOpen(true)}><MessageSquareWarning className="h-4 w-4" aria-hidden />Report a problem</Button>}
        {order.complaint && (
          <p className="rounded-xl bg-slate-100 p-3 text-sm text-slate-700"><strong>{order.complaint.status === "resolved" ? "Issue resolved: " : "We're looking into your report: "}</strong>{order.complaint.resolution ?? order.complaint.subject}</p>
        )}
      </div>

      <Modal open={cancelOpen} onClose={() => setCancelOpen(false)} title="Cancel this order?">
        <p className="text-sm text-slate-600">The kitchen hasn&apos;t started yet, so you&apos;ll get a full {inr(order.total)} refund, including the convenience fee.</p>
        {actionError && <div className="mt-3"><ErrorNote>{actionError}</ErrorNote></div>}
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setCancelOpen(false)}>Keep order</Button>
          <Button variant="danger" loading={busy} onClick={cancel}>Cancel order</Button>
        </div>
      </Modal>
      {complaintOpen && <ComplaintModal orderId={id} onClose={() => setComplaintOpen(false)} onDone={reload} />}
    </div>
  );
}

function ReviewCard({ order, reload }: { order: any; reload: () => void }) {
  const [rating, setRating] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const given = order.review?.rating;
  return (
    <Card className="p-4 text-center">
      <p className="font-bold text-navy-900">{given ? "Thanks for rating!" : `How was ${order.canteen?.name}?`}</p>
      <div className="mt-2 flex justify-center" role="group" aria-label="Rate this order">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            disabled={Boolean(given)}
            aria-label={`${n} star${n > 1 ? "s" : ""}`}
            className="grid h-11 w-11 place-items-center"
            onClick={async () => {
              setRating(n);
              try {
                await api(`/api/orders/${order.id}`, { body: { op: "review", rating: n } });
                reload();
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            <Star className={`h-7 w-7 ${(given ?? rating) >= n ? "fill-brand-500 text-brand-500" : "text-slate-300"}`} aria-hidden />
          </button>
        ))}
      </div>
      {error && <ErrorNote>{error}</ErrorNote>}
    </Card>
  );
}

function ComplaintModal({ orderId, onClose, onDone }: { orderId: string; onClose: () => void; onDone: () => void }) {
  const [subject, setSubject] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal open onClose={onClose} title="Report a problem">
      <div className="space-y-3">
        <Field label="What happened?"><input value={subject} maxLength={100} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Item missing" className={inputClass} /></Field>
        <Field label="Details"><textarea value={message} maxLength={1000} rows={4} onChange={(e) => setMessage(e.target.value)} className={`${inputClass} h-auto py-2`} /></Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button
          className="w-full"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setError(null);
            try {
              await api(`/api/orders/${orderId}`, { body: { op: "complaint", subject, message } });
              onDone();
              onClose();
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >Send to AU Food</Button>
      </div>
    </Modal>
  );
}
