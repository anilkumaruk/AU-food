import os from "node:os";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { Logo } from "@/components/ui";
import { db } from "@/lib/db";
import { Launcher } from "@/components/Launcher";
import { CheckCircle2, QrCode, Smartphone, Timer } from "lucide-react";

export const dynamic = "force-dynamic";

// On localhost the laptop's own address isn't reachable from a phone, so offer its Wi-Fi address.
function phoneUrl(host: string, proto: string) {
  const [name, port] = host.split(":");
  if (name !== "localhost" && name !== "127.0.0.1") return `${proto}://${host}`;
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list ?? []) {
      if (net.family === "IPv4" && !net.internal) return `http://${net.address}${port ? `:${port}` : ""}`;
    }
  }
  return null;
}

const STEPS = [
  { icon: Smartphone, title: "Order from anywhere", body: "Pick a canteen, add food and pay in under a minute." },
  { icon: Timer, title: "Track it live", body: "Follow your token from kitchen to counter in real time." },
  { icon: QrCode, title: "Scan and collect", body: "Show your QR code when it's ready. No waiting in line." },
];

export default async function Landing() {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const url = phoneUrl(host, h.get("x-forwarded-proto") ?? "http");
  const proto = (await headers()).get("x-forwarded-proto");
  const target = url && proto === "https" ? url.replace("http://", "https://") : url;
  const qr = target ? await QRCode.toDataURL(`${target}/api/auth/demo?as=student`, { width: 220, margin: 1, color: { dark: "#0b1f4b", light: "#ffffff" } }) : null;

  return (
    <div className="min-h-dvh bg-canvas">
      <section className="bg-navy-900 text-white">
        <div className="mx-auto max-w-6xl px-4 pt-6 pb-10 sm:px-6">
          <Logo dark />
          <div className="mt-10 grid items-center gap-8 md:grid-cols-[1.4fr_1fr]">
            <div>
              <h1 className="text-4xl leading-[1.08] font-extrabold tracking-tight text-balance sm:text-6xl">Skip the canteen line at <span className="text-brand-400">Alliance University.</span></h1>
              <p className="mt-4 max-w-xl text-lg text-navy-100">One platform for every campus canteen. Students order ahead, kitchens stay organised, and pickup takes seconds.</p>
              <ul className="mt-5 flex flex-wrap gap-x-5 gap-y-2 text-sm text-navy-100">
                {["5 canteens, 6 role-based screens", "Live order updates", "UPI only, zero gateway fees"].map((t) => (
                  <li key={t} className="flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-brand-400" aria-hidden />{t}</li>
                ))}
              </ul>
            </div>
            {qr && (
              <div className="flex items-center gap-4 rounded-3xl bg-white p-4 text-navy-900 md:justify-self-end">
                <img src={qr} alt="QR code that opens the student app on your phone" className="h-32 w-32" />
                <div className="max-w-40"><p className="font-bold">Try it on your phone</p><p className="mt-1 text-sm text-slate-600">Scan to open the student app. Join the same Wi-Fi as this laptop first.</p></div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="mx-auto grid max-w-6xl gap-3 px-4 pt-6 sm:grid-cols-3 sm:px-6">
        {STEPS.map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-3 rounded-2xl bg-white p-4 shadow-sm">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-100 text-brand-700"><Icon className="h-5 w-5" aria-hidden /></span>
            <div><h2 className="font-bold text-navy-900">{title}</h2><p className="text-sm text-slate-600">{body}</p></div>
          </div>
        ))}
      </section>

      <Launcher canteens={db().canteens.map((c) => ({ slug: c.slug, name: c.name }))} />
    </div>
  );
}
