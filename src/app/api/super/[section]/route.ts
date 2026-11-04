import { z } from "zod";
import { hashPassword, requireUser } from "@/lib/auth";
import { audit, db, resetDb, save } from "@/lib/db";
import { publish } from "@/lib/events";
import { ApiError, rateLimit, route } from "@/lib/http";
import { canteenState, createPendingOrder, processRefund, sweepExpired } from "@/lib/orders";
import { paymentsToVerify, recordDemoPayment } from "@/lib/payments";
import { paymentProvider, upiPayee } from "@/lib/upi";
import { paytmEnv } from "@/lib/paytm/config";
import { recordSettlement, removeSettlement, settlementOrders, settlementReport } from "@/lib/settlements";
import { canteenView, orderView, report, todaySummary } from "@/lib/views";
import type { Role } from "@/lib/types";

const name = (id?: string) => db().canteens.find((c) => c.id === id)?.name ?? "—";

export const GET = route<{ section: string }>(async (req, { section }) => {
  await requireUser("super");
  sweepExpired();
  const store = db();
  const q = req.nextUrl.searchParams;
  switch (section) {
    case "overview":
      return {
        today: todaySummary(),
        report: report(),
        canteens: store.canteens.map((c) => ({ ...canteenView(c), suspended: c.suspended, paused: c.paused, today: todaySummary(c.id), lifetime: report(c.id).totals })),
        users: { students: store.users.filter((u) => u.role === "student").length, faculty: store.users.filter((u) => u.role === "faculty").length, staff: store.users.filter((u) => ["canteen_admin", "kitchen", "counter"].includes(u.role)).length },
        pendingRefunds: store.refunds.filter((r) => r.status === "pending").length,
        openComplaints: store.complaints.filter((c) => c.status === "open").length,
      };
    case "canteens":
      return { canteens: store.canteens.map((c) => ({ ...canteenView(c), suspended: c.suspended, paused: c.paused, paytmMid: c.paytm?.mid ?? null })), paytmEnv: paytmEnv() };
    case "users":
      return {
        users: store.users.filter((u) => !q.get("role") || u.role === q.get("role")).slice(0, 200).map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, canteen: u.canteenId ? name(u.canteenId) : null })),
        canteens: store.canteens.map((c) => ({ id: c.id, name: c.name })),
      };
    case "orders": {
      const status = q.get("status");
      const canteen = q.get("canteen");
      const list = store.orders.filter((o) => (!status || o.status === status) && (!canteen || o.canteenId === canteen));
      return { total: list.length, orders: list.slice(-100).reverse().map((o) => ({ ...orderView(o), customerName: o.customerName })), canteens: store.canteens.map((c) => ({ id: c.id, name: c.name })) };
    }
    case "payments":
      return {
        payments: store.payments.slice(-100).reverse().map((p) => {
          const o = store.orders.find((x) => x.id === p.orderId);
          const { deepLink: _link, ...safe } = p;
          return { ...safe, number: o?.number, canteen: name(o?.canteenId), fee: o?.fee, subtotal: o?.subtotal };
        }),
        logs: store.paymentLogs.slice(-150).reverse().map((l) => ({ ...l, canteen: name(l.canteenId) })),
        env: paytmEnv(),
        provider: paymentProvider(),
        upiId: upiPayee()?.id ?? null,
        toVerify: paymentsToVerify(),
        summary: {
          captured: store.payments.filter((p) => p.status === "captured").reduce((s, p) => s + p.amountPaise / 100, 0),
          refunded: store.payments.filter((p) => p.status === "refunded").reduce((s, p) => s + p.amountPaise / 100, 0),
          failed: store.payments.filter((p) => p.status === "failed").length,
          fees: report().totals.fees,
        },
      };
    case "refunds":
      return {
        refunds: store.refunds.slice().sort((a, b) => Number(a.status === "processed") - Number(b.status === "processed") || b.createdAt.localeCompare(a.createdAt)).slice(0, 60).map((r) => {
          const o = store.orders.find((x) => x.id === r.orderId);
          return { ...r, number: o?.number, token: o?.token, customer: o?.customerName, canteen: name(o?.canteenId) };
        }),
      };
    case "complaints":
      return { complaints: store.complaints.slice().reverse().map((c) => ({ ...c, canteen: name(c.canteenId) })) };
    case "settings":
      return { settings: store.settings };
    case "settlements": {
      const { cycle, canteen, period } = periodQuery.parse(Object.fromEntries(q));
      if (canteen && period) return { orders: settlementOrders(canteen, period, cycle) };
      return settlementReport(cycle);
    }
    case "logs":
      return { logs: store.audit.slice(-150).reverse().map((l) => ({ ...l, canteen: l.canteenId ? name(l.canteenId) : null })) };
    default:
      throw new ApiError(404, "Unknown section");
  }
});

const periodQuery = z.object({
  cycle: z.enum(["month", "week"]).default("month"),
  canteen: z.string().uuid().optional(),
  period: z.string().regex(/^\d{4}-\d{2}(-\d{2})?$/).optional(),
});
const settlementSchema = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("record"),
    canteenId: z.string().uuid(),
    month: z.string().regex(/^\d{4}-\d{2}$/),
    amount: z.number().int("Enter a whole rupee amount").positive("Enter the amount received"),
    reference: z.string().trim().min(3, "Add the UPI or bank reference").max(80),
  }),
  z.object({ op: z.literal("remove"), settlementId: z.string().uuid() }),
]);
const canteenSchema = z.object({ canteenId: z.string().uuid(), suspended: z.boolean() });
const newUserSchema = z.object({
  op: z.literal("create"),
  name: z.string().trim().min(2, "Enter a name").max(80),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: z.string().min(8, "Use at least 8 characters").max(200),
  role: z.enum(["student", "faculty", "canteen_admin", "kitchen", "counter"]),
  canteenId: z.string().uuid().optional(),
});
const userStatusSchema = z.object({ op: z.literal("status"), userId: z.string().uuid(), active: z.boolean() });
const refundSchema = z.object({ refundId: z.string().uuid() });
const complaintSchema = z.object({ complaintId: z.string().uuid(), resolution: z.string().trim().min(3, "Add a short resolution note").max(500) });
const settingsSchema = z.object({
  convenienceFee: z.number().int().min(0).max(100).optional(),
  paymentWindowMinutes: z.number().int().min(1).max(60).optional(),
  demoAlwaysOpen: z.boolean().optional(),
  platformOpen: z.boolean().optional(),
});
const demoSchema = z.object({ op: z.enum(["rush", "reset"]), canteenId: z.string().uuid().optional() });

export const POST = route<{ section: string }>(async (req, { section }) => {
  const actor = await requireUser("super");
  rateLimit(req, "super", 120, 60_000, actor.id);
  const store = db();
  const body = await req.json();
  const log = (action: string, entity: string, entityId?: string, detail?: string, canteenId?: string) =>
    audit({ actorId: actor.id, actorName: actor.name, action, entity, entityId, detail, canteenId });

  switch (section) {
    case "canteens": {
      const { canteenId, suspended } = canteenSchema.parse(body);
      const canteen = store.canteens.find((c) => c.id === canteenId);
      if (!canteen) throw new ApiError(404, "Canteen not found.");
      canteen.suspended = suspended;
      save();
      log(suspended ? "canteen.suspend" : "canteen.activate", "canteen", canteen.id, canteen.name, canteen.id);
      publish({ type: "canteen", canteenId: canteen.id });
      return;
    }
    case "users": {
      if (body?.op === "create") {
        const input = newUserSchema.parse(body);
        const staffRole = ["canteen_admin", "kitchen", "counter"].includes(input.role);
        if (staffRole && !store.canteens.some((c) => c.id === input.canteenId)) throw new ApiError(400, "Staff accounts must be assigned to a canteen.");
        if (store.users.some((u) => u.email.toLowerCase() === input.email)) throw new ApiError(409, "An account with this email already exists.");
        const user = { id: crypto.randomUUID(), name: input.name, email: input.email, role: input.role as Role, canteenId: staffRole ? input.canteenId : undefined, active: true, passwordHash: hashPassword(input.password), createdAt: new Date().toISOString() };
        store.users.push(user);
        save();
        log("user.create", "user", user.id, `${user.email} as ${user.role}`, user.canteenId);
        return { id: user.id };
      }
      const { userId, active } = userStatusSchema.parse(body);
      const user = store.users.find((u) => u.id === userId);
      if (!user) throw new ApiError(404, "User not found.");
      if (user.id === actor.id) throw new ApiError(400, "You can't suspend your own account.");
      user.active = active;
      save();
      log(active ? "user.activate" : "user.suspend", "user", user.id, user.email, user.canteenId);
      return;
    }
    case "settlements": {
      const input = settlementSchema.parse(body);
      if (input.op === "remove") return removeSettlement(actor, input.settlementId);
      return recordSettlement(actor, input);
    }
    case "refunds": {
      const { refundId } = refundSchema.parse(body);
      return processRefund(actor, refundId);
    }
    case "complaints": {
      const { complaintId, resolution } = complaintSchema.parse(body);
      const complaint = store.complaints.find((c) => c.id === complaintId);
      if (!complaint) throw new ApiError(404, "Complaint not found.");
      complaint.status = "resolved";
      complaint.resolution = resolution;
      complaint.resolvedAt = new Date().toISOString();
      store.notifications.push({ id: crypto.randomUUID(), userId: complaint.customerId, orderId: complaint.orderId, title: "Complaint resolved", body: resolution, read: false, createdAt: complaint.resolvedAt });
      save();
      log("complaint.resolve", "complaint", complaint.id, complaint.subject, complaint.canteenId);
      publish({ type: "notification", customerId: complaint.customerId });
      return;
    }
    case "settings": {
      const changes = settingsSchema.parse(body);
      Object.assign(store.settings, changes);
      save();
      log("settings.update", "platform_settings", undefined, JSON.stringify(changes));
      for (const c of store.canteens) publish({ type: "canteen", canteenId: c.id });
      return { settings: store.settings };
    }
    case "demo": {
      if (process.env.DEMO_MODE === "false") throw new ApiError(404, "Not found");
      const { op, canteenId } = demoSchema.parse(body);
      if (op === "reset") {
        for (const c of resetDb().canteens) publish({ type: "canteen", canteenId: c.id });
        return { reset: true };
      }
      // Sends real orders down the real pipeline, so every screen reacts as it would at lunchtime.
      const targets = canteenId ? store.canteens.filter((c) => c.id === canteenId) : store.canteens;
      const customers = store.users.filter((u) => u.role === "student" && u.email !== "student@alliance.edu.in");
      let created = 0;
      for (const canteen of targets) {
        if (canteenState(canteen) !== "open") continue;
        const menu = store.items.filter((i) => i.canteenId === canteen.id && i.enabled && !i.soldOut);
        for (let n = 0; n < 3 && menu.length; n++) {
          const customer = customers[Math.floor(Math.random() * customers.length)];
          const item = menu[Math.floor(Math.random() * menu.length)];
          const saved = store.carts[customer.id];
          store.carts[customer.id] = { canteenId: canteen.id, lines: [{ id: crypto.randomUUID(), itemId: item.id, qty: 1 + Math.floor(Math.random() * 2), optionIds: [] }] };
          recordDemoPayment(createPendingOrder(customer, "asap"));
          if (saved) store.carts[customer.id] = saved;
          created++;
        }
      }
      log("demo.rush", "platform", undefined, `${created} orders`);
      return { created };
    }
    default:
      throw new ApiError(404, "Unknown section");
  }
});
