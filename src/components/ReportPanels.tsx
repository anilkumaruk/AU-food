"use client";

import { useState } from "react";
import { inr } from "@/lib/client";
import { BarChart, Card } from "./ui";

/** Sales, popular items and peak hours. Shared by the canteen admin and super admin dashboards. */
export function ReportPanels({ report, feeMode }: { report: any; feeMode?: boolean }) {
  const [range, setRange] = useState<"daily" | "weekly" | "monthly">("daily");
  const series = report[range] as { label: string; revenue: number; orders: number; fees: number }[];
  const topQty = report.popular[0]?.qty ?? 1;
  const metric = feeMode ? "fees" : "revenue";
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <Card className="p-5 lg:col-span-2">
        <div className="mb-3 flex justify-end">
          <div role="group" aria-label="Sales period" className="inline-flex rounded-xl bg-slate-100 p-1">
            {(["daily", "weekly", "monthly"] as const).map((r) => (
              <button key={r} type="button" aria-pressed={range === r} onClick={() => setRange(r)} className={`rounded-lg px-3 py-1.5 text-xs font-semibold capitalize transition ${range === r ? "bg-white text-navy-900 shadow-sm" : "text-slate-600 hover:text-navy-900"}`}>{r}</button>
            ))}
          </div>
        </div>
        <BarChart
          title={`${feeMode ? "Convenience fees collected" : "Food sales"} (${range === "daily" ? "last 14 days" : range === "weekly" ? "weeks starting" : "by month"})`}
          data={series.map((d) => ({ label: d.label, value: d[metric], detail: `${d.orders} orders` }))}
          format={inr}
          height={220}
        />
      </Card>
      <Card className="p-5">
        <BarChart title="Orders by hour of day (all time)" data={report.peakHours.map((h: any) => ({ label: h.label, value: h.orders }))} format={(n) => `${n.toLocaleString("en-IN")} orders`} />
      </Card>
      <Card className="p-5">
        <h3 className="mb-3 text-sm font-semibold text-navy-900">Most popular items</h3>
        <ul className="space-y-2.5">
          {report.popular.slice(0, 6).map((p: any) => (
            <li key={p.name} className="flex items-center gap-3">
              <img src={p.image} alt="" className="h-9 w-9 rounded-lg object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-2 text-sm"><span className="truncate font-medium text-slate-800">{p.name}</span><span className="shrink-0 tabular-nums text-slate-500">{p.qty.toLocaleString("en-IN")} sold</span></div>
                <div className="mt-1 h-1.5 rounded-full bg-slate-100"><div className="h-full rounded-full bg-navy-800" style={{ width: `${(p.qty / topQty) * 100}%` }} /></div>
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
