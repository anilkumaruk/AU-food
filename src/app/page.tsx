import os from "node:os";
import { headers } from "next/headers";
import QRCode from "qrcode";
import { db } from "@/lib/db";
import { Launcher } from "@/components/Launcher";
import { CanteenArches, CanteenReel, DishSection, HowItWorks, LandingHero, LandingNav, Specials, type LandingCanteen, type LandingDish, type ReelCanteen } from "@/components/landing";
import { Reveal } from "@/components/motion";
import { hhmm12 } from "@/lib/format";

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

export default async function Landing() {
  const h = await headers();
  const host = h.get("host") ?? "localhost:3000";
  const url = phoneUrl(host, h.get("x-forwarded-proto") ?? "http");
  const demo = process.env.DEMO_MODE !== "false";
  const orderHref = demo ? "/api/auth/demo?as=student" : "/login?surface=customer";
  const qr = url && demo ? await QRCode.toDataURL(`${url}/api/auth/demo?as=student`, { width: 220, margin: 1, color: { dark: "#0b1f4b", light: "#ffffff" } }) : null;

  const store = db();
  const live = store.canteens.filter((c) => !c.suspended);
  const canteens: LandingCanteen[] = live.map((c) => ({ slug: c.slug, name: c.name, tagline: c.tagline, image: c.image, hours: `${hhmm12(c.openTime)}–${hhmm12(c.closeTime)}` }));
  const dish = (i: (typeof store.items)[number]): LandingDish => {
    const c = live.find((x) => x.id === i.canteenId)!;
    return { id: i.id, name: i.name, price: i.price, image: i.image, isVeg: i.isVeg, canteenName: c.name, slug: c.slug, description: i.description, prepMinutes: c.prepMinutes };
  };
  const onMenu = store.items.filter((i) => i.enabled && !i.soldOut && live.some((c) => c.id === i.canteenId));
  const popular = onMenu.slice().sort((a, b) => b.soldCount - a.soldCount);
  const dishes = popular.slice(0, 10).map(dish);
  const reel: ReelCanteen[] = live.map((c, i) => ({ ...canteens[i], dishes: popular.filter((x) => x.canteenId === c.id).slice(0, 3).map(dish) }));
  // The best seller from each canteen, then the runners-up, so every kitchen appears.
  const specials = [...live.flatMap((c) => popular.filter((i) => i.canteenId === c.id).slice(0, 1)), ...live.flatMap((c) => popular.filter((i) => i.canteenId === c.id).slice(1, 2))].slice(0, 8).map(dish);

  return (
    <div className="min-h-dvh bg-white">
      <LandingNav orderHref={orderHref} />
      <main>
        <LandingHero orderHref={orderHref} canteens={canteens} qr={qr} />
        <CanteenArches canteens={canteens} />
        <CanteenReel canteens={reel} />
        <DishSection dishes={dishes} />
        <Specials dishes={specials} orderHref={orderHref} />
        <HowItWorks />
        {demo && (
          <div id="demo" className="scroll-mt-20 bg-canvas py-6">
            <Reveal><Launcher canteens={live.map((c) => ({ slug: c.slug, name: c.name }))} /></Reveal>
          </div>
        )}
      </main>
      <footer className="bg-navy-950 py-8 text-center text-sm text-white/60">AU Food · Pre-order and pickup for Alliance University</footer>
    </div>
  );
}
