import crypto from "node:crypto";
import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db, save } from "@/lib/db";
import { ApiError, rateLimit, route } from "@/lib/http";
import { validateOptions } from "@/lib/orders";
import { cartView } from "@/lib/views";

const schema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("add"),
    itemId: z.string().uuid(),
    qty: z.number().int().min(1).max(20).default(1),
    optionIds: z.array(z.string().uuid()).max(20).default([]),
    instructions: z.string().trim().max(200).optional(),
    replace: z.boolean().optional(),
  }),
  z.object({ op: z.literal("setQty"), lineId: z.string().uuid(), qty: z.number().int().min(0).max(20) }),
  z.object({ op: z.literal("clear") }),
  z.object({ op: z.literal("reorder"), orderId: z.string().uuid() }),
]);

export const GET = route(async () => cartView(await requireUser("customer")));

export const POST = route(async (req) => {
  const user = await requireUser("customer");
  rateLimit(req, "cart", 120, 60_000, user.id);
  const body = schema.parse(await req.json());
  const store = db();

  if (body.op === "clear") {
    delete store.carts[user.id];
  } else if (body.op === "setQty") {
    const cart = store.carts[user.id];
    const line = cart?.lines.find((l) => l.id === body.lineId);
    if (!cart || !line) throw new ApiError(404, "That item is no longer in your cart.");
    line.qty = body.qty;
    cart.lines = cart.lines.filter((l) => l.qty > 0);
    if (cart.lines.length === 0) delete store.carts[user.id];
  } else if (body.op === "reorder") {
    const order = store.orders.find((o) => o.id === body.orderId && o.customerId === user.id);
    if (!order) throw new ApiError(404, "Order not found.");
    const lines = order.lines.flatMap((l) => {
      const item = store.items.find((i) => i.id === l.itemId);
      if (!item || !item.enabled || item.soldOut) return [];
      const optionIds = item.groups.flatMap((g) => g.options).filter((o) => l.options.some((x) => x.name === o.name)).map((o) => o.id);
      return [{ id: crypto.randomUUID(), itemId: item.id, qty: l.qty, optionIds, instructions: l.instructions }];
    });
    if (lines.length === 0) throw new ApiError(409, "None of these items are available right now.");
    store.carts[user.id] = { canteenId: order.canteenId, lines };
  } else {
    const item = store.items.find((i) => i.id === body.itemId);
    if (!item || !item.enabled) throw new ApiError(404, "This item is no longer on the menu.");
    if (item.soldOut) throw new ApiError(409, `${item.name} is sold out right now.`, "SOLD_OUT");
    validateOptions(item, body.optionIds);
    const existing = store.carts[user.id];
    // Business rule: an order belongs to exactly one canteen. Switching needs an explicit yes.
    if (existing && existing.canteenId !== item.canteenId && !body.replace) {
      const other = store.canteens.find((c) => c.id === existing.canteenId);
      throw new ApiError(409, `Your cart has items from ${other?.name}. Start a new cart instead?`, "CART_OTHER_CANTEEN");
    }
    const cart = existing && existing.canteenId === item.canteenId ? existing : { canteenId: item.canteenId, lines: [] };
    const sortedOptions = [...body.optionIds].sort().join();
    const same = cart.lines.find((l) => l.itemId === item.id && [...l.optionIds].sort().join() === sortedOptions && (l.instructions ?? "") === (body.instructions ?? ""));
    if (same) same.qty = Math.min(20, same.qty + body.qty);
    else cart.lines.push({ id: crypto.randomUUID(), itemId: item.id, qty: body.qty, optionIds: body.optionIds, instructions: body.instructions || undefined });
    store.carts[user.id] = cart;
  }
  save();
  return cartView(user);
});
