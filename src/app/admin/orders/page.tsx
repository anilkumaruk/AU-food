"use client";

import { useState } from "react";
import { AdminOrderList } from "@/components/AdminOrders";
import { ErrorNote, Spinner } from "@/components/ui";
import { useData } from "@/lib/client";

const TABS: { label: string; statuses?: string[] }[] = [
  { label: "All" },
  { label: "New", statuses: ["placed"] },
  { label: "In kitchen", statuses: ["accepted", "preparing"] },
  { label: "Ready", statuses: ["ready"] },
  { label: "Completed", statuses: ["collected"] },
  { label: "Cancelled", statuses: ["rejected", "cancelled", "refund_pending", "refunded"] },
];

export default function AdminOrders() {
  const { data, error, reload } = useData("/api/staff/orders", "admin");
  const [tab, setTab] = useState(0);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  const count = (t: (typeof TABS)[number]) => (t.statuses ? data.orders.filter((o: any) => t.statuses?.includes(o.status)).length : data.orders.length);
  return (
    <div>
      <h1 className="mb-3 text-xl font-extrabold text-navy-900">Today&apos;s orders</h1>
      <div role="group" aria-label="Filter orders" className="no-scrollbar mb-4 flex gap-2 overflow-x-auto">
        {TABS.map((t, i) => (
          <button key={t.label} type="button" aria-pressed={tab === i} onClick={() => setTab(i)} className={`h-9 shrink-0 rounded-full border px-3.5 text-sm font-medium ${tab === i ? "border-navy-900 bg-navy-900 text-white" : "border-slate-200 bg-white text-slate-700"}`}>{t.label} <span className="tabular-nums opacity-70">{count(t)}</span></button>
        ))}
      </div>
      <AdminOrderList orders={data.orders} reload={reload} defaultPrep={data.canteen?.prepMinutes ?? 10} filter={TABS[tab].statuses} />
    </div>
  );
}
