"use client";

import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, ChefHat, Clock, Loader2, PackageCheck, RotateCcw, ShoppingBag, X, XCircle } from "lucide-react";

export function Logo({ dark = false, size = "md" }: { dark?: boolean; size?: "sm" | "md" | "lg" }) {
  const box = { sm: "h-7 w-7 text-[11px]", md: "h-9 w-9 text-sm", lg: "h-12 w-12 text-lg" }[size];
  const text = { sm: "text-base", md: "text-lg", lg: "text-2xl" }[size];
  return (
    <span className="inline-flex items-center gap-2">
      <span className={`${box} grid place-items-center rounded-xl bg-brand-500 font-extrabold tracking-tight text-navy-950`}>AU</span>
      <span className={`${text} font-extrabold tracking-tight ${dark ? "text-white" : "text-navy-900"}`}>
        AU <span className={dark ? "text-brand-400" : "text-brand-700"}>Food</span>
      </span>
    </span>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "accent" | "outline" | "ghost" | "danger" | "success";
  size?: "sm" | "md" | "lg";
  loading?: boolean;
};

export function Button({ variant = "primary", size = "md", loading, className = "", children, disabled, ...rest }: BtnProps) {
  const styles = {
    primary: "bg-navy-900 text-white hover:bg-navy-800",
    accent: "bg-brand-500 text-navy-950 hover:bg-brand-400",
    outline: "border border-slate-300 bg-white text-navy-900 hover:bg-slate-50",
    ghost: "text-navy-900 hover:bg-slate-100",
    danger: "bg-red-700 text-white hover:bg-red-800",
    success: "bg-green-700 text-white hover:bg-green-800",
  }[variant];
  const sizes = { sm: "h-9 px-3 text-sm", md: "h-11 px-4 text-sm", lg: "h-14 px-6 text-base" }[size];
  return (
    <button
      type="button"
      {...rest}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${sizes} ${className}`}
    >
      {loading && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ className = "", children }: { className?: string; children: ReactNode }) {
  return <div className={`rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgb(15_23_42/0.04)] ${className}`}>{children}</div>;
}

export function Spinner({ label = "Loading" }: { label?: string }) {
  return (
    <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
      <Loader2 className="h-5 w-5 animate-spin" aria-hidden /> {label}…
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon?: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
      {icon && <div className="mb-1 text-slate-300">{icon}</div>}
      <p className="font-semibold text-navy-900">{title}</p>
      {body && <p className="max-w-xs text-sm text-slate-500">{body}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-sm text-red-800">
      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden /> <span>{children}</span>
    </p>
  );
}

export function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      role="img"
      aria-label={veg ? "Vegetarian" : "Non-vegetarian"}
      title={veg ? "Vegetarian" : "Non-vegetarian"}
      className={`inline-grid h-4 w-4 shrink-0 place-items-center rounded-[3px] border-[1.5px] bg-white ${veg ? "border-green-700" : "border-red-700"}`}
    >
      <span className={`h-2 w-2 rounded-full ${veg ? "bg-green-700" : "bg-red-700"}`} />
    </span>
  );
}

export const STATUS_META: Record<string, { label: string; className: string; icon: ReactNode }> = {
  payment_pending: { label: "Payment pending", className: "bg-amber-100 text-amber-900", icon: <Clock className="h-3.5 w-3.5" aria-hidden /> },
  placed: { label: "Order placed", className: "bg-navy-100 text-navy-900", icon: <ShoppingBag className="h-3.5 w-3.5" aria-hidden /> },
  accepted: { label: "Accepted", className: "bg-navy-100 text-navy-900", icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> },
  preparing: { label: "Preparing", className: "bg-brand-100 text-brand-700", icon: <ChefHat className="h-3.5 w-3.5" aria-hidden /> },
  ready: { label: "Ready for pickup", className: "bg-green-100 text-green-900", icon: <PackageCheck className="h-3.5 w-3.5" aria-hidden /> },
  collected: { label: "Collected", className: "bg-slate-100 text-slate-700", icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden /> },
  rejected: { label: "Rejected", className: "bg-red-100 text-red-800", icon: <XCircle className="h-3.5 w-3.5" aria-hidden /> },
  cancelled: { label: "Cancelled", className: "bg-red-100 text-red-800", icon: <XCircle className="h-3.5 w-3.5" aria-hidden /> },
  refund_pending: { label: "Refund pending", className: "bg-amber-100 text-amber-900", icon: <RotateCcw className="h-3.5 w-3.5" aria-hidden /> },
  refunded: { label: "Refunded", className: "bg-slate-100 text-slate-700", icon: <RotateCcw className="h-3.5 w-3.5" aria-hidden /> },
};

export function StatusBadge({ status }: { status: string }) {
  const meta = STATUS_META[status] ?? STATUS_META.placed;
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-semibold ${meta.className}`}>{meta.icon}{meta.label}</span>;
}

export function SampleDataNote() {
  return <p className="rounded-xl border border-dashed border-slate-300 px-3 py-2 text-xs text-slate-600"><strong>Sample data.</strong> Past sales and customers are generated for this demo. They are not real AU Food results.</p>;
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: string; tone?: "accent" }) {
  return (
    <Card className={`p-4 ${tone === "accent" ? "!border-navy-900 !bg-navy-900 text-white" : ""}`}>
      <p className={`text-xs font-medium ${tone === "accent" ? "text-navy-200" : "text-slate-500"}`}>{label}</p>
      <p className={`mt-1 text-2xl font-bold tabular-nums tracking-tight ${tone === "accent" ? "text-white" : "text-navy-900"}`}>{value}</p>
      {hint && <p className={`mt-0.5 text-xs ${tone === "accent" ? "text-navy-200" : "text-slate-500"}`}>{hint}</p>}
    </Card>
  );
}

export function Modal({ open, onClose, title, children, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; wide?: boolean }) {
  const id = useId();
  useEffect(() => {
    if (!open) return;
    const key = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", key);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", key);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-navy-950/50 sm:items-center sm:p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        onClick={(e) => e.stopPropagation()}
        className={`flex max-h-[92dvh] w-full animate-rise flex-col overflow-hidden rounded-t-3xl bg-white sm:rounded-3xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`}
      >
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
          <h2 id={id} className="font-bold text-navy-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full hover:bg-slate-100"><X className="h-5 w-5" aria-hidden /></button>
        </div>
        <div className="overflow-y-auto p-5">{children}</div>
      </div>
    </div>
  );
}

export function Toast({ title, body, onClose }: { title: string; body?: string; onClose: () => void }) {
  useEffect(() => {
    const t = setTimeout(onClose, 5000);
    return () => clearTimeout(t);
  }, [onClose]);
  return (
    <div role="status" className="fixed inset-x-4 top-4 z-[60] mx-auto flex max-w-md animate-rise items-start gap-3 rounded-2xl bg-navy-900 p-4 text-white shadow-xl">
      <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-400" aria-hidden />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {body && <p className="text-sm text-navy-100">{body}</p>}
      </div>
      <button type="button" onClick={onClose} aria-label="Dismiss" className="-m-1 p-1"><X className="h-4 w-4" aria-hidden /></button>
    </div>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}

export const inputClass = "h-11 w-full rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-navy-700 focus:ring-2 focus:ring-navy-100 sm:text-sm";

export function Toggle({ checked, onChange, label, disabled }: { checked: boolean; onChange: (v: boolean) => void; label: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={`relative h-6 w-11 shrink-0 rounded-full transition disabled:opacity-50 ${checked ? "bg-green-700" : "bg-slate-300"}`}
    >
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${checked ? "left-[22px]" : "left-0.5"}`} />
    </button>
  );
}

export interface BarDatum { label: string; value: number; detail?: string }

/** One-series bar chart: thin rounded bars on a baseline, recessive grid, hover tooltip and a table view. */
export function BarChart({ title, data, format = (n) => String(n), height = 180 }: { title: string; data: BarDatum[]; format?: (n: number) => string; height?: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(1, ...data.map((d) => d.value));
  const nice = niceMax(max);
  const peak = data.reduce((best, d, i) => (d.value > data[best].value ? i : best), 0);
  const labelEvery = data.length > 10 ? Math.ceil(data.length / 7) : 1;
  return (
    <figure>
      <figcaption className="mb-3 text-sm font-semibold text-navy-900">{title}</figcaption>
      <div className="relative pl-10" style={{ height }} onMouseLeave={() => setHover(null)}>
        {[1, 0.5, 0].map((f) => (
          <div key={f} className="absolute right-0 left-10 border-t border-slate-100" style={{ bottom: `${f * 100}%` }}>
            <span className="absolute top-[-8px] -left-10 w-9 text-right text-[10px] tabular-nums text-slate-400">{compact(nice * f)}</span>
          </div>
        ))}
        <div className="absolute inset-0 left-10 flex items-end gap-[2px]">
          {data.map((d, i) => (
            <div key={d.label + i} className="relative flex h-full min-w-0 flex-1 items-end justify-center" onMouseEnter={() => setHover(i)} onClick={() => setHover(i)}>
              <div
                className={`w-full max-w-7 rounded-t-[4px] transition-colors ${hover === i ? "bg-brand-500" : "bg-navy-800"}`}
                style={{ height: d.value ? `max(${(d.value / nice) * 100}%, 2px)` : 0 }}
              />
              {i === peak && hover === null && d.value > 0 && (
                <span className="absolute text-[10px] font-semibold whitespace-nowrap tabular-nums text-navy-900" style={{ bottom: `calc(${(d.value / nice) * 100}% + 2px)` }}>{format(d.value)}</span>
              )}
              {hover === i && (
                <div className={`pointer-events-none absolute z-10 w-max max-w-44 rounded-lg bg-navy-950 px-2.5 py-1.5 text-xs text-white shadow-lg ${i > data.length * 0.7 ? "right-0" : i < data.length * 0.3 ? "left-0" : "left-1/2 -translate-x-1/2"}`} style={{ bottom: `min(calc(${(d.value / nice) * 100}% + 6px), calc(100% - 44px))` }}>
                  <p className="font-semibold">{format(d.value)}</p>
                  <p className="text-navy-200">{d.label}{d.detail ? ` · ${d.detail}` : ""}</p>
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
      <div className="mt-1.5 flex gap-[2px] pl-10">
        {data.map((d, i) => <span key={d.label + i} className="min-w-0 flex-1 overflow-visible text-center text-[10px] whitespace-nowrap text-slate-500">{i % labelEvery === 0 ? d.label : ""}</span>)}
      </div>
      <details className="mt-2 text-xs text-slate-500">
        <summary className="cursor-pointer select-none hover:text-navy-900">View as table</summary>
        <table className="mt-2 w-full text-left">
          <tbody>
            {data.map((d, i) => (
              <tr key={d.label + i} className="border-t border-slate-100"><td className="py-1">{d.label}</td><td className="py-1 text-right font-medium tabular-nums text-slate-800">{format(d.value)}</td>{d.detail && <td className="py-1 pl-3 text-right">{d.detail}</td>}</tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}

function niceMax(n: number) {
  const mag = 10 ** Math.floor(Math.log10(n));
  const r = n / mag;
  return (r <= 1 ? 1 : r <= 2 ? 2 : r <= 5 ? 5 : 10) * mag;
}

function compact(n: number) {
  if (n >= 100000) return `${(n / 100000).toFixed(n % 100000 ? 1 : 0)}L`;
  if (n >= 1000) return `${(n / 1000).toFixed(n % 1000 ? 1 : 0)}k`;
  return String(Math.round(n));
}
