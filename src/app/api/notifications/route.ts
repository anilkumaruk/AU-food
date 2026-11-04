import { requireUser } from "@/lib/auth";
import { db, save } from "@/lib/db";
import { route } from "@/lib/http";

export const GET = route(async () => {
  const user = await requireUser("customer");
  const mine = db().notifications.filter((n) => n.userId === user.id);
  return { notifications: mine.slice(-30).reverse(), unread: mine.filter((n) => !n.read).length };
});

export const POST = route(async () => {
  const user = await requireUser("customer");
  for (const n of db().notifications) if (n.userId === user.id) n.read = true;
  save();
});
