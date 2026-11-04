import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit, db, save } from "@/lib/db";
import { publish } from "@/lib/events";
import { ApiError, route } from "@/lib/http";
import { itemSchema, normaliseGroups } from "@/lib/menu-schema";

export const GET = route(async () => {
  const user = await requireUser("admin");
  const store = db();
  return {
    categories: store.categories.filter((c) => c.canteenId === user.canteenId).sort((a, b) => a.sort - b.sort),
    items: store.items.filter((i) => i.canteenId === user.canteenId),
  };
});

const categorySchema = z.object({ op: z.literal("category"), name: z.string().trim().min(2, "Enter a category name").max(40) });

export const POST = route(async (req) => {
  const user = await requireUser("admin");
  const store = db();
  const raw = await req.json();
  if (raw?.op === "category") {
    const { name } = categorySchema.parse(raw);
    const siblings = store.categories.filter((c) => c.canteenId === user.canteenId);
    if (siblings.some((c) => c.name.toLowerCase() === name.toLowerCase())) throw new ApiError(409, "That category already exists.");
    const category = { id: crypto.randomUUID(), canteenId: user.canteenId as string, name, sort: siblings.length };
    store.categories.push(category);
    save();
    audit({ actorId: user.id, actorName: user.name, action: "category.create", entity: "category", entityId: category.id, detail: name, canteenId: user.canteenId });
    publish({ type: "menu", canteenId: user.canteenId });
    return category;
  }
  const body = itemSchema.parse(raw);
  if (!store.categories.some((c) => c.id === body.categoryId && c.canteenId === user.canteenId)) throw new ApiError(400, "Choose one of your categories.");
  const item = {
    id: crypto.randomUUID(), canteenId: user.canteenId as string, categoryId: body.categoryId, name: body.name, description: body.description, price: body.price,
    image: body.image || "/food/veg-thali.jpg", isVeg: body.isVeg, enabled: body.enabled, soldOut: body.soldOut, allowInstructions: body.allowInstructions, groups: normaliseGroups(body.groups), soldCount: 0,
  };
  store.items.push(item);
  save();
  audit({ actorId: user.id, actorName: user.name, action: "menu.create", entity: "food_item", entityId: item.id, detail: `${item.name} at ₹${item.price}`, canteenId: user.canteenId });
  publish({ type: "menu", canteenId: user.canteenId });
  return item;
});
