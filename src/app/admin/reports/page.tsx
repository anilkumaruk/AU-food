"use client";

import { ReportPanels } from "@/components/ReportPanels";
import { Card, ErrorNote, SampleDataNote, Spinner, Stat, StatusBadge } from "@/components/ui";
import { inr, shortDate, useData } from "@/lib/client";

export default function AdminReports() {
  const { data, error } = useData("/api/admin/reports", "admin");
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner label="Crunching the numbers" />;
  const t = data.totals;
  return (
    <div className="space-y-5">
      <h1 className="text-xl font-extrabold text-navy-900">Reports</h1>
      <SampleDataNote />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat tone="accent" label="Total food sales" value={inr(t.revenue)} hint="All yours. AU Food takes no commission" />
        <Stat label="Total orders" value={t.orders.toLocaleString("en-IN")} />
        <Stat label="Average order" value={inr(t.avgOrder)} />
        <Stat label="Cancelled or rejected" value={t.cancelled} />
      </div>
      <ReportPanels report={data} />
      <div className="grid gap-4 lg:grid-cols-2">
        <Card className="p-5">
          <h2 className="mb-1 font-bold text-navy-900">Convenience fee records</h2>
          <p className="mb-3 text-sm text-slate-600">Paid by customers to AU Food on top of your menu price.</p>
          <table className="w-full text-sm">
            <thead><tr className="text-left text-xs text-slate-500"><th className="pb-2 font-medium">Month</th><th className="pb-2 text-right font-medium">Orders</th><th className="pb-2 text-right font-medium">Fees</th></tr></thead>
            <tbody>{data.monthly.map((m: any) => <tr key={m.label} className="border-t border-slate-100"><td className="py-2 font-medium">{m.label}</td><td className="py-2 text-right tabular-nums">{m.orders.toLocaleString("en-IN")}</td><td className="py-2 text-right font-medium tabular-nums">{inr(m.fees)}</td></tr>)}</tbody>
          </table>
        </Card>
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-navy-900">Recent cancelled orders</h2>
          {data.cancelledOrders.length === 0 ? <p className="text-sm text-slate-500">None. Nice work.</p> : (
            <ul className="max-h-72 divide-y divide-slate-100 overflow-y-auto">
              {data.cancelledOrders.map((o: any) => (
                <li key={o.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                  <div className="min-w-0"><p className="font-semibold text-slate-800">{o.token} · {inr(o.total)}</p><p className="truncate text-xs text-slate-500">{shortDate(o.at)}{o.reason ? ` · ${o.reason}` : ""}</p></div>
                  <StatusBadge status={o.status} />
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
