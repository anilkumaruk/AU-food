"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { BarChart3, ClipboardList, HandCoins, LayoutDashboard, Settings, UtensilsCrossed } from "lucide-react";
import { useData } from "@/lib/client";
import { StaffHeader } from "./StaffHeader";

const NAV = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/admin/orders", label: "Orders", icon: ClipboardList },
  { href: "/admin/menu", label: "Menu", icon: UtensilsCrossed },
  { href: "/admin/reports", label: "Reports", icon: BarChart3 },
  { href: "/admin/settlements", label: "Settlement", icon: HandCoins },
  { href: "/admin/settings", label: "Canteen", icon: Settings },
];

export function AdminShell({ children }: { children: React.ReactNode }) {
  const { data: me } = useData("/api/me?surface=admin", "admin");
  const pathname = usePathname();
  return (
    <div className="min-h-dvh bg-canvas">
      <StaffHeader surface="admin" title={me?.canteen?.name ?? "Canteen"} subtitle="Canteen administrator" />
      <nav aria-label="Admin" className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="no-scrollbar mx-auto flex max-w-6xl gap-1 overflow-x-auto px-2">
          {NAV.map(({ href, label, icon: Icon, exact }) => {
            const active = exact ? pathname === href : pathname.startsWith(href);
            return (
              <Link key={href} href={href} aria-current={active ? "page" : undefined} className={`flex h-12 shrink-0 items-center gap-2 border-b-2 px-3 text-sm font-semibold ${active ? "border-brand-500 text-navy-900" : "border-transparent text-slate-500 hover:text-navy-900"}`}>
                <Icon className="h-4 w-4" aria-hidden />{label}
              </Link>
            );
          })}
        </div>
      </nav>
      <main className="mx-auto max-w-6xl p-4">{children}</main>
    </div>
  );
}
