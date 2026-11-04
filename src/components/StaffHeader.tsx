"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { api, type SurfaceName } from "@/lib/client";
import { Logo } from "./ui";

export function StaffHeader({ surface, title, subtitle, children }: { surface: SurfaceName; title: string; subtitle?: string; children?: React.ReactNode }) {
  const router = useRouter();
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-2 bg-navy-900 px-4 py-3 text-white">
      <Logo dark size="sm" />
      <div className="min-w-0 border-l border-white/20 pl-4">
        <p className="truncate text-sm font-bold">{title}</p>
        {subtitle && <p className="truncate text-xs text-navy-200">{subtitle}</p>}
      </div>
      <div className="ml-auto flex items-center gap-2">
        {children}
        <button
          type="button"
          aria-label="Sign out"
          className="grid h-10 w-10 place-items-center rounded-xl text-navy-100 hover:bg-white/10"
          onClick={async () => {
            await api("/api/auth/logout", { body: { surface } });
            router.replace(`/login?surface=${surface}`);
          }}
        >
          <LogOut className="h-5 w-5" aria-hidden />
        </button>
      </div>
    </header>
  );
}
