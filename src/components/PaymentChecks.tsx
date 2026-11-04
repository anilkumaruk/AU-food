"use client";

import { useEffect, useRef, useState } from "react";
import { Check, X } from "lucide-react";
import { Button, Card, ErrorNote } from "@/components/ui";
import { api, chime, clock, inr } from "@/lib/client";

/**
 * Direct UPI: payments students say they've made, waiting for someone to see the money in the UPI app
 * or soundbox. Shows nothing when the list is empty, so Paytm-mode screens are unchanged.
 */
export function PaymentChecks({ items, onDone, showCanteen }: { items: any[]; onDone: () => void; showCanteen?: boolean }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [confirmNo, setConfirmNo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);

  useEffect(() => {
    const ids = new Set(items.map((i) => i.orderId));
    if (seen.current && [...ids].some((id) => !seen.current!.has(id))) chime("new");
    seen.current = ids;
  }, [items]);

  if (items.length === 0) return null;

  const decide = async (orderId: string, received: boolean) => {
    setBusy(`${orderId}:${received}`);
    setError(null);
    try {
      await api("/api/counter/payment", { body: { orderId, received } });
      setConfirmNo(null);
      onDone();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card className="border-amber-300 p-4">
      <h2 className="font-bold text-navy-900">Check UPI payments <span className="text-slate-500">({items.length})</span></h2>
      <p className="mb-3 text-sm text-slate-600">Find each payment in the UPI app or soundbox. Match the amount and the last 4 digits of the UPI reference.</p>
      {error && <div className="mb-3"><ErrorNote>{error}</ErrorNote></div>}
      <ul className="space-y-2">
        {items.map((p) => (
          <li key={p.orderId} data-verify={p.orderId} className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-amber-50 p-3">
            <div className="min-w-0">
              <p className="text-2xl font-extrabold tabular-nums text-navy-900">{inr(p.total)}</p>
              <p className="text-xs text-slate-600">{showCanteen && p.canteen ? `${p.canteen} · ` : ""}{p.customerName} · {p.items} item{p.items === 1 ? "" : "s"} · {p.number}</p>
            </div>
            <div className="text-right">
              <p className="text-xs text-slate-500">UPI reference</p>
              <p className="font-mono text-sm text-slate-600">{p.utr.slice(0, 8)}<span className="text-lg font-bold text-navy-900">{p.utr.slice(8)}</span></p>
              <p className="text-xs text-slate-500">{clock(p.submittedAt)}</p>
            </div>
            <div className="flex w-full gap-2 sm:w-auto">
              {confirmNo === p.orderId ? (
                <>
                  <Button variant="danger" className="flex-1" loading={busy === `${p.orderId}:false`} onClick={() => decide(p.orderId, false)}>Yes, not received</Button>
                  <Button variant="outline" onClick={() => setConfirmNo(null)}>Back</Button>
                </>
              ) : (
                <>
                  <Button variant="success" className="flex-1" loading={busy === `${p.orderId}:true`} onClick={() => decide(p.orderId, true)}><Check className="h-4 w-4" aria-hidden />Received {inr(p.total)}</Button>
                  <Button variant="outline" onClick={() => setConfirmNo(p.orderId)}><X className="h-4 w-4" aria-hidden />Not received</Button>
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
    </Card>
  );
}
