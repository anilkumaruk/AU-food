"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Camera, CameraOff, Check, CheckCircle2, BellRing, ImageUp, PackageCheck, Printer, Search, X, XCircle } from "lucide-react";
import { decodeQrFile, QrScanner } from "@/components/QrScanner";
import { PaymentChecks } from "@/components/PaymentChecks";
import { StaffHeader } from "@/components/StaffHeader";
import { Button, Card, Empty, ErrorNote, Spinner, StatusBadge, VegMark, inputClass } from "@/components/ui";
import { api, chime, clock, inr, useData } from "@/lib/client";
import { printKitchenTicket } from "@/lib/printTicket";

const CHECK_LABELS: Record<string, string> = { canteen: "Belongs to this canteen", paid: "Payment confirmed", ready: "Order is ready", notCollected: "Not yet collected" };

export default function CounterPage() {
  const { data, error, reload } = useData("/api/staff/orders", "counter");
  const [scanning, setScanning] = useState(false);
  const [token, setToken] = useState("");
  const [result, setResult] = useState<any>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastScan = useRef<{ text: string; at: number }>({ text: "", at: 0 });
  const fileInput = useRef<HTMLInputElement>(null);
  const [acceptingId, setAcceptingId] = useState<string | null>(null);
  const [acceptError, setAcceptError] = useState<string | null>(null);
  const [printed, setPrinted] = useState<any>(null);

  const knownNew = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!data) return;
    const ids = new Set<string>(data.orders.filter((o: any) => o.status === "placed").map((o: any) => o.id));
    if (knownNew.current && [...ids].some((id) => !knownNew.current?.has(id))) chime("new");
    knownNew.current = ids;
  }, [data]);

  // The ticket only prints once the server has confirmed the accept, so a failure can't start a cook.
  const accept = async (id: string) => {
    setAcceptingId(id);
    setAcceptError(null);
    try {
      const order = await api(`/api/staff/orders/${id}`, { body: { action: "accept" } });
      printKitchenTicket(order, data.canteen?.name ?? "");
      setPrinted(order);
    } catch (e) {
      setAcceptError((e as Error).message);
    } finally {
      setAcceptingId(null);
      await reload();
    }
  };

  const verify = useCallback(async (body: { qr: string } | { token: string }) => {
    setFailure(null);
    setDone(null);
    setResult(null);
    try {
      setResult(await api("/api/counter/verify", { body }));
      setScanning(false);
    } catch (e) {
      setFailure((e as Error).message);
    }
  }, []);

  // A camera sees the same code many times a second, so ignore repeats for a few seconds.
  const onCode = useCallback((text: string) => {
    const now = Date.now();
    if (text === lastScan.current.text && now - lastScan.current.at < 4000) return;
    lastScan.current = { text, at: now };
    void verify({ qr: text });
  }, [verify]);

  const collect = async () => {
    if (!result?.order) return;
    setBusy(true);
    setFailure(null);
    try {
      await api("/api/counter/collect", { body: { orderId: result.order.id, method: result.method } });
      setDone(result.order.token);
      setResult(null);
      setToken("");
      await reload();
    } catch (e) {
      setFailure((e as Error).message);
      setResult(null);
    } finally {
      setBusy(false);
    }
  };

  if (!data) return error ? <div className="p-4"><ErrorNote>{error}</ErrorNote></div> : <Spinner label="Opening the counter" />;

  const incoming = (data.orders as any[]).filter((o) => o.status === "placed").sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const ready = (data.orders as any[]).filter((o) => o.status === "ready").sort((a, b) => (a.readyAt ?? "").localeCompare(b.readyAt ?? ""));
  const collectedToday = (data.orders as any[]).filter((o) => o.status === "collected").length;

  return (
    <div className="min-h-dvh bg-canvas">
      <StaffHeader surface="counter" title={`${data.canteen?.name} Counter`} subtitle={`${data.toVerify?.length ? `${data.toVerify.length} to check · ` : ""}${incoming.length} new · ${ready.length} waiting · ${collectedToday} collected today`} />
      <div className="mx-auto grid max-w-6xl gap-4 p-4 lg:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <PaymentChecks items={data.toVerify ?? []} onDone={reload} />
          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-bold whitespace-nowrap text-navy-900">Scan pickup code</h2>
              <div className="flex gap-2">
                <input ref={fileInput} type="file" accept="image/*" className="sr-only" aria-label="Upload a photo of a pickup code" onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  const text = await decodeQrFile(file).catch(() => null);
                  if (text) void verify({ qr: text });
                  else { setResult(null); setDone(null); setFailure("Couldn't find a QR code in that image."); }
                }} />
                <Button size="sm" variant="outline" onClick={() => fileInput.current?.click()}><ImageUp className="h-4 w-4" aria-hidden />Photo</Button>
                <Button size="sm" variant={scanning ? "outline" : "primary"} onClick={() => setScanning(!scanning)}>
                  {scanning ? <CameraOff className="h-4 w-4" aria-hidden /> : <Camera className="h-4 w-4" aria-hidden />}{scanning ? "Stop" : "Start camera"}
                </Button>
              </div>
            </div>
            {scanning && <div className="mt-3"><QrScanner onCode={onCode} /></div>}
            <form className="mt-4 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (token.trim()) void verify({ token: token.trim() }); }}>
              <div className="relative flex-1">
                <Search className="absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" aria-hidden />
                <input value={token} onChange={(e) => setToken(e.target.value.toUpperCase())} placeholder="Or enter token, e.g. A107" aria-label="Token number" maxLength={10} className={`${inputClass} pl-9 font-semibold`} />
              </div>
              <Button type="submit" disabled={!token.trim()}>Find</Button>
            </form>
          </Card>

          {done && (
            <div role="status" className="flex animate-pop items-center gap-3 rounded-2xl bg-green-800 p-5 text-white">
              <CheckCircle2 className="h-8 w-8 shrink-0" aria-hidden />
              <div><p className="text-lg font-extrabold">Token {done} handed over</p><p className="text-sm text-green-100">Marked as collected. This code can&apos;t be used again.</p></div>
            </div>
          )}
          {failure && (
            <div role="alert" className="flex animate-pop items-start gap-3 rounded-2xl bg-red-700 p-5 text-white">
              <XCircle className="mt-0.5 h-7 w-7 shrink-0" aria-hidden />
              <div><p className="text-lg font-extrabold">Do not hand over</p><p className="text-sm text-red-50">{failure}</p></div>
            </div>
          )}

          {result && (
            <Card className="animate-rise overflow-hidden" >
              {result.wrongCanteen ? (
                <div className="flex items-start gap-3 bg-red-700 p-5 text-white">
                  <AlertTriangle className="mt-0.5 h-7 w-7 shrink-0" aria-hidden />
                  <div><p className="text-lg font-extrabold">Wrong canteen</p><p className="text-sm text-red-50">This order was placed at {result.wrongCanteen}. Please send the customer there.</p></div>
                </div>
              ) : (
                <>
                  <div className={`flex items-center justify-between gap-3 p-4 text-white ${result.canCollect ? "bg-green-800" : "bg-red-700"}`}>
                    <div><p className="text-xs font-semibold tracking-widest uppercase opacity-80">Token</p><p className="text-4xl font-extrabold tracking-tight">{result.order.token}</p></div>
                    <div className="text-right"><p className="font-bold">{result.order.customer?.name}</p><p className="text-sm opacity-90">{result.order.number}</p></div>
                  </div>
                  <div className="space-y-4 p-4">
                    <ul className="grid grid-cols-2 gap-2 text-sm">
                      {Object.entries(result.checks).map(([key, ok]) => (
                        <li key={key} className={`flex items-center gap-1.5 font-medium ${ok ? "text-green-900" : "text-red-800"}`}>
                          {ok ? <Check className="h-4 w-4 shrink-0" aria-hidden /> : <X className="h-4 w-4 shrink-0" aria-hidden />}{CHECK_LABELS[key]}
                        </li>
                      ))}
                    </ul>
                    <ul className="space-y-1.5 rounded-xl bg-slate-50 p-3 text-sm">
                      {result.order.lines.map((l: any, i: number) => (
                        <li key={i} className="flex items-start gap-2 font-medium"><span className="mt-0.5"><VegMark veg={l.isVeg} /></span>{l.qty} × {l.name}</li>
                      ))}
                    </ul>
                    <div className="flex items-center justify-between text-sm"><StatusBadge status={result.order.status} /><span className="font-semibold tabular-nums">{inr(result.order.total)} paid</span></div>
                    {result.canCollect ? (
                      <Button size="lg" variant="success" className="w-full" loading={busy} onClick={collect}><PackageCheck className="h-5 w-5" aria-hidden />Confirm handover</Button>
                    ) : (
                      <p className="rounded-xl bg-red-50 p-3 text-sm font-semibold text-red-800">
                        {!result.checks.notCollected ? `Already collected at ${clock(result.order.collectedAt)}. Do not hand over again.` : !result.checks.paid ? "Payment is not confirmed for this order." : "This order isn't ready yet. Please ask the customer to wait."}
                      </p>
                    )}
                    <Button variant="ghost" className="w-full" onClick={() => setResult(null)}>Close</Button>
                  </div>
                </>
              )}
            </Card>
          )}
        </div>

        <div className="space-y-5">
        <section aria-label="New orders">
          <h2 className="mb-3 font-bold text-navy-900">New orders <span className="text-slate-500">({incoming.length})</span></h2>
          {acceptError && <div className="mb-3"><ErrorNote>{acceptError}</ErrorNote></div>}
          {printed && (
            <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-navy-900 p-3 text-white">
              <p className="flex items-center gap-2 text-sm font-semibold"><Printer className="h-4 w-4 shrink-0" aria-hidden />Token {printed.token} accepted. Ticket sent to the printer.</p>
              <Button size="sm" variant="outline" onClick={() => printKitchenTicket(printed, data.canteen?.name ?? "", true)}>Print copy</Button>
            </div>
          )}
          {incoming.length === 0 ? (
            <Card><Empty icon={<BellRing className="h-10 w-10" />} title="No new orders" body="Paid orders appear here instantly." /></Card>
          ) : (
            <ul className="space-y-2">
              {incoming.map((o) => (
                <li key={o.id} className="animate-rise rounded-2xl border border-brand-400 bg-white p-3" data-new-token={o.token}>
                  <div className="flex items-center justify-between gap-3">
                    <span className="text-2xl font-extrabold tracking-tight text-navy-900">{o.token}</span>
                    <span className="text-xs text-slate-500">Ordered {clock(o.placedAt)} · pickup {clock(o.pickupAt)}</span>
                  </div>
                  <ul className="mt-2 space-y-1 text-sm">
                    {o.lines.map((l: any, i: number) => (
                      <li key={i}>
                        <span className="flex items-start gap-1.5 font-semibold text-slate-800"><span className="mt-0.5"><VegMark veg={l.isVeg} /></span>{l.qty} × {l.name}</span>
                        {l.options.length > 0 && <span className="block pl-5.5 text-xs text-slate-600">{l.options.map((x: any) => x.name).join(", ")}</span>}
                        {l.instructions && <span className="ml-5.5 inline-block rounded bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-900">{l.instructions}</span>}
                      </li>
                    ))}
                  </ul>
                  <Button variant="accent" className="mt-3 w-full" loading={acceptingId === o.id} onClick={() => accept(o.id)}><Printer className="h-4 w-4" aria-hidden />Accept and print ticket</Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-label="Ready for pickup">
          <h2 className="mb-3 font-bold text-navy-900">Ready for pickup <span className="text-slate-500">({ready.length})</span></h2>
          {ready.length === 0 ? (
            <Card><Empty icon={<PackageCheck className="h-10 w-10" />} title="No orders waiting" body="Orders appear here as soon as the kitchen marks them ready." /></Card>
          ) : (
            <ul className="space-y-2">
              {ready.map((o) => (
                <li key={o.id}>
                  <button type="button" onClick={() => void verify({ token: o.token })} className="flex w-full items-center gap-3 rounded-2xl border border-slate-200 bg-white p-3 text-left transition hover:border-navy-500">
                    <span className="text-2xl font-extrabold tracking-tight text-navy-900">{o.token}</span>
                    <span className="min-w-0 flex-1"><span className="block truncate text-sm font-semibold text-slate-800">{o.customer?.name}</span><span className="block truncate text-xs text-slate-500">{o.lines.map((l: any) => `${l.qty}× ${l.name}`).join(", ")}</span></span>
                    <span className="shrink-0 text-xs text-slate-500">Ready {clock(o.readyAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
        </div>
      </div>
    </div>
  );
}
