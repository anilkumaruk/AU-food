"use client";

import { use, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Smartphone } from "lucide-react";
import { Button, Card, ErrorNote, Spinner } from "@/components/ui";

// Stands in for GPay, PhonePe or Paytm while PAYTM_ENV=mock. Like a real UPI app, it never tells
// AU Food the result directly: it settles with "Paytm", and Paytm notifies AU Food's server.
export default function MockUpiApp({ params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = use(params);
  const token = useSearchParams().get("t") ?? "";
  const [txn, setTxn] = useState<{ amount: string; payee: string; reference: string; status: string; orderId?: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    fetch(`/api/paytm-mock/${encodeURIComponent(orderId)}?t=${token}`).then(async (r) => {
      const data = await r.json();
      if (r.ok) setTxn(data);
      else setError(data.error ?? "This payment link has expired.");
    });
  }, [orderId, token]);

  const finish = async (outcome: string) => {
    setBusy(outcome);
    const r = await fetch(`/api/paytm-mock/${encodeURIComponent(orderId)}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ t: token, outcome }) });
    const data = await r.json();
    setBusy(null);
    if (!r.ok) return setError(data.error);
    // Back to AU Food, as a UPI app returns to the browser. On another device, the laptop page updates by itself.
    if (data.orderId && document.referrer) window.location.href = `/app/pay/${data.orderId}`;
    else setDone(outcome === "cancel" ? "Payment cancelled." : outcome === "failure" ? "Payment failed." : "Payment sent.");
  };

  return (
    <main className="mx-auto min-h-dvh max-w-md bg-slate-100 p-4">
      <p className="mb-3 rounded-xl bg-amber-100 p-3 text-xs text-amber-900"><strong>Simulated UPI app.</strong> PAYTM_ENV is &quot;mock&quot;, so no real money moves. With real Paytm, this is where GPay, PhonePe or Paytm opens.</p>
      {error && <ErrorNote>{error}</ErrorNote>}
      {!txn && !error && <Spinner label="Opening UPI app" />}
      {txn && (
        <Card className="space-y-4 p-6 text-center">
          <Smartphone className="mx-auto h-10 w-10 text-navy-900" aria-hidden />
          <div>
            <p className="text-sm text-slate-600">Paying {txn.payee}</p>
            <p className="text-4xl font-extrabold tabular-nums text-navy-900">₹{txn.amount}</p>
            <p className="mt-1 font-mono text-xs text-slate-500">{txn.reference}</p>
          </div>
          {done || txn.status !== "PENDING" ? (
            <p role="status" className="font-semibold text-navy-900">{done ?? "This payment is already finished."} You can close this page.</p>
          ) : (
            <div className="space-y-2">
              <Button size="lg" className="w-full" loading={busy === "success"} onClick={() => finish("success")}>Pay ₹{txn.amount}</Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" loading={busy === "failure"} onClick={() => finish("failure")}>Bank declines</Button>
                <Button variant="outline" loading={busy === "cancel"} onClick={() => finish("cancel")}>Cancel</Button>
              </div>
              <Button variant="ghost" className="w-full text-xs" loading={busy === "success_no_webhook"} onClick={() => finish("success_no_webhook")}>Pay, but Paytm&apos;s webhook gets lost</Button>
            </div>
          )}
        </Card>
      )}
    </main>
  );
}
