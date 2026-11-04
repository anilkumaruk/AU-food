"use client";

import { useState } from "react";
import { Activity, Building2, CreditCard, HandCoins, LayoutDashboard, MessageSquareWarning, Receipt, RotateCcw, Settings, Users, Zap } from "lucide-react";
import { PaymentChecks } from "@/components/PaymentChecks";
import { ReportPanels } from "@/components/ReportPanels";
import { SettlementReport } from "@/components/Settlements";
import { StaffHeader } from "@/components/StaffHeader";
import { Button, Card, Empty, ErrorNote, Field, Modal, SampleDataNote, Spinner, Stat, StatusBadge, Toggle, inputClass } from "@/components/ui";
import { api, dateTime, inr, useData } from "@/lib/client";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "canteens", label: "Canteens", icon: Building2 },
  { id: "users", label: "Users", icon: Users },
  { id: "orders", label: "Orders", icon: Receipt },
  { id: "payments", label: "Payments", icon: CreditCard },
  { id: "settlements", label: "Settlements", icon: HandCoins },
  { id: "refunds", label: "Refunds", icon: RotateCcw },
  { id: "complaints", label: "Complaints", icon: MessageSquareWarning },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "logs", label: "Activity", icon: Activity },
];

export default function SuperAdmin() {
  const [tab, setTab] = useState("overview");
  return (
    <div className="min-h-dvh bg-canvas">
      <StaffHeader surface="super" title="Super Admin" subtitle="All canteens, one platform" />
      <nav aria-label="Super admin" className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="no-scrollbar mx-auto flex max-w-7xl gap-1 overflow-x-auto px-2">
          {TABS.map(({ id, label, icon: Icon }) => (
            <button key={id} type="button" aria-current={tab === id ? "page" : undefined} onClick={() => setTab(id)} className={`flex h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-semibold ${tab === id ? "border-brand-500 text-navy-900" : "border-transparent text-slate-500 hover:text-navy-900"}`}>
              <Icon className="h-4 w-4" aria-hidden />{label}
            </button>
          ))}
        </div>
      </nav>
      <main className="mx-auto max-w-7xl p-4">
        {tab === "overview" && <Overview />}
        {tab === "canteens" && <Canteens />}
        {tab === "users" && <UsersTab />}
        {tab === "orders" && <Orders />}
        {tab === "payments" && <Payments />}
        {tab === "settlements" && <SettlementReport mode="super" />}
        {tab === "refunds" && <Refunds />}
        {tab === "complaints" && <Complaints />}
        {tab === "settings" && <SettingsTab />}
        {tab === "logs" && <Logs />}
      </main>
    </div>
  );
}

function useSection(section: string) {
  return useData(`/api/super/${section}`, "super");
}

function Table({ head, children, align }: { head: string[]; children: React.ReactNode; align?: Record<number, "right"> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead><tr className="border-b border-slate-200 text-left text-xs text-slate-500">{head.map((h, i) => <th key={h} scope="col" className={`px-4 py-2.5 font-medium ${align?.[i] === "right" ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
        <tbody className="divide-y divide-slate-100">{children}</tbody>
      </table>
    </div>
  );
}

function Overview() {
  const { data, error } = useSection("overview");
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner label="Loading the platform" />;
  const { today, report, canteens, users } = data;
  return (
    <div className="space-y-5">
      <SampleDataNote />
      <section aria-label="Platform totals" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="accent" label="Platform revenue (₹5 fees)" value={inr(report.totals.fees)} hint={`${inr(today.fees)} today`} />
        <Stat label="Canteen food sales" value={inr(report.totals.revenue)} hint={`${inr(today.revenue)} today`} />
        <Stat label="Successful orders" value={report.totals.orders.toLocaleString("en-IN")} hint={`${today.orders} today`} />
        <Stat label="Registered users" value={users.students + users.faculty} hint={`${users.students} students · ${users.faculty} faculty · ${users.staff} staff`} />
      </section>
      {(data.pendingRefunds > 0 || data.openComplaints > 0) && (
        <p role="status" className="rounded-xl bg-amber-100 px-4 py-3 text-sm font-medium text-amber-900">Needs attention: {data.pendingRefunds} pending refund{data.pendingRefunds === 1 ? "" : "s"} and {data.openComplaints} open complaint{data.openComplaints === 1 ? "" : "s"}.</p>
      )}
      <Card>
        <h2 className="px-4 pt-4 pb-2 font-bold text-navy-900">Canteens today</h2>
        <Table head={["Canteen", "Status", "Orders", "In kitchen", "Ready", "Food sales", "Fees"]} align={{ 2: "right", 3: "right", 4: "right", 5: "right", 6: "right" }}>
          {canteens.map((c: any) => (
            <tr key={c.id}>
              <td className="px-4 py-2.5 font-semibold text-navy-900">{c.name}</td>
              <td className="px-4 py-2.5 capitalize">{c.state}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{c.today.orders}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{c.today.pending + c.today.preparing}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{c.today.ready}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{inr(c.today.revenue)}</td>
              <td className="px-4 py-2.5 text-right font-medium tabular-nums">{inr(c.today.fees)}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <ReportPanels report={report} feeMode />
    </div>
  );
}

function Canteens() {
  const { data, error, reload } = useSection("canteens");
  const [target, setTarget] = useState<any>(null);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  const set = async (canteenId: string, suspended: boolean) => {
    await api("/api/super/canteens", { body: { canteenId, suspended } });
    setTarget(null);
    reload();
  };
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {data.canteens.map((c: any) => (
        <Card key={c.id} className="overflow-hidden">
          <img src={c.image} alt="" className={`h-28 w-full object-cover ${c.suspended ? "grayscale" : ""}`} />
          <div className="p-4">
            <div className="flex items-center justify-between gap-2"><h3 className="font-bold text-navy-900">{c.name}</h3><span className="text-xs font-semibold capitalize text-slate-600">{c.state}</span></div>
            <p className="text-sm text-slate-500">{c.availableItems} items · {c.openTime}–{c.closeTime}</p>
            <p className="truncate font-mono text-sm text-slate-600">Paytm MID: {c.paytmMid ?? "not connected"}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {c.suspended ? <Button size="sm" variant="success" onClick={() => set(c.id, false)}>Activate</Button> : <Button size="sm" variant="outline" onClick={() => setTarget(c)}>Suspend</Button>}
              <a href={`/display/${c.slug}`} target="_blank" rel="noopener"><Button size="sm" variant="ghost">Token display</Button></a>
            </div>
          </div>
        </Card>
      ))}
      <Modal open={Boolean(target)} onClose={() => setTarget(null)} title={`Suspend ${target?.name}?`}>
        <p className="text-sm text-slate-600">It disappears for customers and stops taking orders until you reactivate it. Orders in progress can still be completed.</p>
        <div className="mt-5 grid grid-cols-2 gap-3"><Button variant="outline" onClick={() => setTarget(null)}>Keep active</Button><Button variant="danger" onClick={() => set(target.id, true)}>Suspend</Button></div>
      </Modal>
    </div>
  );
}

const ROLE_LABEL: Record<string, string> = { student: "Student", faculty: "Faculty", canteen_admin: "Canteen admin", kitchen: "Kitchen", counter: "Counter", super_admin: "Super admin" };

function UsersTab() {
  const [role, setRole] = useState("");
  const { data, error, reload } = useData(`/api/super/users${role ? `?role=${role}` : ""}`, "super");
  const [adding, setAdding] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Filter by role" value={role} onChange={(e) => setRole(e.target.value)} className={`${inputClass} !w-auto`}>
          <option value="">All roles</option>
          {Object.entries(ROLE_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <Button variant="accent" className="ml-auto" onClick={() => setAdding(true)}>Add account</Button>
      </div>
      {actionError && <ErrorNote>{actionError}</ErrorNote>}
      <Card>
        <Table head={["Name", "Email", "Role", "Canteen", "Active"]}>
          {data.users.map((u: any) => (
            <tr key={u.id}>
              <td className="px-4 py-2.5 font-medium text-slate-800">{u.name}</td>
              <td className="px-4 py-2.5 text-slate-600">{u.email}</td>
              <td className="px-4 py-2.5">{ROLE_LABEL[u.role]}</td>
              <td className="px-4 py-2.5 text-slate-600">{u.canteen ?? "—"}</td>
              <td className="px-4 py-2.5">
                {u.role === "super_admin" ? <span className="text-xs text-slate-500">Protected</span> : <Toggle label={`${u.name} active`} checked={u.active} onChange={async (active) => {
                  setActionError(null);
                  try { await api("/api/super/users", { body: { op: "status", userId: u.id, active } }); } catch (e) { setActionError((e as Error).message); }
                  reload();
                }} />}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
      {adding && <AddUser canteens={data.canteens} onClose={() => setAdding(false)} onDone={() => { setAdding(false); reload(); }} />}
    </div>
  );
}

function AddUser({ canteens, onClose, onDone }: { canteens: any[]; onClose: () => void; onDone: () => void }) {
  const [form, setForm] = useState({ name: "", email: "", password: "", role: "canteen_admin", canteenId: canteens[0]?.id });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const staff = ["canteen_admin", "kitchen", "counter"].includes(form.role);
  return (
    <Modal open onClose={onClose} title="Add an account">
      <div className="space-y-3">
        <Field label="Full name"><input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputClass} /></Field>
        <Field label="Email"><input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className={inputClass} /></Field>
        <Field label="Temporary password" hint="At least 8 characters"><input type="password" autoComplete="new-password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} className={inputClass} /></Field>
        <Field label="Role"><select value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} className={inputClass}>{Object.entries(ROLE_LABEL).filter(([k]) => k !== "super_admin").map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></Field>
        {staff && <Field label="Canteen"><select value={form.canteenId} onChange={(e) => setForm({ ...form, canteenId: e.target.value })} className={inputClass}>{canteens.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></Field>}
        {error && <ErrorNote>{error}</ErrorNote>}
        <Button size="lg" className="w-full" loading={busy} onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await api("/api/super/users", { body: { op: "create", ...form, canteenId: staff ? form.canteenId : undefined } });
            onDone();
          } catch (e) {
            setError((e as Error).message);
            setBusy(false);
          }
        }}>Create account</Button>
      </div>
    </Modal>
  );
}

function Orders() {
  const [status, setStatus] = useState("");
  const [canteen, setCanteen] = useState("");
  const params = new URLSearchParams();
  if (status) params.set("status", status);
  if (canteen) params.set("canteen", canteen);
  const { data, error } = useData(`/api/super/orders?${params}`, "super");
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Filter by canteen" value={canteen} onChange={(e) => setCanteen(e.target.value)} className={`${inputClass} !w-auto`}><option value="">All canteens</option>{data.canteens.map((c: any) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className={`${inputClass} !w-auto`}>
          <option value="">All statuses</option>
          {["placed", "accepted", "preparing", "ready", "collected", "cancelled", "refund_pending", "refunded"].map((s) => <option key={s} value={s}>{s.replace("_", " ")}</option>)}
        </select>
        <span className="text-sm text-slate-500">Latest {data.orders.length} of {data.total.toLocaleString("en-IN")}</span>
      </div>
      <Card>
        <Table head={["Order", "Token", "Canteen", "Customer", "Status", "Total", "Placed"]} align={{ 5: "right" }}>
          {data.orders.map((o: any) => (
            <tr key={o.id}>
              <td className="px-4 py-2.5 font-mono text-xs">{o.number}</td>
              <td className="px-4 py-2.5 font-bold text-navy-900">{o.token ?? "—"}</td>
              <td className="px-4 py-2.5">{o.canteen?.name}</td>
              <td className="px-4 py-2.5 text-slate-600">{o.customerName}</td>
              <td className="px-4 py-2.5"><StatusBadge status={o.status} /></td>
              <td className="px-4 py-2.5 text-right tabular-nums">{inr(o.total)}</td>
              <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{dateTime(o.createdAt)}</td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

function Payments() {
  const { data, error, reload } = useSection("payments");
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  const s = data.summary;
  const tone: Record<string, string> = { captured: "text-green-800", failed: "text-red-800", refunded: "text-slate-600", created: "text-amber-900", submitted: "text-amber-900" };
  return (
    <div className="space-y-4">
      {data.provider === "upi" && <p className="rounded-xl bg-slate-100 px-4 py-3 text-sm text-slate-700">Direct UPI: students pay <span className="font-mono font-semibold">{data.upiId}</span> with no gateway fees. Confirm each payment below once you see it in the UPI app.</p>}
      <PaymentChecks items={data.toVerify ?? []} onDone={reload} showCanteen />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat tone="accent" label="₹5 fees collected" value={inr(s.fees)} />
        <Stat label="Captured payments" value={inr(s.captured)} />
        <Stat label="Refunded" value={inr(s.refunded)} />
        <Stat label="Failed attempts" value={s.failed} />
      </div>
      <Card>
        <Table head={["UPI reference", "Paytm order", "Paytm TXNID", "Canteen", "Status", "Food", "Fee", "Time"]} align={{ 5: "right", 6: "right" }}>
          {data.payments.map((p: any) => (
            <tr key={p.id}>
              <td className="max-w-40 truncate px-4 py-2.5 font-mono text-xs">{p.utr ?? "—"}</td>
              <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{p.gatewayOrderId}</td>
              <td className="max-w-40 truncate px-4 py-2.5 font-mono text-xs">{p.gatewayPaymentId ?? "—"}</td>
              <td className="px-4 py-2.5">{p.canteen}</td>
              <td className={`px-4 py-2.5 font-semibold capitalize ${tone[p.status]}`} title={p.failureReason}>{p.status === "created" ? "waiting" : p.status === "submitted" ? "to check" : p.status}{p.amountMismatch ? " · amount mismatch" : ""}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{inr(p.subtotal ?? 0)}</td>
              <td className="px-4 py-2.5 text-right tabular-nums">{inr(p.fee ?? 0)}</td>
              <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{dateTime(p.createdAt)}</td>
            </tr>
          ))}
        </Table>
      </Card>
      <Card className="p-4">
        <h2 className="font-bold text-navy-900">Paytm log <span className="text-sm font-normal text-slate-500">· {data.env} · keys, signatures and tokens masked</span></h2>
        <ul className="mt-3 max-h-[28rem] space-y-1 overflow-y-auto text-xs">
          {data.logs.map((l: any) => (
            <li key={l.id} className="rounded-lg bg-slate-50 p-2">
              <details>
                <summary className="flex cursor-pointer flex-wrap gap-x-3 gap-y-0.5">
                  <span className="text-slate-500">{dateTime(l.at)}</span>
                  <span className={`font-semibold ${l.ok ? "text-navy-900" : "text-red-800"}`}>{l.direction === "out" ? "→" : "←"} {l.kind}</span>
                  <span className="font-mono">{l.gatewayOrderId ?? "—"}</span>
                  <span>{l.canteen}</span>
                  <span className="text-slate-600">{l.summary}</span>
                </summary>
                <pre className="mt-2 overflow-x-auto whitespace-pre-wrap break-all text-[11px] text-slate-700">{l.data}</pre>
              </details>
            </li>
          ))}
          {data.logs.length === 0 && <li className="text-slate-500">No Paytm calls yet.</li>}
        </ul>
      </Card>
    </div>
  );
}

function Refunds() {
  const { data, error, reload } = useSection("refunds");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <div className="space-y-3">
      <p className="text-sm text-slate-600">Students pay each canteen through its own Paytm account, so the canteen issues the refund from its Paytm dashboard. Mark a refund processed once it has been sent.</p>
      {actionError && <ErrorNote>{actionError}</ErrorNote>}
      <Card>
        <Table head={["Order", "Canteen", "Customer", "Reason", "Amount", "Status"]} align={{ 4: "right" }}>
          {data.refunds.map((r: any) => (
            <tr key={r.id}>
              <td className="px-4 py-2.5 font-mono text-xs whitespace-nowrap">{r.number}</td>
              <td className="px-4 py-2.5">{r.canteen}</td>
              <td className="px-4 py-2.5 text-slate-600">{r.customer}</td>
              <td className="max-w-72 px-4 py-2.5 text-slate-600">{r.reason}</td>
              <td className="px-4 py-2.5 text-right font-semibold tabular-nums">{inr(r.amount)}</td>
              <td className="px-4 py-2.5">
                {r.status === "pending" ? (
                  <Button size="sm" loading={busy === r.id} onClick={async () => {
                    setBusy(r.id);
                    setActionError(null);
                    try { await api("/api/super/refunds", { body: { refundId: r.id } }); } catch (e) { setActionError((e as Error).message); }
                    setBusy(null);
                    reload();
                  }}>Process refund</Button>
                ) : <span className="text-sm whitespace-nowrap text-slate-600">Processed {dateTime(r.processedAt)}</span>}
              </td>
            </tr>
          ))}
        </Table>
      </Card>
    </div>
  );
}

function Complaints() {
  const { data, error, reload } = useSection("complaints");
  const [active, setActive] = useState<any>(null);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  if (!data.complaints.length) return <Card><Empty title="No complaints" body="Customer reports will appear here." /></Card>;
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {data.complaints.map((c: any) => (
        <Card key={c.id} className="p-4">
          <div className="flex items-center justify-between gap-2"><p className="font-bold text-navy-900">{c.subject}</p><span className={`rounded-full px-2.5 py-1 text-xs font-semibold capitalize ${c.status === "open" ? "bg-amber-100 text-amber-900" : "bg-green-100 text-green-900"}`}>{c.status}</span></div>
          <p className="mt-1 text-xs text-slate-500">{c.customerName} · {c.canteen} · {dateTime(c.createdAt)}</p>
          <p className="mt-2 text-sm text-slate-700">{c.message}</p>
          {c.resolution ? <p className="mt-2 rounded-xl bg-green-50 p-2.5 text-sm text-green-900">{c.resolution}</p> : <Button size="sm" className="mt-3" onClick={() => { setActive(c); setNote(""); setActionError(null); }}>Resolve</Button>}
        </Card>
      ))}
      <Modal open={Boolean(active)} onClose={() => setActive(null)} title="Resolve complaint">
        <Field label="Message to the customer"><textarea value={note} rows={3} maxLength={500} onChange={(e) => setNote(e.target.value)} className={`${inputClass} h-auto py-2`} /></Field>
        {actionError && <div className="mt-3"><ErrorNote>{actionError}</ErrorNote></div>}
        <Button className="mt-4 w-full" onClick={async () => {
          try {
            await api("/api/super/complaints", { body: { complaintId: active.id, resolution: note } });
            setActive(null);
            reload();
          } catch (e) {
            setActionError((e as Error).message);
          }
        }}>Resolve and notify</Button>
      </Modal>
    </div>
  );
}

function SettingsTab() {
  const { data, error, reload } = useSection("settings");
  const [fee, setFee] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [busy, setBusy] = useState(false);
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  const s = data.settings;
  const save = async (body: object) => {
    setSaveError(null);
    try {
      await api("/api/super/settings", { body });
      await reload();
    } catch (e) {
      setSaveError((e as Error).message);
    }
  };
  return (
    <div className="max-w-2xl space-y-4">
      {saveError && <ErrorNote>{saveError}</ErrorNote>}
      <Card className="divide-y divide-slate-100">
        <div className="flex flex-wrap items-end justify-between gap-3 p-4">
          <Field label="Convenience fee per order (₹)" hint="Applies to new orders only."><input type="number" min={0} max={100} value={fee ?? s.convenienceFee} onChange={(e) => setFee(e.target.value)} className={`${inputClass} !w-28`} /></Field>
          <Button variant="outline" disabled={fee === null} onClick={async () => { await save({ convenienceFee: Number(fee) }); setFee(null); }}>Save</Button>
        </div>
        <div className="flex items-center justify-between gap-4 p-4"><div><p className="font-medium text-slate-800">Platform accepting orders</p><p className="text-sm text-slate-500">Turn off to pause every canteen, for maintenance.</p></div><Toggle label="Platform accepting orders" checked={s.platformOpen} onChange={(v) => save({ platformOpen: v })} /></div>
        <div className="flex items-center justify-between gap-4 p-4"><div><p className="font-medium text-slate-800">Demo: ignore canteen hours</p><p className="text-sm text-slate-500">Keeps every canteen open, so the demo works at any time of day. Turn off to use real hours.</p></div><Toggle label="Ignore canteen hours" checked={s.demoAlwaysOpen} onChange={(v) => save({ demoAlwaysOpen: v })} /></div>
      </Card>
      <Card className="p-4">
        <h2 className="font-bold text-navy-900">Demo tools</h2>
        <p className="mt-1 text-sm text-slate-600">Run these while presenting. Open screens update on their own.</p>
        {msg && <p role="status" className="mt-2 rounded-xl bg-green-100 px-3 py-2 text-sm font-medium text-green-900">{msg}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="accent" loading={busy} onClick={async () => {
            setBusy(true);
            setMsg(null);
            try {
              const r = await api("/api/super/demo", { body: { op: "rush" } });
              setMsg(`Lunch rush started: ${r.created} new paid orders across the canteens.`);
            } catch (e) { setSaveError((e as Error).message); }
            setBusy(false);
          }}><Zap className="h-4 w-4" aria-hidden />Simulate lunch rush</Button>
          <Button variant="outline" onClick={() => setConfirmReset(true)}><RotateCcw className="h-4 w-4" aria-hidden />Reset demo data</Button>
        </div>
      </Card>
      <Modal open={confirmReset} onClose={() => setConfirmReset(false)} title="Reset all demo data?">
        <p className="text-sm text-slate-600">Orders, menu edits and new accounts go back to the starting sample data. Do this just before you present, so the live boards look fresh.</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          <Button variant="outline" onClick={() => setConfirmReset(false)}>Cancel</Button>
          <Button variant="danger" onClick={async () => { await api("/api/super/demo", { body: { op: "reset" } }); setConfirmReset(false); setMsg("Demo data reset."); await reload(); }}>Reset</Button>
        </div>
      </Modal>
    </div>
  );
}

function Logs() {
  const { data, error } = useSection("logs");
  if (!data) return error ? <ErrorNote>{error}</ErrorNote> : <Spinner />;
  return (
    <Card>
      <Table head={["Time", "Who", "Action", "Canteen", "Detail"]}>
        {data.logs.map((l: any) => (
          <tr key={l.id}>
            <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">{dateTime(l.at)}</td>
            <td className="px-4 py-2.5 font-medium text-slate-800">{l.actorName}</td>
            <td className="px-4 py-2.5 font-mono text-xs">{l.action}</td>
            <td className="px-4 py-2.5 text-slate-600">{l.canteen ?? "—"}</td>
            <td className="max-w-80 truncate px-4 py-2.5 text-slate-600">{l.detail ?? "—"}</td>
          </tr>
        ))}
      </Table>
    </Card>
  );
}
