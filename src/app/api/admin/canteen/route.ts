import { z } from "zod";
import { requireUser } from "@/lib/auth";
import { audit, db, save } from "@/lib/db";
import { publish } from "@/lib/events";
import { ApiError, route } from "@/lib/http";
import { merchantCreds, merchantRecord, paytmEnv } from "@/lib/paytm/config";
import type { Canteen } from "@/lib/types";
import { paymentProvider, upiPayee } from "@/lib/upi";
import { canteenView } from "@/lib/views";

const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM");
const schema = z.object({
  paused: z.boolean().optional(),
  openTime: time.optional(),
  closeTime: time.optional(),
  prepMinutes: z.number().int().min(1).max(120).optional(),
  tagline: z.string().trim().min(2).max(120).optional(),
  paytm: z.object({
    mid: z.string().trim().regex(/^[A-Za-z0-9]{5,40}$/, "The Merchant ID (MID) is letters and numbers, from your Paytm dashboard"),
    website: z.string().trim().regex(/^[A-Za-z0-9_]{2,40}$/, "Enter the website name from your Paytm dashboard"),
    // Paytm's checksum uses AES-128, so a merchant key is exactly 16 characters. Leave it out to keep the saved one.
    key: z.string().trim().length(16, "The merchant key is 16 characters, from your Paytm dashboard").optional(),
  }).optional(),
});

/** What the settings page may see. The merchant key itself never leaves the server. */
function paytmView(canteen: Canteen) {
  const p = canteen.paytm;
  return {
    env: paytmEnv(),
    connected: Boolean(p && merchantCreds(canteen)),
    mid: p?.mid ?? "",
    website: p?.website ?? "",
    keyLast4: p?.keyLast4 ?? null,
    demo: Boolean(p?.mid.startsWith("AUFDEMO")),
    updatedAt: p?.updatedAt ?? null,
  };
}

const settingsView = (canteen: Canteen) => ({
  ...canteenView(canteen), paused: canteen.paused, suspended: canteen.suspended, paytm: paytmView(canteen),
  payments: { provider: paymentProvider(), upiId: upiPayee()?.id ?? null, payeeName: upiPayee()?.name ?? null },
});

async function mine() {
  const user = await requireUser("admin");
  const canteen = db().canteens.find((c) => c.id === user.canteenId);
  if (!canteen) throw new ApiError(404, "No canteen is assigned to this account.");
  return { user, canteen };
}

export const GET = route(async () => {
  const { canteen } = await mine();
  return settingsView(canteen);
});

export const PATCH = route(async (req) => {
  const { user, canteen } = await mine();
  const body = schema.parse(await req.json());
  const open = body.openTime ?? canteen.openTime;
  const close = body.closeTime ?? canteen.closeTime;
  if (open >= close) throw new ApiError(400, "Closing time must be after opening time.");
  const { paytm, ...rest } = body;
  // Where the money goes is the most sensitive setting, so its change is logged on its own, key masked.
  if (paytm) {
    const key = paytm.key ?? (canteen.paytm?.mid === paytm.mid ? merchantCreds(canteen)?.key : undefined);
    if (!key) throw new ApiError(400, "Enter the merchant key for this MID.");
    const before = canteen.paytm ? `${canteen.paytm.mid} (key ••••${canteen.paytm.keyLast4})` : "none";
    canteen.paytm = merchantRecord(paytm.mid, paytm.website, key);
    audit({ actorId: user.id, actorName: user.name, action: "canteen.paytm_change", entity: "canteen", entityId: canteen.id, detail: `${before} → ${paytm.mid} (key ••••${canteen.paytm.keyLast4}, website ${paytm.website})`, canteenId: canteen.id });
  }
  Object.assign(canteen, rest);
  save();
  if (Object.keys(rest).length) audit({ actorId: user.id, actorName: user.name, action: "canteen.update", entity: "canteen", entityId: canteen.id, detail: JSON.stringify(rest), canteenId: canteen.id });
  publish({ type: "canteen", canteenId: canteen.id });
  return settingsView(canteen);
});
