"use client";

import Link from "next/link";
import { PauseCircle, PlayCircle } from "lucide-react";
import { AdminOrderList } from "@/components/AdminOrders";
import { PaymentChecks } from "@/components/PaymentChecks";
import { Button, Card, ErrorNote, Spinner, Stat } from "@/components/ui";
import { api, inr, useData } from "@/lib/client";

export default function AdminDashboard() {
  const { data, error, reload } = useData("/api/staff/orders", "admin");
  const { data: report } = useData("/api/admin/reports", "admin");

  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner label="Loading today's numbers" />;
  const s = data.summary;
  const paused = data.canteen?.paused;

  return (
    <div className="space-y-5">
      <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 ${paused ? "bg-amber-100" : "bg-white"}`}>
        <div>
          <p className="font-bold text-navy-900">{paused ? "New orders are paused" : "Accepting orders"}</p>
          <p className="text-sm text-slate-600">{paused ? "Customers can browse but can't check out. Orders in progress aren't affected." : "Kitchen overloaded? Pause new orders with one tap."}</p>
        </div>
        <Button variant={paused ? "success" : "outline"} onClick={async () => { await api("/api/admin/canteen", { method: "PATCH", body: { paused: !paused } }); reload(); }}>
          {paused ? <PlayCircle className="h-4 w-4" aria-hidden /> : <PauseCircle className="h-4 w-4" aria-hidden />}{paused ? "Resume orders" : "Pause new orders"}
        </Button>
      </div>

      <PaymentChecks items={data.toVerify ?? []} onDone={reload} />

      <section aria-label="Today" className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat tone="accent" label="Today's revenue" value={inr(s.revenue)} hint={`${s.itemsSold} items sold`} />
        <Stat label="Today's orders" value={s.orders} />
        <Stat label="Pending" value={s.pending} />
        <Stat label="Preparing" value={s.preparing} />
        <Stat label="Ready" value={s.ready} />
        <Stat label="Completed" value={s.completed} />
        <Stat label="Items sold" value={s.itemsSold} />
        <Stat label="Avg. order (all time)" value={report ? inr(report.totals.avgOrder) : "—"} />
      </section>

      <section>
        <div className="mb-3 flex items-center justify-between"><h2 className="font-bold text-navy-900">Needs action</h2><Link href="/admin/orders" className="text-sm font-semibold text-brand-700">All orders</Link></div>
        <AdminOrderList orders={data.orders} reload={reload} defaultPrep={data.canteen?.prepMinutes ?? 10} filter={["placed", "accepted"]} />
      </section>

      {report && (
        <Card className="p-5">
          <h2 className="mb-3 font-bold text-navy-900">Popular items</h2>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {report.popular.slice(0, 4).map((p: any) => (
              <div key={p.name} className="flex items-center gap-3"><img src={p.image} alt="" className="h-11 w-11 rounded-xl object-cover" /><div className="min-w-0"><p className="truncate text-sm font-semibold text-slate-800">{p.name}</p><p className="text-xs text-slate-500">{p.qty.toLocaleString("en-IN")} sold</p></div></div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
