import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { db, save } from "@/lib/db";
import { ApiError, route } from "@/lib/http";

const schema = z.object({ itemId: z.string().uuid() });

export const POST = route(async (req) => {
  const user = await requireUser("customer");
  const { itemId } = schema.parse(await req.json());
  const store = db();
  if (!store.items.some((i) => i.id === itemId)) throw new ApiError(404, "Item not found.");
  const list = store.favourites[user.id] ?? [];
  store.favourites[user.id] = list.includes(itemId) ? list.filter((id) => id !== itemId) : [...list, itemId];
  save();
  return { favourites: store.favourites[user.id] };
});
