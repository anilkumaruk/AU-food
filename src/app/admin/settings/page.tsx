"use client";

import { useEffect, useState } from "react";
import { Check, ExternalLink } from "lucide-react";
import { Button, Card, ErrorNote, Field, Spinner, inputClass } from "@/components/ui";
import { api, useData } from "@/lib/client";

export default function AdminSettings() {
  const { data, error, reload } = useData("/api/admin/canteen", "admin");
  const [form, setForm] = useState<any>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [paytm, setPaytm] = useState<{ mid: string; website: string; key: string } | null>(null);
  const [paytmMessage, setPaytmMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (data && !form) setForm({ openTime: data.openTime, closeTime: data.closeTime, prepMinutes: data.prepMinutes, tagline: data.tagline });
    if (data && !paytm) setPaytm({ mid: data.paytm.mid, website: data.paytm.website || "DEFAULT", key: "" });
  }, [data, form, paytm]);

  if (!data || !form || !paytm) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="text-xl font-extrabold text-navy-900">Canteen settings</h1>
      {data.suspended && <ErrorNote>This canteen has been suspended by AU Food. Customers can&apos;t see it right now.</ErrorNote>}
      <Card className="space-y-3 p-5">
        <Field label="Tagline"><input value={form.tagline} maxLength={120} onChange={(e) => setForm({ ...form, tagline: e.target.value })} className={inputClass} /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Opens at"><input type="time" value={form.openTime} onChange={(e) => setForm({ ...form, openTime: e.target.value })} className={inputClass} /></Field>
          <Field label="Closes at"><input type="time" value={form.closeTime} onChange={(e) => setForm({ ...form, closeTime: e.target.value })} className={inputClass} /></Field>
        </div>
        <Field label="Base preparation time (minutes)" hint="Customers see this plus extra time when the queue is long."><input type="number" min={1} max={120} value={form.prepMinutes} onChange={(e) => setForm({ ...form, prepMinutes: e.target.value })} className={inputClass} /></Field>
        {message && (message.ok ? <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-green-800"><Check className="h-4 w-4" aria-hidden />{message.text}</p> : <ErrorNote>{message.text}</ErrorNote>)}
        <Button
          className="w-full"
          loading={busy}
          onClick={async () => {
            setBusy(true);
            setMessage(null);
            try {
              await api("/api/admin/canteen", { method: "PATCH", body: { ...form, prepMinutes: Number(form.prepMinutes) } });
              setMessage({ ok: true, text: "Saved. Students see this straight away." });
              reload();
            } catch (e) {
              setMessage({ ok: false, text: (e as Error).message });
            } finally {
              setBusy(false);
            }
          }}
        >Save changes</Button>
      </Card>
      {data.payments?.provider === "upi" && (
        <Card className="space-y-2 p-5">
          <h2 className="font-bold text-navy-900">UPI payments</h2>
          <p className="text-sm text-slate-600">Students pay <span className="font-mono font-semibold text-navy-900">{data.payments.upiId}</span> ({data.payments.payeeName}) directly from their UPI app, with no gateway fees. Confirm each payment under <b>Check UPI payments</b> on the dashboard or counter once you see the money arrive.</p>
          <p className="text-xs text-slate-500">This UPI ID is set by AU Food in the server settings.</p>
        </Card>
      )}
      {data.payments?.provider !== "upi" && <Card className="space-y-3 p-5">
        <div>
          <h2 className="font-bold text-navy-900">Paytm payments</h2>
          <p className="mt-1 text-sm text-slate-600">Students pay by UPI through your own Paytm merchant account, so the money settles straight to your bank. Copy them from the API Keys page of your Paytm dashboard. Every change is logged.</p>
        </div>
        <p className="text-sm">
          {data.paytm.connected
            ? <span className="flex items-center gap-1.5 font-medium text-green-800"><Check className="h-4 w-4" aria-hidden />Connected · MID {data.paytm.mid} · key saved ••••{data.paytm.keyLast4}</span>
            : <span className="font-medium text-red-800">Not connected. Students can&apos;t order until you add your Paytm details.</span>}
        </p>
        {data.paytm.env !== "production" && <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900">{data.paytm.env === "mock" ? "Payments are simulated (PAYTM_ENV=mock), so no money moves." : "Using Paytm staging: enter your staging (test) MID and key."}{data.paytm.demo ? " This canteen has a demo merchant." : ""}</p>}
        <Field label="Merchant ID (MID)"><input value={paytm.mid} onChange={(e) => setPaytm({ ...paytm, mid: e.target.value.trim() })} autoCapitalize="none" autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} /></Field>
        <Field label="Website name" hint="Shown next to the MID in your Paytm dashboard."><input value={paytm.website} onChange={(e) => setPaytm({ ...paytm, website: e.target.value.trim() })} autoCapitalize="none" autoComplete="off" spellCheck={false} className={`${inputClass} font-mono`} /></Field>
        <Field label="Merchant key" hint={data.paytm.keyLast4 ? "Leave empty to keep the saved key. It is stored encrypted and is never shown again." : "Stored encrypted. It is never shown again."}><input type="password" value={paytm.key} onChange={(e) => setPaytm({ ...paytm, key: e.target.value.trim() })} placeholder={data.paytm.keyLast4 ? `••••••••••••${data.paytm.keyLast4}` : "16 characters"} autoComplete="new-password" className={`${inputClass} font-mono`} /></Field>
        {paytmMessage && (paytmMessage.ok ? <p role="status" className="flex items-center gap-1.5 text-sm font-medium text-green-800"><Check className="h-4 w-4" aria-hidden />{paytmMessage.text}</p> : <ErrorNote>{paytmMessage.text}</ErrorNote>)}
        <Button
          variant="outline"
          className="w-full"
          onClick={async () => {
            setPaytmMessage(null);
            try {
              await api("/api/admin/canteen", { method: "PATCH", body: { paytm: { mid: paytm.mid, website: paytm.website, ...(paytm.key ? { key: paytm.key } : {}) } } });
              setPaytm({ ...paytm, key: "" });
              setPaytmMessage({ ok: true, text: "Saved. New payments use this Paytm account." });
              reload();
            } catch (e) {
              setPaytmMessage({ ok: false, text: (e as Error).message });
            }
          }}
        >Save Paytm details</Button>
        <p className="text-xs text-slate-500">In the Paytm dashboard, set the Payment Status webhook to <span className="font-mono">{"<your AU Food address>"}/api/payments/paytm/webhook</span>.</p>
      </Card>}
      <Card className="p-5">
        <h2 className="font-bold text-navy-900">Token display screen</h2>
        <p className="mt-1 text-sm text-slate-600">Open this link on the TV outside your canteen.</p>
        <a href={`/display/${data.slug}`} target="_blank" rel="noopener" className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm font-semibold text-brand-700">/display/{data.slug}<ExternalLink className="h-3.5 w-3.5" aria-hidden /></a>
      </Card>
    </div>
  );
}
