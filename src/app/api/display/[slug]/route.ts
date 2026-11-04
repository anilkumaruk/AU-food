import { db } from "@/lib/db";
import { ApiError, route } from "@/lib/http";
import { canteenState, displayBoard, sweepExpired } from "@/lib/orders";

// Public by design (it runs on a TV), so it only ever returns token numbers.
export const GET = route<{ slug: string }>((_req, { slug }) => {
  sweepExpired();
  const canteen = db().canteens.find((c) => c.slug === slug);
  if (!canteen) throw new ApiError(404, "Canteen not found");
  return { canteen: { name: canteen.name, state: canteenState(canteen) }, ...displayBoard(canteen) };
});
