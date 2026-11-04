"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChefHat, PackageCheck, X } from "lucide-react";
import { api, chime, clock, inr } from "@/lib/client";
import { Button, Card, Empty, ErrorNote, Field, Modal, StatusBadge, VegMark, inputClass } from "./ui";

const REASONS = ["Item ran out", "Kitchen overloaded", "Closing soon", "Equipment issue"];

export function AdminOrderList({ orders, reload, defaultPrep, filter }: { orders: any[]; reload: () => void; defaultPrep: number; filter?: string[] }) {
  const [rejecting, setRejecting] = useState<any>(null);
  const [accepting, setAccepting] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const known = useRef<Set<string> | null>(null);
  useEffect(() => {
    const ids = new Set(orders.map((o) => o.id));
    if (known.current && [...ids].some((id) => !known.current?.has(id))) chime("new");
    known.current = ids;
  }, [orders]);

  const act = async (id: string, action: string, extra?: object) => {
    setBusy(id + action);
    setError(null);
    try {
      await api(`/api/staff/orders/${id}`, { body: { action, ...extra } });
      setRejecting(null);
      setAccepting(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
      reload();
    }
  };

  const shown = filter ? orders.filter((o) => filter.includes(o.status)) : orders;

  return (
    <>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      {shown.length === 0 ? (
        <Card><Empty title="No orders here" body="New paid orders appear instantly, no refresh needed." /></Card>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {shown.map((o) => (
            <Card key={o.id} className="animate-rise p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-2xl font-extrabold tracking-tight text-navy-900">{o.token}</p>
                  <p className="truncate text-xs text-slate-500">{o.number}</p>
                </div>
                <StatusBadge status={o.status} />
              </div>
              <ul className="mt-3 space-y-1 text-sm">
                {o.lines.map((l: any, i: number) => (
                  <li key={i}>
                    <span className="flex items-start gap-1.5 font-medium text-slate-800"><span className="mt-0.5"><VegMark veg={l.isVeg} /></span>{l.qty} × {l.name}</span>
                    {l.options.length > 0 && <span className="block pl-5.5 text-xs text-slate-500">{l.options.map((x: any) => x.name).join(", ")}</span>}
                    {l.instructions && <span className="ml-5.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">{l.instructions}</span>}
                  </li>
                ))}
              </ul>
              <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1 border-t border-slate-100 pt-3 text-xs">
                <div><dt className="text-slate-500">Customer</dt><dd className="truncate font-medium text-slate-800">{o.customer?.name}{o.customer?.role === "faculty" ? " (Faculty)" : ""}</dd></div>
                <div><dt className="text-slate-500">Payment</dt><dd className="font-medium text-slate-800">{inr(o.total)} · {o.payment?.status === "captured" ? "Paid" : o.payment?.status}</dd></div>
                <div><dt className="text-slate-500">Ordered</dt><dd className="font-medium text-slate-800">{clock(o.placedAt)}</dd></div>
                <div><dt className="text-slate-500">Expected pickup</dt><dd className="font-medium text-slate-800">{clock(o.pickupAt)}</dd></div>
              </dl>
              {o.rejectReason && <p className="mt-2 text-xs text-red-800">Reason: {o.rejectReason}</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                {o.status === "placed" && <Button className="flex-1" variant="accent" onClick={() => setAccepting(o)}><Check className="h-4 w-4" aria-hidden />Accept</Button>}
                {o.status === "accepted" && <Button className="flex-1" loading={busy === `${o.id}start`} onClick={() => act(o.id, "start")}><ChefHat className="h-4 w-4" aria-hidden />Start preparing</Button>}
                {o.status === "preparing" && <Button className="flex-1" variant="success" loading={busy === `${o.id}ready`} onClick={() => act(o.id, "ready")}><PackageCheck className="h-4 w-4" aria-hidden />Mark ready</Button>}
                {(o.status === "placed" || o.status === "accepted") && <Button variant="outline" onClick={() => setRejecting(o)}><X className="h-4 w-4" aria-hidden />Reject</Button>}
              </div>
            </Card>
          ))}
        </div>
      )}
      {accepting && <AcceptModal order={accepting} defaultPrep={defaultPrep} busy={busy !== null} onClose={() => setAccepting(null)} onConfirm={(m) => act(accepting.id, "accept", { prepMinutes: m })} />}
      {rejecting && <RejectModal order={rejecting} busy={busy !== null} onClose={() => setRejecting(null)} onConfirm={(reason) => act(rejecting.id, "reject", { reason })} />}
    </>
  );
}

function AcceptModal({ order, defaultPrep, busy, onClose, onConfirm }: { order: any; defaultPrep: number; busy: boolean; onClose: () => void; onConfirm: (m: number) => void }) {
  const [minutes, setMinutes] = useState(defaultPrep);
  return (
    <Modal open onClose={onClose} title={`Accept ${order.token}`}>
      <p className="mb-2 text-sm font-medium text-slate-700">How long will this take?</p>
      <div className="flex flex-wrap gap-2">
        {[5, 10, 15, 20, 30].map((m) => (
          <button key={m} type="button" aria-pressed={minutes === m} onClick={() => setMinutes(m)} className={`h-11 min-w-14 rounded-xl border px-3 text-sm font-semibold ${minutes === m ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 bg-white text-slate-700"}`}>{m} min</button>
        ))}
      </div>
      <p className="mt-3 text-xs text-slate-500">The customer&apos;s pickup estimate updates right away.</p>
      <Button size="lg" variant="accent" className="mt-5 w-full" loading={busy} onClick={() => onConfirm(minutes)}>Accept order</Button>
    </Modal>
  );
}

function RejectModal({ order, busy, onClose, onConfirm }: { order: any; busy: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const [reason, setReason] = useState("");
  return (
    <Modal open onClose={onClose} title={`Reject ${order.token}`}>
      <p className="mb-3 text-sm text-slate-600">The customer sees your reason and gets a full {inr(order.total)} refund.</p>
      <div className="mb-3 flex flex-wrap gap-2">
        {REASONS.map((r) => <button key={r} type="button" aria-pressed={reason === r} onClick={() => setReason(r)} className={`min-h-10 rounded-full border px-3 text-sm font-medium ${reason === r ? "border-navy-900 bg-navy-900 text-white" : "border-slate-300 text-slate-700"}`}>{r}</button>)}
      </div>
      <Field label="Reason"><input value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} className={inputClass} /></Field>
      <Button size="lg" variant="danger" className="mt-4 w-full" loading={busy} disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>Reject and refund</Button>
    </Modal>
  );
}
