import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { currentUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { bus, type LiveEvent } from "@/lib/events";
import { sweepExpired } from "@/lib/orders";

export const dynamic = "force-dynamic";

const surfaces = z.enum(["customer", "admin", "kitchen", "counter", "super"]);

export async function GET(req: NextRequest) {
  const params = req.nextUrl.searchParams;
  let filter: (e: LiveEvent) => boolean;

  const displaySlug = params.get("display");
  if (displaySlug) {
    const canteen = db().canteens.find((c) => c.slug === displaySlug);
    if (!canteen) return NextResponse.json({ error: "Not found" }, { status: 404 });
    filter = (e) => (e.type === "order" || e.type === "canteen") && e.canteenId === canteen.id;
  } else {
    const parsed = surfaces.safeParse(params.get("surface"));
    const user = parsed.success ? await currentUser([parsed.data]) : null;
    if (!user) return NextResponse.json({ error: "Please sign in to continue." }, { status: 401 });
    if (user.role === "super_admin") filter = () => true;
    else if (user.canteenId) filter = (e) => e.canteenId === user.canteenId;
    else filter = (e) => e.customerId === user.id || e.type === "canteen" || e.type === "menu";
  }

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream({
    start(controller) {
      const send = (text: string) => {
        try {
          controller.enqueue(encoder.encode(text));
        } catch {
          cleanup();
        }
      };
      const listener = (e: LiveEvent) => {
        if (filter(e)) send(`data: ${JSON.stringify({ type: e.type, orderId: e.orderId })}\n\n`);
      };
      const heartbeat = setInterval(() => {
        sweepExpired();
        send(": ping\n\n");
      }, 20_000);
      bus.on("event", listener);
      cleanup = () => {
        clearInterval(heartbeat);
        bus.off("event", listener);
      };
      req.signal.addEventListener("abort", () => {
        cleanup();
        try {
          controller.close();
        } catch {}
      });
      send("retry: 2000\n\n");
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: { "Content-Type": "text/event-stream", "Cache-Control": "no-cache, no-transform", Connection: "keep-alive", "X-Accel-Buffering": "no" },
  });
}
