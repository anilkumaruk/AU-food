import { requireUser } from "@/lib/auth";
import { route } from "@/lib/http";
import { report } from "@/lib/views";

export const GET = route(async () => {
  const user = await requireUser("admin");
  return report(user.canteenId);
});
