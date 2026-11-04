// End-to-end check of the AU Food backend. Start the app with simulated Paytm and a short poll, then:
//   PAYTM_ENV=mock PAYTM_POLL_SECONDS=2 npm start
//   BASE=http://localhost:3000 DB=data/db.json npm run test:e2e
// QUICK=1 skips the payment-window expiry check, which waits just over a minute.
import crypto from "node:crypto";
import fs from "node:fs";
import PaytmChecksum from "paytmchecksum";

const BASE = process.env.BASE ?? "http://localhost:3000";
const DB = process.env.DB ?? "data/db.json";

let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) passed++;
  else failures.push(`${name} ${detail}`);
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok ? "" : ` ${detail}`}`);
}

class Client {
  jar = new Map();
  async req(path, { method, body, headers = {}, raw } = {}) {
    const res = await fetch(BASE + path, {
      method: method ?? (body !== undefined || raw !== undefined ? "POST" : "GET"),
      redirect: "manual",
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers },
      body: raw ?? (body !== undefined ? JSON.stringify(body) : undefined),
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      this.jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text, location: res.headers.get("location") };
  }
  async demo(as, canteen) {
    const r = await this.req(`/api/auth/demo?as=${as}${canteen ? `&canteen=${canteen}` : ""}`);
    if (r.status !== 303) throw new Error(`demo login failed for ${as}: ${r.status}`);
    return this;
  }
}

const student = await new Client().demo("student");
const faculty = await new Client().demo("faculty");
const kitchen = await new Client().demo("kitchen", "aromos");
const counter = await new Client().demo("counter", "aromos");
const admin = await new Client().demo("admin", "aromos");
const otherKitchen = await new Client().demo("kitchen", "alfresco");
const otherCounter = await new Client().demo("counter", "alfresco");
const otherAdmin = await new Client().demo("admin", "alfresco");
const superAdmin = await new Client().demo("super");
const anon = new Client();

// Leave the platform in a known state.
await superAdmin.req("/api/super/demo", { body: { op: "reset" } });

// The simulated Paytm merchants are public on purpose (src/lib/paytm/config.ts demoMerchant), so this
// test can sign webhooks exactly as Paytm would, with Paytm's own checksum library.
const demoMerchant = (slug) => ({
  mid: `AUFDEMO${slug.replace(/[^a-z]/g, "").toUpperCase().slice(0, 8)}01`,
  key: crypto.createHash("sha256").update(`aufood-mock-merchant:${slug}`).digest("base64url").slice(0, 16),
});
const AROMOS = demoMerchant("aromos");
const ALFRESCO = demoMerchant("alfresco");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The open Paytm attempt for an order, read from the deep link the payment page gets. */
async function attempt(client, orderId) {
  const o = (await client.req(`/api/orders/${orderId}`)).json;
  const m = o.pay?.deepLink?.match(/^\/mock-paytm\/([^?]+)\?t=([0-9a-f]+)$/);
  return m ? { gw: decodeURIComponent(m[1]), t: m[2], order: o } : { order: o };
}
const simulate = (a, outcome) => anon.req(`/api/paytm-mock/${encodeURIComponent(a.gw)}`, { body: { t: a.t, outcome } });
async function webhookParams(merchant, fields) {
  const params = { BANKNAME: "Test Bank", BANKTXNID: "", CURRENCY: "INR", GATEWAYNAME: "MOCK", MID: merchant.mid, PAYMENTMODE: "UPI", RESPCODE: "01", RESPMSG: "Txn Success", STATUS: "TXN_SUCCESS", TXNDATE: new Date().toISOString(), TXNID: `T${Date.now()}`, ...fields };
  params.CHECKSUMHASH = await PaytmChecksum.generateSignature(params, merchant.key);
  return params;
}
const webhook = (params) => anon.req("/api/payments/paytm/webhook", { raw: new URLSearchParams(params).toString(), headers: { "Content-Type": "application/x-www-form-urlencoded" } });
const checkout = async (client, items) => {
  await client.req("/api/cart", { body: { op: "clear" } });
  for (const [itemId, qty] of items) await client.req("/api/cart", { body: { op: "add", itemId, qty } });
  return (await client.req("/api/orders", { body: { pickup: "asap" } })).json;
};
const paid = async (client, items) => {
  const o = await checkout(client, items);
  await simulate(await attempt(client, o.orderId), "success");
  return o;
};

console.log("\nAccess control");
check("customer API rejects anonymous", (await anon.req("/api/customer/home")).status === 401);
check("staff API rejects anonymous", (await anon.req("/api/staff/orders")).status === 401);
check("super API rejects anonymous", (await anon.req("/api/super/overview")).status === 401);
check("super API rejects canteen admin", (await admin.req("/api/super/overview")).status === 401);
check("staff API rejects customers", (await student.req("/api/staff/orders")).status === 401);
const tampered = new Client();
tampered.jar.set("auf_super", "eyJ1aWQiOiJ4In0.forged");
check("forged session cookie rejected", (await tampered.req("/api/super/overview")).status === 401);
const badLogin = await anon.req("/api/auth/login", { body: { email: "super@aufood.demo", password: "wrong-password" } });
check("wrong password rejected", badLogin.status === 401);
check("outside email domain can't register", (await anon.req("/api/auth/register", { body: { name: "Mallory", email: "m@gmail.com", password: "longenough1" } })).status === 400);

const shared = await new Client().demo("kitchen", "alfresco");
await shared.demo("counter", "aromos");
await shared.demo("admin", "savi-sanidhi");
const asSurface = async (s) => (await shared.req("/api/staff/orders", { headers: { "x-auf-surface": s } })).json;
check("shared browser: kitchen tab stays on its canteen", (await asSurface("kitchen")).canteen.name === "Alfresco");
check("shared browser: counter tab stays on its canteen", (await asSurface("counter")).canteen.name === "Aromos");
check("shared browser: admin tab stays on its canteen", (await asSurface("admin")).canteen.name === "Savi Sanidhi");
check("shared browser: kitchen tab can't see customer names", (await asSurface("kitchen")).orders.every((o) => o.customer === undefined));
check("shared browser: a surface can't act beyond its own routes", (await shared.req("/api/admin/menu", { headers: { "x-auf-surface": "kitchen" } })).status === 401);

console.log("\nCatalogue");
const home = (await student.req("/api/customer/home")).json;
check("five canteens listed", home.canteens.length === 5, `got ${home.canteens.length}`);
const names = home.canteens.map((c) => c.name);
for (const n of ["Aromos", "Savi Sanidhi", "Alfresco", "Admin Block"]) check(`canteen present: ${n}`, names.includes(n));
const aromos = (await student.req("/api/customer/canteens/aromos")).json;
const alfresco = (await student.req("/api/customer/canteens/alfresco")).json;
check("menu only shows that canteen's items", aromos.items.every((i) => i.canteenId === aromos.canteen.id));
const dosa = aromos.items.find((i) => i.name === "Masala Dosa");
const idli = aromos.items.find((i) => i.name === "Idli Vada");
const coffee = aromos.items.find((i) => i.name === "Filter Coffee");
const burger = alfresco.items.find((i) => i.name === "Veg Burger");

console.log("\nCart rules");
await student.req("/api/cart", { body: { op: "clear" } });
await student.req("/api/cart", { body: { op: "add", itemId: dosa.id, qty: 1, price: 1, total: 1, unitPrice: 1 } });
let cart = (await student.req("/api/cart")).json;
check("client-sent price ignored", cart.subtotal === dosa.price, `subtotal ${cart.subtotal}`);
check("fee displayed as ₹5", cart.fee === 5);
check("₹60 + ₹5 = ₹65", cart.total === 65, `total ${cart.total}`);
await student.req("/api/cart", { body: { op: "add", itemId: idli.id, qty: 2 } });
await student.req("/api/cart", { body: { op: "add", itemId: coffee.id, qty: 1 } });
cart = (await student.req("/api/cart")).json;
check("fee is per order, not per item", cart.fee === 5 && cart.total === 60 + 90 + 20 + 5, `total ${cart.total}`);
const cross = await student.req("/api/cart", { body: { op: "add", itemId: burger.id, qty: 1 } });
check("second canteen blocked in one cart", cross.status === 409 && cross.json.code === "CART_OTHER_CANTEEN");
check("absurd quantity rejected", (await student.req("/api/cart", { body: { op: "add", itemId: dosa.id, qty: 9999 } })).status === 400);
const addon = dosa.groups.find((g) => g.name === "Add-ons").options.find((o) => o.name === "Cheese");
await faculty.req("/api/cart", { body: { op: "clear" } });
await faculty.req("/api/cart", { body: { op: "add", itemId: dosa.id, qty: 1, optionIds: [addon.id] } });
check("customisation price comes from server", (await faculty.req("/api/cart")).json.subtotal === 80);
check("unknown customisation rejected", (await faculty.req("/api/cart", { body: { op: "add", itemId: dosa.id, optionIds: [crypto.randomUUID()] } })).status === 400);
await faculty.req("/api/cart", { body: { op: "clear" } });

console.log("\nCheckout and Paytm payment");
await student.req("/api/cart", { body: { op: "clear" } });
await student.req("/api/cart", { body: { op: "add", itemId: dosa.id, qty: 1, instructions: "No onions please" } });
const co = (await student.req("/api/orders", { body: { pickup: "asap", total: 1, subtotal: 1, fee: 0 } })).json;
check("client total ignored at checkout", co.total === 65 && co.subtotal === 60 && co.fee === 5, JSON.stringify(co));
const orderUrl = `/api/orders/${co.orderId}`;
let a1 = await attempt(student, co.orderId);
check("checkout opens a Paytm UPI payment", Boolean(a1.gw && a1.t), JSON.stringify(a1.order.pay));
check("Paytm order ID is the AU Food order number", a1.gw === `${co.number}-1`, a1.gw);
check("QR code of the UPI link for laptops", a1.order.pay.qr?.startsWith("data:image/png"));
check("payment page knows when the window closes", new Date(a1.order.pay.expiresAt) > new Date());
check("unpaid order has no token", !a1.order.token && !a1.order.qr);
check("unpaid order hidden from kitchen", !(await kitchen.req("/api/staff/orders")).json.orders.some((o) => o.id === co.orderId));
check("others can't start payment on your order", (await faculty.req(orderUrl, { body: { op: "pay" } })).status === 404);
check("Pay again reuses the open attempt", (await student.req(orderUrl, { body: { op: "pay" } })).json.deepLink?.includes(encodeURIComponent(a1.gw)));

let plogs = (await superAdmin.req("/api/super/payments")).json.logs;
const initLog = plogs.find((l) => l.kind === "initiate" && l.direction === "out" && l.gatewayOrderId === a1.gw);
check("Paytm request logged", Boolean(initLog));
check("logged request has the server's amount", initLog?.data.includes('"value":"65.00"'));
check("logged signature is masked", initLog && !/"signature":"[A-Za-z0-9+/=]{20,}"/.test(initLog.data) && initLog.data.includes("••••"));
check("merchant key never logged", !JSON.stringify(plogs).includes(AROMOS.key));

const txnAmount = "65.00";
const forged = await webhookParams({ mid: AROMOS.mid, key: "AAAAAAAAAAAAAAAA" }, { ORDERID: a1.gw, TXNAMOUNT: txnAmount });
check("webhook with a bad checksum rejected", (await webhook(forged)).status === 400);
const { CHECKSUMHASH: _drop, ...unsigned } = forged;
check("webhook without a checksum rejected", (await webhook(unsigned)).status === 400);
check("webhook signed for another canteen's MID rejected", (await webhook(await webhookParams(ALFRESCO, { ORDERID: a1.gw, TXNAMOUNT: txnAmount }))).status === 400);
check("order still unpaid after forgeries", (await student.req(orderUrl)).json.status === "payment_pending");
check("bad webhooks are logged", (await superAdmin.req("/api/super/logs")).json.logs.some((l) => l.action === "payment.bad_checksum"));

check("bank declines: mock Paytm reports failure", (await simulate(a1, "failure")).json.status === "TXN_FAILURE");
let po = (await student.req(orderUrl)).json;
check("failed payment doesn't place the order", po.status === "payment_pending" && po.payment.status === "failed" && !po.token);
check("failure reason shown", /declined/i.test(po.payment.failureReason ?? ""), po.payment.failureReason);
check("cart survives a failed payment", (await student.req("/api/cart")).json.count === 1);
check("Try again opens a new Paytm attempt", (await student.req(orderUrl, { body: { op: "pay" } })).json.deepLink?.includes(encodeURIComponent(`${co.number}-2`)));

const a2 = await attempt(student, co.orderId);
const shortPaid = await webhookParams(AROMOS, { ORDERID: a2.gw, TXNAMOUNT: "1.00", BANKTXNID: "111122223333" });
await webhook(shortPaid);
po = (await student.req(orderUrl)).json;
check("amount mismatch doesn't place the order", po.status === "payment_pending" && !po.token);
check("amount mismatch is flagged", (await superAdmin.req("/api/super/logs")).json.logs.some((l) => l.action === "payment.amount_mismatch" && l.detail.includes("₹1.00")));
check("a mismatched attempt can't be paid later", (await webhook(await webhookParams(AROMOS, { ORDERID: a2.gw, TXNAMOUNT: txnAmount }))).json.status === "rejected");
await student.req(orderUrl, { body: { op: "pay" } });
const a3 = await attempt(student, co.orderId);

// Open live streams before the money arrives, to prove pushes reach the right people.
function listen(client, path) {
  const ctrl = new AbortController();
  const seen = [];
  const ready = fetch(BASE + path, { signal: ctrl.signal, headers: { cookie: [...client.jar].map(([k, v]) => `${k}=${v}`).join("; ") } }).then(async (res) => {
    const reader = res.body.getReader();
    const dec = new TextDecoder();
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        seen.push(dec.decode(value));
      }
    } catch {}
  }).catch(() => {});
  return { seen, stop: () => ctrl.abort(), ready };
}
const streams = {
  student: listen(student, "/api/events?surface=customer"),
  faculty: listen(faculty, "/api/events?surface=customer"),
  kitchen: listen(kitchen, "/api/events?surface=kitchen"),
  otherKitchen: listen(otherKitchen, "/api/events?surface=kitchen"),
  counter: listen(counter, "/api/events?surface=counter"),
  admin: listen(admin, "/api/events?surface=admin"),
  display: listen(anon, "/api/events?display=aromos"),
  otherDisplay: listen(anon, "/api/events?display=alfresco"),
};
await sleep(400);

check("UPI payment succeeds at Paytm", (await simulate(a3, "success")).json.status === "TXN_SUCCESS");
await sleep(300);
const hasOrder = (s) => s.seen.join("").includes(co.orderId);
check("live: customer notified", hasOrder(streams.student));
check("live: kitchen notified", hasOrder(streams.kitchen));
check("live: counter notified", hasOrder(streams.counter));
check("live: canteen dashboard notified", hasOrder(streams.admin));
check("live: token display notified", hasOrder(streams.display));
check("live: other customer NOT notified", !hasOrder(streams.faculty));
check("live: other canteen NOT notified", !hasOrder(streams.otherKitchen) && !hasOrder(streams.otherDisplay));
check("anonymous can't open a staff stream", (await fetch(`${BASE}/api/events?surface=kitchen`)).status === 401);

let order = (await student.req(orderUrl)).json;
check("paid order is placed", order.status === "placed");
check("token is human-readable", /^A\d{3}$/.test(order.token), order.token);
check("pickup QR generated", order.qr?.startsWith("data:image/png"));
check("order ID unique format", /^AUF-\d{6}-[0-9A-F]{6}$/.test(order.number), order.number);
check("Paytm TXNID saved", order.payment.gatewayPaymentId?.startsWith("MOCK"), order.payment.gatewayPaymentId);
check("UPI reference (UTR) saved", /^\d{12}$/.test(order.payment.utr ?? ""), order.payment.utr);
check("cart cleared after payment", (await student.req("/api/cart")).json.count === 0);
const token = order.token;

const again = await webhookParams(AROMOS, { ORDERID: a3.gw, TXNAMOUNT: txnAmount, TXNID: order.payment.gatewayPaymentId, BANKTXNID: order.payment.utr });
check("duplicate webhook is harmless", (await webhook(again)).json.status === "duplicate");
check("same webhook a third time too", (await webhook(again)).json.status === "duplicate");
check("failure webhook after success ignored", (await webhook(await webhookParams(AROMOS, { ORDERID: a3.gw, TXNAMOUNT: txnAmount, STATUS: "TXN_FAILURE", RESPMSG: "late failure" }))).json.status === "duplicate");
check("webhook for an unknown order ignored", (await webhook(await webhookParams(AROMOS, { ORDERID: "AUF-000000-NOPE-1", TXNAMOUNT: txnAmount }))).json.status === "ignored");
order = (await student.req(orderUrl)).json;
check("token unchanged after duplicates", order.token === token && order.status === "placed");
check("JSON webhook body accepted too", (await anon.req("/api/payments/paytm/webhook", { raw: JSON.stringify(again), headers: { "Content-Type": "application/json" } })).json.status === "duplicate");

console.log("\nPrivacy");
check("other customer can't read the order", (await faculty.req(orderUrl)).status === 404);
const ticket = (await kitchen.req("/api/staff/orders")).json.orders.find((o) => o.id === co.orderId);
check("order reaches kitchen with instructions", ticket?.lines[0].instructions === "No onions please");
check("kitchen ticket hides customer identity", ticket?.customer === undefined);
const adminTicket = (await admin.req("/api/staff/orders")).json.orders.find((o) => o.id === co.orderId);
check("admin sees customer name", adminTicket?.customer?.name === "Ananya Rao");
check("other canteen can't see the order", !(await otherKitchen.req("/api/staff/orders")).json.orders.some((o) => o.id === co.orderId));
const board = await anon.req("/api/display/aromos");
check("token display is public", board.status === 200 && board.json.preparing.includes(token));
check("token display has no personal data", !/Ananya|@alliance|customer|\+91/i.test(board.text));

console.log("\nOrder workflow");
const staff = (c, action, extra = {}) => c.req(`/api/staff/orders/${co.orderId}`, { body: { action, ...extra } });
check("can't skip straight to ready", (await staff(kitchen, "ready")).status === 409);
check("other canteen's kitchen blocked", (await staff(otherKitchen, "accept")).status === 403);
check("customer can't change status", (await student.req(`/api/staff/orders/${co.orderId}`, { body: { action: "accept" } })).status === 401);
check("counter can't start cooking", (await counter.req(`/api/staff/orders/${co.orderId}`, { body: { action: "start" } })).status === 403);
check("counter can't mark ready", (await counter.req(`/api/staff/orders/${co.orderId}`, { body: { action: "ready" } })).status === 403);
check("counter can't reject", (await counter.req(`/api/staff/orders/${co.orderId}`, { body: { action: "reject", reason: "x" } })).status === 403);
check("other canteen's counter can't accept", (await otherCounter.req(`/api/staff/orders/${co.orderId}`, { body: { action: "accept" } })).status === 403);
check("kitchen can't reject (admin only)", (await staff(kitchen, "reject", { reason: "x" })).status === 403);
check("rejecting needs a reason", (await staff(admin, "reject")).status === 400);

const qrPayload = `AUF1.${co.orderId}.`;
const dbNow = () => JSON.parse(fs.readFileSync(DB, "utf8"));
const qrSig = crypto.createHmac("sha256", dbNow().secrets.qr).update(co.orderId).digest("base64url").slice(0, 32);
const qr = qrPayload + qrSig;
let v = (await counter.req("/api/counter/verify", { body: { qr } })).json;
check("counter sees not-ready order", v.checks.paid && !v.checks.ready && !v.canCollect);
check("collection blocked before ready", (await counter.req("/api/counter/collect", { body: { orderId: co.orderId, method: "qr" } })).status === 409);

check("kitchen accepts", (await staff(kitchen, "accept")).json.status === "accepted");
check("double accept blocked", (await staff(kitchen, "accept")).status === 409);
check("customer can't cancel once accepted", (await student.req(orderUrl, { body: { op: "cancel" } })).status === 409);
check("kitchen starts", (await staff(kitchen, "start")).json.status === "preparing");
check("still 'preparing' on the TV", (await anon.req("/api/display/aromos")).json.preparing.includes(token));
check("kitchen marks ready", (await staff(kitchen, "ready")).json.status === "ready");
const tv = (await anon.req("/api/display/aromos")).json;
check("moved to 'ready' on the TV", tv.ready.some((r) => r.token === token) && !tv.preparing.includes(token));

console.log("\nQR pickup");
check("forged QR rejected", (await counter.req("/api/counter/verify", { body: { qr: `${qrPayload}AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA` } })).json.code === "INVALID_QR");
check("garbage QR rejected", (await counter.req("/api/counter/verify", { body: { qr: "https://example.com" } })).json.code === "INVALID_QR");
const wrong = (await otherCounter.req("/api/counter/verify", { body: { qr } })).json;
check("other canteen's counter told it's the wrong canteen", wrong.wrongCanteen === "Aromos" && wrong.canCollect === false);
check("wrong canteen response hides order details", wrong.order === null);
check("other counter can't collect", (await otherCounter.req("/api/counter/collect", { body: { orderId: co.orderId, method: "qr" } })).status === 403);
check("customer can't self-collect", (await student.req("/api/counter/collect", { body: { orderId: co.orderId, method: "qr" } })).status === 401);
check("kitchen can't collect", (await kitchen.req("/api/counter/collect", { body: { orderId: co.orderId, method: "qr" } })).status === 401);
v = (await counter.req("/api/counter/verify", { body: { qr } })).json;
check("all four checks pass at counter", v.canCollect && Object.values(v.checks).every(Boolean), JSON.stringify(v.checks));
const byToken = (await counter.req("/api/counter/verify", { body: { token: token.toLowerCase() } })).json;
check("token lookup works as backup", byToken.order?.id === co.orderId && byToken.canCollect);

const race = await Promise.all([1, 2, 3, 4, 5].map(() => counter.req("/api/counter/collect", { body: { orderId: co.orderId, method: "qr" } })));
check("5 simultaneous collects: exactly 1 wins", race.filter((r) => r.status === 200).length === 1, race.map((r) => r.status).join());
check("duplicates told already collected", race.filter((r) => r.json.code === "ALREADY_COLLECTED").length === 4);
v = (await counter.req("/api/counter/verify", { body: { qr } })).json;
check("re-scan flags already collected", v.checks.notCollected === false && v.canCollect === false);
check("removed from TV after collection", !JSON.stringify((await anon.req("/api/display/aromos")).json).includes(`"${token}"`));
order = (await student.req(orderUrl)).json;
check("customer sees collected", order.status === "collected");
check("QR no longer shown after collection", order.qr === null);
const statuses = order.history.map((h) => h.status).join(">");
check("full timeline recorded", statuses === "payment_pending>placed>accepted>preparing>ready>collected", statuses);
const inbox = (await student.req("/api/notifications")).json;
check("notification per status change", inbox.notifications.filter((n) => n.orderId === co.orderId).length === 5);
check("review accepted once", (await student.req(orderUrl, { body: { op: "review", rating: 5 } })).status === 200 && (await student.req(orderUrl, { body: { op: "review", rating: 1 } })).status === 409);

Object.values(streams).forEach((s) => s.stop());

console.log("\nMenu management");
const adminMenu = (await admin.req("/api/admin/menu")).json;
const editDosa = adminMenu.items.find((i) => i.name === "Masala Dosa");
check("admin changes own price", (await admin.req(`/api/admin/menu/${editDosa.id}`, { method: "PATCH", body: { price: 75 } })).json.price === 75);
check("new price reaches customers", (await student.req("/api/customer/canteens/aromos")).json.items.find((i) => i.name === "Masala Dosa").price === 75);
check("old order keeps its price", (await student.req(orderUrl)).json.subtotal === 60);
check("other canteen can't edit this item", (await otherAdmin.req(`/api/admin/menu/${editDosa.id}`, { method: "PATCH", body: { price: 1 } })).status === 403);
check("negative price rejected", (await admin.req(`/api/admin/menu/${editDosa.id}`, { method: "PATCH", body: { price: -5 } })).status === 400);
await admin.req(`/api/admin/menu/${editDosa.id}`, { method: "PATCH", body: { soldOut: true } });
check("sold-out item can't be added", (await student.req("/api/cart", { body: { op: "add", itemId: dosa.id } })).json.code === "SOLD_OUT");
await admin.req(`/api/admin/menu/${editDosa.id}`, { method: "PATCH", body: { soldOut: false, price: 60 } });
const created = (await admin.req("/api/admin/menu", { body: { name: "Test Sambar", price: 25, categoryId: adminMenu.categories[0].id, description: "t" } })).json;
check("admin adds an item", (await student.req("/api/customer/canteens/aromos")).json.items.some((i) => i.id === created.id));
check("admin removes an item", (await admin.req(`/api/admin/menu/${created.id}`, { method: "DELETE" })).status === 200);

await student.req("/api/cart", { body: { op: "add", itemId: dosa.id, qty: 1 } });
await admin.req("/api/admin/canteen", { method: "PATCH", body: { paused: true } });
check("paused canteen refuses checkout", (await student.req("/api/orders", { body: { pickup: "asap" } })).json.code === "CANTEEN_UNAVAILABLE");
await admin.req("/api/admin/canteen", { method: "PATCH", body: { paused: false } });
const canteenId = aromos.canteen.id;
await superAdmin.req("/api/super/canteens", { body: { canteenId, suspended: true } });
check("suspended canteen hidden", !(await student.req("/api/customer/home")).json.canteens.some((c) => c.id === canteenId));
check("suspended canteen refuses checkout", (await student.req("/api/orders", { body: { pickup: "asap" } })).status === 409);
await superAdmin.req("/api/super/canteens", { body: { canteenId, suspended: false } });
check("past pickup slot refused", (await student.req("/api/orders", { body: { pickup: new Date(Date.now() - 3600_000).toISOString() } })).json.code === "SLOT_UNAVAILABLE");

console.log("\nCounter accept");
const ca = await paid(student, [[dosa.id, 1]]);
const accepted = await counter.req(`/api/staff/orders/${ca.orderId}`, { body: { action: "accept" } });
check("counter accepts a new order", accepted.json.status === "accepted");
check("accept returns what the ticket needs", accepted.json.token && accepted.json.lines?.[0]?.name === "Masala Dosa");
check("second accept blocked, so no second ticket", (await counter.req(`/api/staff/orders/${ca.orderId}`, { body: { action: "accept" } })).status === 409);
check("kitchen sees it as accepted", (await kitchen.req("/api/staff/orders")).json.orders.find((o) => o.id === ca.orderId)?.status === "accepted");

console.log("\nPaytm edge cases");
const cx = await checkout(student, [[coffee.id, 1]]);
await simulate(await attempt(student, cx.orderId), "cancel");
let cxo = (await student.req(`/api/orders/${cx.orderId}`)).json;
check("user cancels in the UPI app: order stays unpaid", cxo.status === "payment_pending" && cxo.payment.status === "failed" && !cxo.token);
check("user cancel explained", /cancelled/i.test(cxo.payment.failureReason ?? ""));
check("can retry after cancelling", Boolean((await student.req(`/api/orders/${cx.orderId}`, { body: { op: "pay" } })).json.deepLink));
await student.req(`/api/orders/${cx.orderId}`, { body: { op: "cancel" } });

const lost = await checkout(student, [[coffee.id, 1]]);
await simulate(await attempt(student, lost.orderId), "success_no_webhook");
let found = false;
for (let i = 0; i < 20 && !found; i++) {
  await sleep(500);
  // Read through the kitchen, which never asks Paytm itself: only the background job can find it.
  found = (await kitchen.req("/api/staff/orders")).json.orders.some((o) => o.id === lost.orderId);
}
check("lost webhook: background status check places the order", found, "(start the app with PAYTM_POLL_SECONDS=2)");
check("status check result logged", (await superAdmin.req("/api/super/payments")).json.logs.some((l) => l.kind === "status" && l.direction === "in" && l.summary.startsWith("TXN_SUCCESS")));

const lost2 = await checkout(student, [[coffee.id, 1]]);
const la = await attempt(student, lost2.orderId);
await simulate(la, "success_no_webhook");
await sleep(5200); // status checks per payment are spaced at least 5 s apart
check("lost webhook: the payment page's poll confirms with Paytm", (await student.req(`/api/orders/${lost2.orderId}`)).json.status === "placed");

const dbl = await checkout(student, [[coffee.id, 1]]);
const d1 = await attempt(student, dbl.orderId);
await webhook(await webhookParams(AROMOS, { ORDERID: d1.gw, TXNAMOUNT: "25.00", STATUS: "TXN_FAILURE", RESPMSG: "Timed out at bank" }));
await student.req(`/api/orders/${dbl.orderId}`, { body: { op: "pay" } });
await simulate(await attempt(student, dbl.orderId), "success");
await simulate(d1, "success");
const dblo = (await student.req(`/api/orders/${dbl.orderId}`)).json;
check("paid twice: order still goes ahead", dblo.status === "placed" && dblo.token);
check("paid twice: the extra payment is refunded", (await superAdmin.req("/api/super/refunds")).json.refunds.some((r) => r.number === dbl.number && r.reason === "Paid twice for the same order" && r.amount === 25));

console.log("\nRefunds");
const r1 = await paid(student, [[dosa.id, 1]]);
check("reject needs admin, with reason", (await admin.req(`/api/staff/orders/${r1.orderId}`, { body: { action: "reject", reason: "Item ran out" } })).status === 200);
let ro = (await student.req(`/api/orders/${r1.orderId}`)).json;
check("rejected order awaits refund", ro.status === "refund_pending" && ro.rejectReason === "Item ran out");
check("rejected order removes its QR", ro.qr === null);
const r2 = await paid(student, [[dosa.id, 1]]);
check("customer cancels before acceptance", (await student.req(`/api/orders/${r2.orderId}`, { body: { op: "cancel" } })).json.status === "refund_pending");
const refunds = (await superAdmin.req("/api/super/refunds")).json.refunds;
const refund = refunds.find((r) => r.number === ro.number);
check("refund includes the fee", refund?.amount === 65);
check("canteen admin can't process refunds", (await admin.req("/api/super/refunds", { body: { refundId: refund.id } })).status === 401);
check("super admin processes refund", (await superAdmin.req("/api/super/refunds", { body: { refundId: refund.id } })).status === 200);
check("double refund blocked", (await superAdmin.req("/api/super/refunds", { body: { refundId: refund.id } })).json.code === "ALREADY_REFUNDED");
check("customer sees refunded", (await student.req(`/api/orders/${r1.orderId}`)).json.status === "refunded");
const lateCheckout = await checkout(student, [[dosa.id, 1]]);
const lateAttempt = await attempt(student, lateCheckout.orderId);
await student.req(`/api/orders/${lateCheckout.orderId}`, { body: { op: "cancel" } });
await simulate(lateAttempt, "success");
check("late webhook after cancelling: money auto-refunds", (await student.req(`/api/orders/${lateCheckout.orderId}`)).json.status === "refund_pending");
check("late payment never gets a token", !(await student.req(`/api/orders/${lateCheckout.orderId}`)).json.token);

console.log("\nPaytm settings and key safety");
const settings = (await admin.req("/api/admin/canteen")).json;
check("admin sees Paytm is connected", settings.paytm.connected && settings.paytm.mid === AROMOS.mid);
check("settings show only the key's last 4", settings.paytm.keyLast4 === AROMOS.key.slice(-4));
const newKey = "Zx9TestKey000042";
check("merchant key must be 16 characters", (await admin.req("/api/admin/canteen", { method: "PATCH", body: { paytm: { mid: "AROMOSLIVE01", website: "DEFAULT", key: "short" } } })).status === 400);
check("new MID needs its key", (await admin.req("/api/admin/canteen", { method: "PATCH", body: { paytm: { mid: "AROMOSLIVE01", website: "DEFAULT" } } })).status === 400);
const saved = (await admin.req("/api/admin/canteen", { method: "PATCH", body: { paytm: { mid: "AROMOSLIVE01", website: "DEFAULT", key: newKey } } })).json;
check("canteen admin connects its own Paytm account", saved.paytm.mid === "AROMOSLIVE01" && saved.paytm.keyLast4 === "0042");
const changeLog = (await superAdmin.req("/api/super/logs")).json.logs.find((l) => l.action === "canteen.paytm_change");
check("Paytm change audited with the key masked", changeLog?.detail.includes("AROMOSLIVE01") && changeLog.detail.includes("••••0042") && !changeLog.detail.includes(newKey));
check("other canteen can't see this setting", (await otherAdmin.req("/api/admin/canteen")).json.paytm.mid === ALFRESCO.mid);
const viaNew = await paid(student, [[coffee.id, 1]]);
check("new orders are paid to the new MID", (await student.req(`/api/orders/${viaNew.orderId}`)).json.status === "placed" && (await superAdmin.req("/api/super/payments")).json.payments.find((p) => p.orderId === viaNew.orderId)?.mid === "AROMOSLIVE01");
const responses = await Promise.all([
  admin.req("/api/admin/canteen"), superAdmin.req("/api/super/canteens"), superAdmin.req("/api/super/payments"), superAdmin.req("/api/super/logs"),
  student.req(`/api/orders/${viaNew.orderId}`), student.req("/api/customer/home"), student.req("/api/customer/canteens/aromos"), anon.req("/api/display/aromos"),
]);
check("merchant keys never appear in any response", responses.every((r) => !r.text.includes(newKey) && !r.text.includes(AROMOS.key) && !r.text.includes(ALFRESCO.key) && !r.text.includes("keyEnc")));
const dbText = fs.readFileSync(DB, "utf8");
check("merchant keys are encrypted at rest", !dbText.includes(newKey) && !dbText.includes(ALFRESCO.key));
check("mock Paytm is off-limits without a link token", (await anon.req(`/api/paytm-mock/${encodeURIComponent(viaNew.number)}-1?t=00`)).status === 404);

console.log("\nSettlement reports");
const settle = async (cycle = "month") => (await superAdmin.req(`/api/super/settlements?cycle=${cycle}`)).json;
let sm = await settle();
check("monthly report lists every canteen", sm.periods[0].rows.length === 5);
check("newest period is the current month, still in progress", !sm.periods[0].ended && sm.periods[0].rows.every((r) => r.status === "in_progress"));
const sumRows = (p, k) => p.rows.reduce((t, r) => t + r[k], 0);
check("period totals add up across canteens", sm.periods.every((p) => p.totals.fees === sumRows(p, "fees") && p.totals.orders === sumRows(p, "orders") && p.totals.foodSales === sumRows(p, "foodSales")));
check("fees are ₹5 per successful order", sm.periods.every((p) => p.rows.every((r) => r.fees === r.orders * 5)), JSON.stringify(sm.periods.map((p) => [p.key, p.totals.orders, p.totals.fees])));
check("collected = food sales + fees", sm.periods.every((p) => p.rows.every((r) => r.collected === r.foodSales + r.fees)));
const sw = await settle("week");
check("weekly and monthly totals agree", sw.periods.reduce((t, p) => t + p.totals.fees, 0) === sm.periods.reduce((t, p) => t + p.totals.fees, 0) && sw.periods.reduce((t, p) => t + p.totals.orders, 0) === sm.periods.reduce((t, p) => t + p.totals.orders, 0));
check("weeks start on Monday", sw.periods.every((p) => new Date(`${p.from}T00:00:00Z`).getUTCDay() === 1));
check("weekly view has no settlement status", sw.periods[0].rows[0].status === undefined);
check("sample history includes a settled month", sm.periods.some((p) => p.ended && p.rows.some((r) => r.status === "settled")));
check("outstanding equals unpaid finished months", sm.outstandingTotal === sm.periods.filter((p) => p.ended).reduce((t, p) => t + p.rows.reduce((u, r) => u + Math.max(0, r.balance), 0), 0));

const aromosRow = (rep) => rep.periods[0].rows.find((r) => r.canteen === "Aromos");
const before = aromosRow(sm);
const sp = await paid(student, [[dosa.id, 1]]);
const afterPaid = aromosRow(await settle());
check("a paid order adds its fee and food to the canteen's month", afterPaid.orders === before.orders + 1 && afterPaid.fees === before.fees + 5 && afterPaid.foodSales === before.foodSales + 60);
await admin.req(`/api/staff/orders/${sp.orderId}`, { body: { action: "reject", reason: "Out of batter" } });
const afterReject = aromosRow(await settle());
check("a refunded order carries no fee", afterReject.fees === before.fees && afterReject.orders === before.orders);
check("refunded orders are listed separately", afterReject.refundedOrders === before.refundedOrders + 1 && afterReject.refundedAmount === before.refundedAmount + 65);
const unpaid = await checkout(student, [[dosa.id, 1]]);
check("an unpaid checkout isn't counted", aromosRow(await settle()).orders === before.orders);
await student.req(`/api/orders/${unpaid.orderId}`, { body: { op: "cancel" } });

const mine = (await admin.req("/api/admin/settlements?cycle=month")).json;
check("canteen admin sees only its own canteen", mine.periods.every((p) => p.rows.length === 1 && p.rows[0].canteen === "Aromos"));
const theirs = (await otherAdmin.req("/api/admin/settlements?cycle=month")).json;
const superAlfresco = (await settle()).periods.map((p) => p.rows.find((r) => r.canteen === "Alfresco"));
check("canteen and AU Food see the same figures", theirs.periods.every((p, i) => p.rows[0].fees === superAlfresco[i].fees && p.rows[0].orders === superAlfresco[i].orders));
check("canteen admin can't record settlements", (await admin.req("/api/super/settlements", { body: { op: "record", canteenId, month: "2026-01", amount: 5, reference: "x123" } })).status === 401);
const leakTry = (await otherAdmin.req(`/api/admin/settlements?cycle=month&period=${sm.periods[0].key}&canteen=${canteenId}`)).json.orders;
const alfNumbers = new Set((await superAdmin.req(`/api/super/settlements?cycle=month&period=${sm.periods[0].key}&canteen=${alfresco.canteen.id}`)).json.orders.map((o) => o.number));
check("canteen admin can't pull another canteen's orders", leakTry.length === alfNumbers.size && leakTry.every((o) => alfNumbers.has(o.number)));

const periodOrders = (await superAdmin.req(`/api/super/settlements?cycle=month&period=${sm.periods[0].key}&canteen=${canteenId}`)).json.orders;
const counted = periodOrders.filter((o) => o.counted);
check("order list matches the report's count and fees", counted.length === afterReject.orders && counted.reduce((t, o) => t + o.fee, 0) === afterReject.fees);
check("order list carries Paytm references", periodOrders.some((o) => o.number === co.number && o.paytmTxnId && o.utr));
check("refunded order shown but not charged", periodOrders.some((o) => o.number === sp.number && !o.counted && o.fee === 0));

const due = (await settle()).periods.find((p) => p.ended && p.rows.find((r) => r.canteen === "Aromos").balance > 0);
if (due) {
  const row = due.rows.find((r) => r.canteen === "Aromos");
  const rec = (body) => superAdmin.req("/api/super/settlements", { body: { op: "record", canteenId, month: due.key, ...body } });
  check("can't record more than is due", (await rec({ amount: row.balance + 1, reference: "UPI 1234" })).status === 400);
  check("settlement needs a reference", (await rec({ amount: 10, reference: "" })).status === 400);
  const part = await rec({ amount: 10, reference: "UPI 4455667788" });
  check("part payment recorded", part.status === 200);
  let r2 = (await settle()).periods.find((p) => p.key === due.key).rows.find((r) => r.canteen === "Aromos");
  check("month shows part paid", r2.status === "part_paid" && r2.paid === row.paid + 10 && r2.balance === row.balance - 10);
  await rec({ amount: r2.balance, reference: "UPI 4455667799" });
  r2 = (await settle()).periods.find((p) => p.key === due.key).rows.find((r) => r.canteen === "Aromos");
  check("month shows settled once fully paid", r2.status === "settled" && r2.balance === 0);
  check("settled month can't be paid again", (await rec({ amount: 1, reference: "UPI 1" })).json.code === "ALREADY_SETTLED");
  check("canteen sees the settlement too", (await admin.req("/api/admin/settlements?cycle=month")).json.periods.find((p) => p.key === due.key).rows[0].status === "settled");
  check("settlement audited", (await superAdmin.req("/api/super/logs")).json.logs.some((l) => l.action === "settlement.record" && l.detail.includes("UPI 4455667799")));
  await superAdmin.req("/api/super/settlements", { body: { op: "remove", settlementId: part.json.id } });
  check("removing a payment reopens the balance", (await settle()).periods.find((p) => p.key === due.key).rows.find((r) => r.canteen === "Aromos").balance === 10);
} else {
  check("a finished month with fees due exists in sample data", false);
}
check("current month can't be settled early", (await superAdmin.req("/api/super/settlements", { body: { op: "record", canteenId, month: sm.periods[0].key, amount: 5, reference: "UPI 999" } })).json.code === "MONTH_OPEN");

console.log("\nSuper admin");
for (const s of ["overview", "canteens", "users", "orders", "payments", "settlements", "refunds", "complaints", "settings", "logs"]) check(`section loads: ${s}`, (await superAdmin.req(`/api/super/${s}`)).status === 200);
const overview = (await superAdmin.req("/api/super/overview")).json;
check("platform revenue equals ₹5 × successful orders", overview.report.totals.fees === overview.report.totals.orders * 5, `${overview.report.totals.fees} vs ${overview.report.totals.orders}`);
const logs = (await superAdmin.req("/api/super/logs")).json.logs;
check("audit log records collection", logs.some((l) => l.action === "order.collect.qr"));
check("audit log records price change", logs.some((l) => l.action === "menu.update" && l.detail?.includes("₹60 → ₹75")));
await superAdmin.req("/api/super/settings", { body: { convenienceFee: 7 } });
await student.req("/api/cart", { body: { op: "clear" } });
await student.req("/api/cart", { body: { op: "add", itemId: coffee.id, qty: 1 } });
check("fee setting applies to new carts", (await student.req("/api/cart")).json.fee === 7);
check("old order keeps old fee", (await student.req(orderUrl)).json.fee === 5);
const feeOrder = await checkout(student, [[coffee.id, 1]]);
check("Paytm is asked for the new total", (await superAdmin.req("/api/super/payments")).json.logs.some((l) => l.kind === "initiate" && l.direction === "out" && l.data.includes('"value":"27.00"')));
await student.req(`/api/orders/${feeOrder.orderId}`, { body: { op: "cancel" } });
await superAdmin.req("/api/super/settings", { body: { convenienceFee: 5 } });
await student.req("/api/cart", { body: { op: "clear" } });
const rush = (await superAdmin.req("/api/super/demo", { body: { op: "rush" } })).json;
check("lunch rush creates orders", rush.created === 15, `created ${rush.created}`);
const users = (await superAdmin.req("/api/super/users?role=counter")).json.users;
const victim = users.find((u) => u.email === "aromos.counter@aufood.demo");
await superAdmin.req("/api/super/users", { body: { op: "status", userId: victim.id, active: false } });
check("suspended staff lose access at once", (await counter.req("/api/staff/orders")).status === 401);
await superAdmin.req("/api/super/users", { body: { op: "status", userId: victim.id, active: true } });

console.log("\nRate limiting and input");
const headers = { "x-forwarded-for": `198.51.100.${Math.floor(Math.random() * 200)}` };
let limited = false;
for (let i = 0; i < 12; i++) limited = (await anon.req("/api/auth/login", { body: { email: "x@y.co", password: "nope" }, headers })).status === 429 || limited;
check("login brute force rate-limited", limited);
check("malformed JSON handled", (await student.req("/api/cart", { raw: "{not json", headers: { "Content-Type": "application/json" } })).status === 400);
check("non-UUID order handled", (await student.req("/api/orders/not-a-uuid")).status === 404);

if (!process.env.QUICK) {
  console.log("\nPayment window expiry (about a minute)");
  await superAdmin.req("/api/super/settings", { body: { paymentWindowMinutes: 1 } });
  const ex = await checkout(student, [[coffee.id, 1]]);
  const exa = await attempt(student, ex.orderId);
  let expired = null;
  for (let i = 0; i < 50 && !expired; i++) {
    await sleep(2000);
    const o = (await student.req(`/api/orders/${ex.orderId}`)).json;
    if (o.status !== "payment_pending") expired = o;
  }
  check("unpaid order expires after the window", expired?.status === "cancelled", expired?.status);
  check("expired order has no token", !expired?.token);
  await simulate(exa, "success");
  check("payment after expiry is refunded automatically", (await student.req(`/api/orders/${ex.orderId}`)).json.status === "refund_pending");
  await superAdmin.req("/api/super/settings", { body: { paymentWindowMinutes: 15 } });
}

await superAdmin.req("/api/super/demo", { body: { op: "reset" } });

console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.map((f) => ` - ${f}`).join("\n"));
  process.exit(1);
}
process.exit(0);
