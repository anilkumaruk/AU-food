import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
import { sweepExpired } from "@/lib/orders";
import { paymentsToVerify } from "@/lib/payments";
import { istDateKey } from "@/lib/time";
import { ticketView, todaySummary } from "@/lib/views";

export const GET = route(async () => {
  const user = await requireUser("admin", "kitchen", "counter");
  sweepExpired();
  const today = istDateKey();
  const store = db();
  const canteen = store.canteens.find((c) => c.id === user.canteenId);
  const orders = store.orders.filter((o) => o.canteenId === user.canteenId && o.placedAt && o.dateKey === today);
  return {
    // Reported UPI payments wait here for the counter or admin, whatever day they were made.
    toVerify: user.role === "kitchen" ? [] : paymentsToVerify(user.canteenId),
    canteen: canteen ? { name: canteen.name, slug: canteen.slug, paused: canteen.paused, prepMinutes: canteen.prepMinutes } : null,
    orders: orders.slice().reverse().map((o) => ticketView(o, user.role !== "kitchen")),
    summary: user.role === "canteen_admin" ? todaySummary(user.canteenId) : undefined,
  };
});
