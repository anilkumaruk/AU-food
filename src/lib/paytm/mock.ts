import crypto from "node:crypto";
import PaytmChecksum from "paytmchecksum";
import { db } from "../db";
import { merchantCreds } from "./config";

// A stand-in for Paytm's servers, used only when PAYTM_ENV=mock. It speaks the same JSON as the real
// endpoints and signs with the real checksum library, so everything above it runs unchanged.

type MockStatus = "PENDING" | "TXN_SUCCESS" | "TXN_FAILURE";

interface MockTxn {
  mid: string;
  orderId: string;
  amount: string;
  token: string;
  txnId: string;
  status: MockStatus;
  bankTxnId?: string;
  message: string;
  createdAt: string;
}

const g = globalThis as unknown as { __aufMockPaytm?: Map<string, MockTxn> };
const txns = () => (g.__aufMockPaytm ??= new Map());

function keyFor(mid: string) {
  const canteen = db().canteens.find((c) => c.paytm?.mid === mid);
  return canteen ? { canteen, key: merchantCreds(canteen)?.key } : null;
}

const result = (resultStatus: string, resultCode: string, resultMsg: string) => ({ resultStatus, resultCode, resultMsg });
const reply = (body: object) => JSON.stringify({ head: { responseTimestamp: String(Date.now()), version: "v1" }, body });

export async function mockPaytm(path: string, payloadText: string): Promise<string> {
  const { head, body } = JSON.parse(payloadText);
  const merchant = keyFor(body?.mid);

  if (path === "/theia/api/v1/initiateTransaction") {
    if (!merchant?.key || !PaytmChecksum.verifySignature(JSON.stringify(body), merchant.key, head?.signature)) {
      return reply({ resultInfo: result("F", "MOCK_CHECKSUM", "Checksum provided is invalid") });
    }
    if (txns().has(body.orderId)) return reply({ resultInfo: result("F", "MOCK_DUPLICATE", "Order ID already used") });
    const txn: MockTxn = {
      mid: body.mid, orderId: body.orderId, amount: body.txnAmount.value, token: crypto.randomBytes(16).toString("hex"),
      txnId: `MOCK${Date.now()}${crypto.randomInt(1e6, 1e7)}`, status: "PENDING", message: "Pending", createdAt: new Date().toISOString(),
    };
    txns().set(txn.orderId, txn);
    return reply({ resultInfo: result("S", "0000", "Success"), txnToken: txn.token });
  }

  if (path === "/theia/api/v1/processTransaction") {
    const txn = txns().get(body.orderId);
    if (!txn || txn.token !== head?.txnToken) return reply({ resultInfo: result("F", "MOCK_TOKEN", "Invalid txn token") });
    if (body.paymentMode !== "UPI_INTENT") return reply({ resultInfo: result("F", "MOCK_MODE", "Only UPI_INTENT is simulated") });
    // Real Paytm returns a upi:// link. The mock opens a simulated UPI app inside AU Food instead.
    const deepLink = `/mock-paytm/${encodeURIComponent(txn.orderId)}?t=${txn.token}`;
    return reply({ resultInfo: result("S", "0000", "Success"), deepLinkInfo: { deepLink, orderId: txn.orderId, cashierRequestId: crypto.randomUUID(), transId: txn.txnId } });
  }

  if (path === "/v3/order/status") {
    if (!merchant?.key || !PaytmChecksum.verifySignature(JSON.stringify(body), merchant.key, head?.signature)) {
      return reply({ resultInfo: result("F", "MOCK_CHECKSUM", "Checksum provided is invalid") });
    }
    const txn = txns().get(body.orderId);
    const statusBody = txn && txn.mid === body.mid
      ? JSON.stringify({
          resultInfo: result(txn.status, txn.status === "TXN_SUCCESS" ? "01" : txn.status === "PENDING" ? "402" : "MOCK_FAIL", txn.message),
          txnId: txn.txnId, bankTxnId: txn.bankTxnId ?? "", orderId: txn.orderId, txnAmount: txn.amount, txnType: "SALE",
          gatewayName: "MOCK", bankName: "Mock Bank", mid: txn.mid, paymentMode: "UPI", refundAmt: "0.00", txnDate: txn.createdAt,
        })
      : JSON.stringify({ resultInfo: result("NO_RECORD_FOUND", "MOCK_NONE", "No record found") });
    const signature = await PaytmChecksum.generateSignature(statusBody, merchant.key);
    return `{"head":${JSON.stringify({ responseTimestamp: String(Date.now()), version: "v1", signature })},"body":${statusBody}}`;
  }

  return reply({ resultInfo: result("F", "MOCK_PATH", `Unknown path ${path}`) });
}

// ---------------------------------------------------------------- the simulated UPI app

export function mockTxn(orderId: string, token: string) {
  const txn = txns().get(orderId);
  return txn && txn.token === token ? txn : null;
}

export type MockOutcome = "success" | "failure" | "cancel" | "success_no_webhook";

/** Finishes a simulated payment. Returns the webhook Paytm would send (form fields), or null when it is "lost". */
export async function completeMockTxn(txn: MockTxn, outcome: MockOutcome): Promise<Record<string, string> | null> {
  if (txn.status !== "PENDING") return null;
  if (outcome === "success" || outcome === "success_no_webhook") {
    txn.status = "TXN_SUCCESS";
    txn.message = "Txn Success";
    txn.bankTxnId = String(crypto.randomInt(100000, 999999)) + String(crypto.randomInt(100000, 999999));
  } else {
    txn.status = "TXN_FAILURE";
    txn.message = outcome === "cancel" ? "Payment cancelled in the UPI app" : "Payment declined by the bank";
  }
  if (outcome === "success_no_webhook") return null;
  return mockWebhook(txn);
}

export async function mockWebhook(txn: MockTxn, override: Partial<Record<string, string>> = {}) {
  const params: Record<string, string> = {
    BANKNAME: "Mock Bank", BANKTXNID: txn.bankTxnId ?? "", CURRENCY: "INR", GATEWAYNAME: "MOCK", MID: txn.mid, ORDERID: txn.orderId,
    PAYMENTMODE: "UPI", RESPCODE: txn.status === "TXN_SUCCESS" ? "01" : "MOCK_FAIL", RESPMSG: txn.message, STATUS: txn.status,
    TXNAMOUNT: txn.amount, TXNDATE: txn.createdAt, TXNID: txn.txnId,
    ...override,
  } as Record<string, string>;
  const key = keyFor(txn.mid)?.key;
  if (!key) return null;
  params.CHECKSUMHASH = await PaytmChecksum.generateSignature(params, key);
  return params;
}
