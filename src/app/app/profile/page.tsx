"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { BellRing, GraduationCap, LogOut, Mail, Phone } from "lucide-react";
import { useCustomer } from "@/components/customer";
import { Button, Card, Spinner } from "@/components/ui";
import { api } from "@/lib/client";

export default function ProfilePage() {
  const { me } = useCustomer();
  const router = useRouter();
  const [alerts, setAlerts] = useState<NotificationPermission | null>(null);
  useEffect(() => {
    // Only offered where the browser allows it: HTTPS or localhost.
    if (typeof Notification !== "undefined" && window.isSecureContext) setAlerts(Notification.permission);
  }, []);
  if (!me) return <Spinner />;
  return (
    <div className="space-y-4 px-4">
      <h1 className="text-2xl font-extrabold tracking-tight text-navy-900">Profile</h1>
      <Card className="p-5">
        <div className="flex items-center gap-4">
          <div aria-hidden className="grid h-14 w-14 place-items-center rounded-2xl bg-navy-900 text-xl font-bold text-white">{me.name.replace(/^Dr\.\s*/, "")[0]}</div>
          <div className="min-w-0">
            <p className="truncate text-lg font-bold text-navy-900">{me.name}</p>
            <p className="text-sm capitalize text-slate-500">{me.role}</p>
          </div>
        </div>
        <ul className="mt-4 space-y-2.5 text-sm text-slate-700">
          <li className="flex items-center gap-2.5"><Mail className="h-4 w-4 text-slate-400" aria-hidden /><span className="truncate">{me.email}</span></li>
          {me.phone && <li className="flex items-center gap-2.5"><Phone className="h-4 w-4 text-slate-400" aria-hidden />{me.phone}</li>}
          {me.department && <li className="flex items-center gap-2.5"><GraduationCap className="h-4 w-4 text-slate-400" aria-hidden />{me.department}</li>}
        </ul>
      </Card>
      {alerts === "default" && (
        <Button variant="outline" className="w-full" onClick={async () => setAlerts(await Notification.requestPermission())}>
          <BellRing className="h-4 w-4" aria-hidden /> Alert me when my order is ready
        </Button>
      )}
      <Button variant="outline" className="w-full" onClick={async () => { await api("/api/auth/logout", { body: { surface: "customer" } }); router.replace("/login?surface=customer"); }}>
        <LogOut className="h-4 w-4" aria-hidden /> Sign out
      </Button>
    </div>
  );
}
