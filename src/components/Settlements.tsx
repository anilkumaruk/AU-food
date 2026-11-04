"use client";

import { useEffect, useState } from "react";
import { Download, IndianRupee, Trash2 } from "lucide-react";
import { Button, Card, ErrorNote, Field, Modal, SampleDataNote, Spinner, Stat, inputClass } from "@/components/ui";
import { api, dateTime, inr, useData } from "@/lib/client";

type Cycle = "month" | "week";

const STATUS: Record<string, { label: string; className: string }> = {
  settled: { label: "Settled", className: "bg-green-100 text-green-900" },
  part_paid: { label: "Part paid", className: "bg-amber-100 text-amber-900" },
  due: { label: "Due", className: "bg-red-100 text-red-900" },
  in_progress: { label: "Month in progress", className: "bg-slate-100 text-slate-700" },
  nothing_due: { label: "Nothing due", className: "bg-slate-100 text-slate-700" },
};

function StatusPill({ status }: { status?: string }) {
  const s = status ? STATUS[status] : undefined;
  return s ? <span className={`inline-flex whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.className}`}>{s.label}</span> : null;
}

function downloadCsv(filename: string, rows: (string | number | boolean | null | undefined)[][]) {
  const cell = (v: unknown) => {
    const text = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  const blob = new Blob([`﻿${rows.map((r) => r.map(cell).join(",")).join("\r\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = Object.assign(document.createElement("a"), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

/**
 * Settlement between canteens and AU Food. Super admin sees every canteen and records payments;
 * a canteen admin sees the same numbers for its own canteen.
 */
export function SettlementReport({ mode }: { mode: "super" | "admin" }) {
  const [cycle, setCycle] = useState<Cycle>("month");
  const endpoint = mode === "super" ? "/api/super/settlements" : "/api/admin/settlements";
  const { data, error, reload } = useData(`${endpoint}?cycle=${cycle}`, mode);
  const [selected, setSelected] = useState<string | null>(null);
  const [paying, setPaying] = useState<any>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => setSelected(null), [cycle]);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner label="Preparing settlement report" />;

  const periods: any[] = data.periods;
  const current = periods[0];
  const period = periods.find((p) => p.key === selected) ?? (mode === "super" ? periods.find((p) => p.ended) ?? current : current);
  const monthly = cycle === "month";

  const downloadOrders = async (canteenId: string, canteenName: string, p: any) => {
    setActionError(null);
    try {
      const { orders } = await api(`${endpoint}?cycle=${cycle}&period=${p.key}${mode === "super" ? `&canteen=${canteenId}` : ""}`);
      downloadCsv(`au-food-orders-${slug(canteenName)}-${p.key}.csv`, [
        ["Order", "Date", "Token", "Status", "Platform fee charged", "Food sales (₹)", "Platform fee (₹)", "Order total (₹)", "Paytm TXNID", "UPI reference"],
        ...orders.map((o: any) => [o.number, o.date, o.token, o.status, o.counted ? "Yes" : "No (refunded or cancelled)", o.foodSales, o.fee, o.total, o.paytmTxnId, o.utr]),
      ]);
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  const downloadSummary = () => {
    const head = ["Period", "From", "To", "Canteen", "Successful orders", "Food sales to canteen (₹)", "Platform fees to AU Food (₹)", "Total collected (₹)", "Refunded orders", "Refunded amount (₹)"];
    const rows = periods.flatMap((p) => p.rows.map((r: any) => [p.label, p.from, p.to, r.canteen, r.orders, r.foodSales, r.fees, r.collected, r.refundedOrders, r.refundedAmount, ...(monthly ? [r.paid, r.balance, STATUS[r.status]?.label] : [])]));
    downloadCsv(`au-food-settlement-${mode === "admin" ? `${slug(periods[0]?.rows[0]?.canteen ?? "canteen")}-` : ""}${cycle}ly.csv`, [[...head, ...(monthly ? ["Paid to AU Food (₹)", "Balance due (₹)", "Status"] : [])], ...rows]);
  };

  const removeRecord = async (id: string) => {
    setActionError(null);
    try {
      await api("/api/super/settlements", { body: { op: "remove", settlementId: id } });
      reload();
    } catch (e) {
      setActionError((e as Error).message);
    }
  };

  const own = mode === "admin" ? data.outstanding[0] : null;
  const head = ["Orders", "Food sales", "Platform fees", "Total collected", "Refunded", ...(monthly ? ["Paid", "Balance", "Status"] : []), ""];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold text-navy-900">Settlement report</h1>
          <p className="mt-1 max-w-2xl text-sm text-slate-600">
            {mode === "super"
              ? "Students pay each canteen through its own Paytm account. Each canteen keeps its food sales and pays AU Food the ₹5 platform fee on every successful order, once a month."
              : "Students pay you directly through your Paytm account. You keep all food sales and pay AU Food the platform fee on each successful order, once a month. Refunded and cancelled orders carry no fee."}
          </p>
        </div>
        <div className="flex gap-2">
          <div role="group" aria-label="Report period" className="flex rounded-xl border border-slate-300 bg-white p-0.5">
            {(["month", "week"] as Cycle[]).map((c) => (
              <button key={c} type="button" aria-pressed={cycle === c} onClick={() => setCycle(c)} className={`h-9 rounded-lg px-3 text-sm font-semibold ${cycle === c ? "bg-navy-900 text-white" : "text-slate-600 hover:text-navy-900"}`}>{c === "month" ? "Monthly" : "Weekly"}</button>
            ))}
          </div>
          <Button variant="outline" onClick={downloadSummary}><Download className="h-4 w-4" aria-hidden />CSV</Button>
        </div>
      </div>
      <SampleDataNote />

      <section aria-label="Settlement totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="accent" label={mode === "super" ? "Owed to AU Food (finished months)" : "You owe AU Food"} value={inr(mode === "super" ? data.outstandingTotal : own?.amount ?? 0)} hint={mode === "super" ? `${data.outstanding.filter((o: any) => o.amount > 0).length} canteen(s) with a balance` : "For finished months"} />
        <Stat label={`Platform fees, ${monthly ? "this month" : "this week"}`} value={inr(current?.totals.fees ?? 0)} hint="So far" />
        <Stat label={`${mode === "super" ? "Canteen food sales" : "Your food sales"}, ${monthly ? "this month" : "this week"}`} value={inr(current?.totals.foodSales ?? 0)} />
        <Stat label={`Successful orders, ${monthly ? "this month" : "this week"}`} value={(current?.totals.orders ?? 0).toLocaleString("en-IN")} />
      </section>

      {actionError && <ErrorNote>{actionError}</ErrorNote>}
      {!monthly && <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">Weeks run Monday to Sunday. Settlement is done monthly; use weekly figures to check numbers along the way.</p>}

      {mode === "super" ? (
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-4">
            <div>
              <h2 className="font-bold text-navy-900">{period.label}</h2>
              <p className="text-xs text-slate-500">{period.from} to {period.to}{period.ended ? "" : " · in progress"}</p>
            </div>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              {monthly ? "Month" : "Week"}
              <select value={period.key} onChange={(e) => setSelected(e.target.value)} className={`${inputClass} h-10 w-auto`}>
                {periods.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
              </select>
            </label>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th scope="col" className="px-4 py-2.5 font-medium">Canteen</th>{head.map((h, i) => <th key={i} scope="col" className={`px-4 py-2.5 font-medium ${i < 7 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {period.rows.map((r: any) => (
                  <tr key={r.canteenId} data-canteen={r.canteen}>
                    <td className="px-4 py-2.5 font-semibold text-navy-900">{r.canteen}</td>
                    <Figures r={r} monthly={monthly} />
                    <td className="px-4 py-2.5">
                      <div className="flex justify-end gap-1">
                        {monthly && period.ended && r.balance > 0 && <Button size="sm" onClick={() => setPaying({ ...r, month: period.key, label: period.label })}><IndianRupee className="h-3.5 w-3.5" aria-hidden />Record payment</Button>}
                        <Button size="sm" variant="ghost" aria-label={`Download ${r.canteen} orders for ${period.label}`} onClick={() => downloadOrders(r.canteenId, r.canteen, period)}><Download className="h-4 w-4" aria-hidden />Orders</Button>
                      </div>
                    </td>
                  </tr>
                ))}
                <tr className="bg-slate-50 font-bold text-navy-900">
                  <td className="px-4 py-2.5">All canteens</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{period.totals.orders.toLocaleString("en-IN")}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(period.totals.foodSales)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(period.totals.fees)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{inr(period.totals.collected)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{period.totals.refundedOrders}</td>
                  {monthly && <><td className="px-4 py-2.5 text-right tabular-nums">{inr(period.totals.paid)}</td><td className="px-4 py-2.5 text-right tabular-nums">{inr(period.totals.balance)}</td><td /></>}
                  <td />
                </tr>
              </tbody>
            </table>
          </div>
          {monthly && <PaymentRecords rows={period.rows} onRemove={removeRecord} />}
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500"><th scope="col" className="px-4 py-2.5 font-medium">{monthly ? "Month" : "Week"}</th>{head.map((h, i) => <th key={i} scope="col" className={`px-4 py-2.5 font-medium ${i < 7 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
              <tbody className="divide-y divide-slate-100">
                {periods.map((p) => {
                  const r = p.rows[0];
                  return (
                    <tr key={p.key} data-period={p.key}>
                      <td className="px-4 py-2.5 font-semibold whitespace-nowrap text-navy-900">{p.label}</td>
                      <Figures r={r} monthly={monthly} />
                      <td className="px-4 py-2.5 text-right"><Button size="sm" variant="ghost" aria-label={`Download orders for ${p.label}`} onClick={() => downloadOrders(r.canteenId, r.canteen, p)}><Download className="h-4 w-4" aria-hidden />Orders</Button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {monthly && <PaymentRecords rows={periods.flatMap((p) => p.rows.map((r: any) => ({ ...r, canteen: p.label })))} />}
        </Card>
      )}

      <p className="text-xs text-slate-500">
        Food sales are what the canteen keeps. Platform fees are what the canteen pays AU Food. Total collected is what students paid the canteen through Paytm for these orders. Refunded orders were paid back in full, fee included, so no fee is due on them. Use <strong>Orders</strong> to download every order behind a row, with its Paytm transaction ID and UPI reference.
      </p>

      {paying && <RecordPayment row={paying} onClose={() => setPaying(null)} onDone={() => { setPaying(null); reload(); }} />}
    </div>
  );
}

function Figures({ r, monthly }: { r: any; monthly: boolean }) {
  return (
    <>
      <td className="px-4 py-2.5 text-right tabular-nums">{r.orders.toLocaleString("en-IN")}</td>
      <td className="px-4 py-2.5 text-right tabular-nums">{inr(r.foodSales)}</td>
      <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{inr(r.fees)}</td>
      <td className="px-4 py-2.5 text-right tabular-nums">{inr(r.collected)}</td>
      <td className="px-4 py-2.5 text-right tabular-nums" title={r.refundedOrders ? `${inr(r.refundedAmount)} refunded` : undefined}>{r.refundedOrders}</td>
      {monthly && (
        <>
          <td className="px-4 py-2.5 text-right tabular-nums">{inr(r.paid)}</td>
          <td className={`px-4 py-2.5 text-right font-semibold tabular-nums ${r.balance > 0 && r.status !== "in_progress" ? "text-red-800" : ""}`}>{inr(r.balance)}</td>
          <td className="px-4 py-2.5"><StatusPill status={r.status} /></td>
        </>
      )}
    </>
  );
}

function PaymentRecords({ rows, onRemove }: { rows: any[]; onRemove?: (id: string) => void }) {
  const records = rows.flatMap((r) => (r.records ?? []).map((rec: any) => ({ ...rec, canteen: r.canteen })));
  if (records.length === 0) return null;
  return (
    <div className="border-t border-slate-200 p-4">
      <h3 className="mb-2 text-sm font-bold text-navy-900">Payments received by AU Food</h3>
      <ul className="divide-y divide-slate-100 text-sm">
        {records.map((rec) => (
          <li key={rec.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><span className="font-semibold">{rec.canteen}</span> · {inr(rec.amount)} · <span className="font-mono text-xs">{rec.reference}</span></span>
            <span className="flex items-center gap-2 text-xs text-slate-500">
              {dateTime(rec.settledAt)} · {rec.recordedBy}
              {onRemove && <button type="button" onClick={() => onRemove(rec.id)} aria-label={`Remove payment ${rec.reference}`} className="grid h-9 w-9 place-items-center rounded-lg hover:bg-red-50"><Trash2 className="h-4 w-4 text-red-700" aria-hidden /></button>}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function RecordPayment({ row, onClose, onDone }: { row: any; onClose: () => void; onDone: () => void }) {
  const [amount, setAmount] = useState(String(row.balance));
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api("/api/super/settlements", { body: { op: "record", canteenId: row.canteenId, month: row.month, amount: Number(amount), reference } });
      onDone();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal open onClose={onClose} title={`Payment from ${row.canteen}`}>
      <form onSubmit={submit} className="space-y-3">
        <p className="text-sm text-slate-600">{row.label}: {row.orders.toLocaleString("en-IN")} orders, {inr(row.fees)} in platform fees, {inr(row.balance)} still due.</p>
        <Field label="Amount received (₹)"><input type="number" min={1} max={row.balance} step={1} value={amount} onChange={(e) => setAmount(e.target.value)} className={inputClass} /></Field>
        <Field label="UPI or bank reference" hint="So the payment can be traced later."><input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={80} className={inputClass} /></Field>
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button type="submit" className="w-full" loading={busy}>Record payment</Button>
      </form>
    </Modal>
  );
}
