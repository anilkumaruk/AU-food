import { requireUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { ApiError, route } from "@/lib/http";
import { canteenView, itemView } from "@/lib/views";

export const GET = route<{ slug: string }>(async (_req, { slug }) => {
  const user = await requireUser("customer");
  const store = db();
  const canteen = store.canteens.find((c) => c.slug === slug && !c.suspended);
  if (!canteen) throw new ApiError(404, "This canteen isn't available right now.");
  return {
    canteen: canteenView(canteen),
    categories: store.categories.filter((c) => c.canteenId === canteen.id).sort((a, b) => a.sort - b.sort),
    items: store.items.filter((i) => i.canteenId === canteen.id && i.enabled).map(itemView),
    favourites: store.favourites[user.id] ?? [],
  };
});
