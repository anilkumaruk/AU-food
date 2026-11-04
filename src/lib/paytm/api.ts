import crypto from "node:crypto";
import PaytmChecksum from "paytmchecksum";
import { db, save } from "../db";
import type { PaymentLog } from "../types";
import { paytmEnv, paytmHost, type MerchantCreds } from "./config";
import { mockPaytm } from "./mock";

// Request and response shapes follow paytmpayments.com/docs: Initiate Transaction, Process Transaction
// (paymentMode UPI_INTENT) and Transaction Status (/v3/order/status). Nothing here is guessed beyond those pages.

export class PaytmError extends Error {}

// ---------------------------------------------------------------- logging, with secrets masked

const SECRET_FIELD = /signature|checksum|token|key/i;

export function mask(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(mask);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, SECRET_FIELD.test(k) && typeof v === "string" ? `•••• (${v.length} chars)` : mask(v)]));
  }
  return value;
}

export function logPayment(entry: Omit<PaymentLog, "id" | "at" | "data"> & { data: unknown }) {
  const store = db();
  store.paymentLogs.push({ ...entry, id: crypto.randomUUID(), at: new Date().toISOString(), data: JSON.stringify(mask(entry.data)) });
  if (store.paymentLogs.length > 2000) store.paymentLogs.splice(0, store.paymentLogs.length - 2000);
  save();
}

// ---------------------------------------------------------------- transport

interface CallMeta { kind: PaymentLog["kind"]; canteenId?: string; gatewayOrderId: string }

async function post(path: string, mid: string, orderId: string, payload: object, meta: CallMeta): Promise<{ text: string; json: any }> {
  const query = path === "/v3/order/status" ? "" : `?mid=${encodeURIComponent(mid)}&orderId=${encodeURIComponent(orderId)}`;
  logPayment({ ...meta, direction: "out", ok: true, summary: `POST ${path}`, data: payload });
  let text: string;
  try {
    if (paytmEnv() === "mock") {
      text = await mockPaytm(path, JSON.stringify(payload));
    } else {
      const res = await fetch(`${paytmHost()}${path}${query}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(15_000),
      });
      text = await res.text();
    }
  } catch (e) {
    logPayment({ ...meta, direction: "in", ok: false, summary: `No response from Paytm: ${(e as Error).message}`, data: {} });
    throw new PaytmError("Couldn't reach Paytm.");
  }
  let json: any = null;
  try { json = JSON.parse(text); } catch { /* logged below */ }
  const info = json?.body?.resultInfo;
  logPayment({ ...meta, direction: "in", ok: Boolean(json), summary: info ? `${info.resultStatus} ${info.resultCode ?? ""} ${info.resultMsg ?? ""}`.trim() : "Unreadable response", data: json ?? { raw: text.slice(0, 500) } });
  if (!json) throw new PaytmError("Paytm sent an unreadable response.");
  return { text, json };
}

/** The exact characters of a top-level member, so a response signature is checked against what Paytm signed. */
export function rawMember(text: string, name: string): string | null {
  const start = text.indexOf(`"${name}"`);
  if (start < 0) return null;
  let i = text.indexOf(":", start) + 1;
  while (/\s/.test(text[i])) i++;
  if (text[i] !== "{") return null;
  let depth = 0;
  let inString = false;
  for (let j = i; j < text.length; j++) {
    const ch = text[j];
    if (inString) {
      if (ch === "\\") j++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) return text.slice(i, j + 1);
  }
  return null;
}

/** PaytmChecksum throws on malformed input (for example a key that isn't 16 bytes); treat that as a failed check. */
export function verifyChecksum(params: string | Record<string, string>, key: string, checksum: string | undefined) {
  if (!checksum) return false;
  try {
    return PaytmChecksum.verifySignature(typeof params === "string" ? params : { ...params }, key, checksum) === true;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------- the three calls

export async function initiateTransaction(creds: MerchantCreds, args: { orderId: string; amount: string; custId: string; callbackUrl?: string; canteenId: string }) {
  const body = {
    requestType: "Payment",
    mid: creds.mid,
    websiteName: creds.website,
    orderId: args.orderId,
    ...(args.callbackUrl ? { callbackUrl: args.callbackUrl } : {}),
    txnAmount: { value: args.amount, currency: "INR" },
    userInfo: { custId: args.custId },
  };
  const signature = await PaytmChecksum.generateSignature(JSON.stringify(body), creds.key);
  const { json } = await post("/theia/api/v1/initiateTransaction", creds.mid, args.orderId, { body, head: { channelId: "WAP", signature } }, { kind: "initiate", canteenId: args.canteenId, gatewayOrderId: args.orderId });
  const info = json.body?.resultInfo;
  if (info?.resultStatus !== "S" || typeof json.body?.txnToken !== "string") throw new PaytmError(info?.resultMsg ?? "Paytm didn't start the payment.");
  return json.body.txnToken as string;
}

export async function processUpiIntent(creds: MerchantCreds, args: { orderId: string; txnToken: string; canteenId: string }) {
  const payload = {
    head: { txnToken: args.txnToken, channelId: "WAP" },
    body: { requestType: "NATIVE", mid: creds.mid, orderId: args.orderId, paymentMode: "UPI_INTENT" },
  };
  const { json } = await post("/theia/api/v1/processTransaction", creds.mid, args.orderId, payload, { kind: "process", canteenId: args.canteenId, gatewayOrderId: args.orderId });
  const deepLink = json.body?.deepLinkInfo?.deepLink;
  if (typeof deepLink !== "string" || !deepLink) throw new PaytmError(json.body?.resultInfo?.resultMsg ?? "Paytm didn't return a UPI link.");
  return deepLink;
}

export interface PaytmTxnResult {
  status: string;
  mid: string;
  orderId: string;
  txnId?: string;
  bankTxnId?: string;
  amount?: string;
  paymentMode?: string;
  message?: string;
}

/** Transaction Status API. Returns null when the response signature doesn't verify, so it is never acted on. */
export async function transactionStatus(creds: MerchantCreds, args: { orderId: string; canteenId: string }): Promise<PaytmTxnResult | null> {
  const body = { mid: creds.mid, orderId: args.orderId };
  const signature = await PaytmChecksum.generateSignature(JSON.stringify(body), creds.key);
  const meta = { kind: "status" as const, canteenId: args.canteenId, gatewayOrderId: args.orderId };
  const { text, json } = await post("/v3/order/status", creds.mid, args.orderId, { body, head: { signature } }, meta);
  const rawBody = rawMember(text, "body");
  if (!rawBody || !verifyChecksum(rawBody, creds.key, json.head?.signature)) {
    logPayment({ ...meta, direction: "in", ok: false, summary: "Status response signature did not verify; ignored", data: {} });
    return null;
  }
  const b = json.body ?? {};
  return {
    status: b.resultInfo?.resultStatus, mid: b.mid, orderId: b.orderId, txnId: b.txnId, bankTxnId: b.bankTxnId,
    amount: b.txnAmount, paymentMode: b.paymentMode, message: b.resultInfo?.resultMsg,
  };
}
