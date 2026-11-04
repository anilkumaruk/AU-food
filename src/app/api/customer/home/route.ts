import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { route } from "@/lib/http";
import { ACTIVE_STATUSES, sweepExpired } from "@/lib/orders";
import { canteenView, itemView, orderView } from "@/lib/views";

export const GET = route(async () => {
  const user = await requireUser("customer");
  sweepExpired();
  const store = db();
  const visible = store.items.filter((i) => i.enabled && !store.canteens.find((c) => c.id === i.canteenId)?.suspended);
  const mine = store.orders.filter((o) => o.customerId === user.id && o.placedAt);
  const popular = [...visible].sort((a, b) => b.soldCount - a.soldCount).slice(0, 8);

  // Recommendations: what this person orders most, topped up with what's popular on campus.
  const ownCounts = new Map<string, number>();
  for (const o of mine) for (const l of o.lines) ownCounts.set(l.itemId, (ownCounts.get(l.itemId) ?? 0) + l.qty);
  const own = visible.filter((i) => ownCounts.has(i.id)).sort((a, b) => (ownCounts.get(b.id) ?? 0) - (ownCounts.get(a.id) ?? 0));
  const recommended = [...own, ...popular.slice(3)].filter((i, n, all) => all.findIndex((x) => x.id === i.id) === n).slice(0, 6);

  const favourites = store.favourites[user.id] ?? [];
  return {
    canteens: store.canteens.filter((c) => !c.suspended).map(canteenView),
    items: visible.map(itemView),
    popular: popular.map((i) => i.id),
    recommended: recommended.map((i) => i.id),
    favourites,
    categories: [...new Set(visible.map((i) => store.categories.find((c) => c.id === i.categoryId)?.name ?? ""))].filter(Boolean),
    activeOrders: mine.filter((o) => ACTIVE_STATUSES.includes(o.status)).reverse().map(orderView),
    recentOrders: mine.filter((o) => !ACTIVE_STATUSES.includes(o.status)).slice(-5).reverse().map(orderView),
  };
});
