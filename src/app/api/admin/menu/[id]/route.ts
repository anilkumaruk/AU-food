import { requireUser } from "@/lib/auth";
import { audit, db, save } from "@/lib/db";
import { publish } from "@/lib/events";
import { ApiError, route } from "@/lib/http";
import { itemPatchSchema, normaliseGroups } from "@/lib/menu-schema";

function findOwn(canteenId: string | undefined, id: string) {
  const item = db().items.find((i) => i.id === id);
  if (!item) throw new ApiError(404, "Item not found.");
  if (item.canteenId !== canteenId) throw new ApiError(403, "This item belongs to another canteen.", "WRONG_CANTEEN");
  return item;
}

export const PATCH = route<{ id: string }>(async (req, { id }) => {
  const user = await requireUser("admin");
  const item = findOwn(user.canteenId, id);
  const { groups, ...rest } = itemPatchSchema.parse(await req.json());
  if (rest.categoryId && !db().categories.some((c) => c.id === rest.categoryId && c.canteenId === user.canteenId)) throw new ApiError(400, "Choose one of your categories.");
  const changes: string[] = [];
  if (rest.price !== undefined && rest.price !== item.price) changes.push(`price ₹${item.price} → ₹${rest.price}`);
  if (rest.soldOut !== undefined && rest.soldOut !== item.soldOut) changes.push(rest.soldOut ? "marked sold out" : "back in stock");
  if (rest.enabled !== undefined && rest.enabled !== item.enabled) changes.push(rest.enabled ? "enabled" : "disabled");
  const defined = Object.fromEntries(Object.entries(rest).filter(([, v]) => v !== undefined));
  Object.assign(item, defined);
  if (!defined.image && "image" in defined) item.image = "/food/veg-thali.jpg";
  if (groups) item.groups = normaliseGroups(groups);
  save();
  audit({ actorId: user.id, actorName: user.name, action: "menu.update", entity: "food_item", entityId: item.id, detail: `${item.name}${changes.length ? `: ${changes.join(", ")}` : ""}`, canteenId: user.canteenId });
  publish({ type: "menu", canteenId: user.canteenId });
  return item;
});

export const DELETE = route<{ id: string }>(async (_req, { id }) => {
  const user = await requireUser("admin");
  const item = findOwn(user.canteenId, id);
  const store = db();
  store.items = store.items.filter((i) => i.id !== item.id);
  save();
  audit({ actorId: user.id, actorName: user.name, action: "menu.delete", entity: "food_item", entityId: item.id, detail: item.name, canteenId: user.canteenId });
  publish({ type: "menu", canteenId: user.canteenId });
});
