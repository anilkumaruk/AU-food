// Checks direct UPI mode. Start the app with PAYMENT_PROVIDER=upi and a UPI_ID, then:
//   BASE=http://localhost:3000 UPI_ID=yourname@paytm npm run test:upi
const BASE = process.env.BASE ?? "http://localhost:3000";
const UPI_ID = (process.env.UPI_ID ?? "").toLowerCase();

let passed = 0;
const failures = [];
function check(name, ok, detail = "") {
  if (ok) passed++;
  else failures.push(`${name} ${detail}`);
  console.log(`${ok ? "  ok  " : " FAIL "} ${name}${ok ? "" : ` ${detail}`}`);
}

class Client {
  jar = new Map();
  async req(path, { method, body, headers = {} } = {}) {
    const res = await fetch(BASE + path, {
      method: method ?? (body !== undefined ? "POST" : "GET"),
      redirect: "manual",
      headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}), cookie: [...this.jar].map(([k, v]) => `${k}=${v}`).join("; "), ...headers },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    for (const c of res.headers.getSetCookie?.() ?? []) {
      const [pair] = c.split(";");
      const i = pair.indexOf("=");
      this.jar.set(pair.slice(0, i), pair.slice(i + 1));
    }
    const text = await res.text();
    let json = null;
    try { json = JSON.parse(text); } catch {}
    return { status: res.status, json, text };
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
const otherCounter = await new Client().demo("counter", "alfresco");
const superAdmin = await new Client().demo("super");
await superAdmin.req("/api/super/demo", { body: { op: "reset" } });

const aromos = (await student.req("/api/customer/canteens/aromos")).json;
const dosa = aromos.items.find((i) => i.name === "Masala Dosa");
const coffee = aromos.items.find((i) => i.name === "Filter Coffee");
const utr = () => String(100000000000 + Math.floor(Math.random() * 899999999999));
const checkout = async (c, itemId) => {
  await c.req("/api/cart", { body: { op: "clear" } });
  await c.req("/api/cart", { body: { op: "add", itemId, qty: 1 } });
  return (await c.req("/api/orders", { body: { pickup: "asap" } })).json;
};

console.log("\nDirect UPI payment link");
const up = await checkout(student, dosa.id);
const url = `/api/orders/${up.orderId}`;
let o = (await student.req(url)).json;
check("payment mode is direct UPI", o.pay?.mode === "upi", JSON.stringify(o.pay));
check("pays the configured UPI ID", o.pay?.upiId === UPI_ID, o.pay?.upiId);
const link = o.pay?.deepLink ?? "";
check("UPI link opens a UPI app", link.startsWith("upi://pay?"));
const q = new URLSearchParams(link.slice("upi://pay?".length));
check("link pays the UPI ID", q.get("pa") === UPI_ID, q.get("pa"));
check("link carries the server's exact amount", q.get("am") === "65.00" && q.get("cu") === "INR", link);
check("link names the order", q.get("tn") === `AU Food ${up.number}`, q.get("tn"));
check("no + signs for spaces (some UPI apps show them literally)", !link.includes("+"), link);
check("QR code of the same link", o.pay?.qr?.startsWith("data:image/png"));
check("no token before payment is confirmed", !o.token && !o.qr);

console.log("\nStudent reports the payment");
check("letters rejected as a UPI reference", (await student.req(url, { body: { op: "utr", utr: "abc123def456" } })).status === 400);
check("short UPI reference rejected", (await student.req(url, { body: { op: "utr", utr: "12345" } })).status === 400);
check("others can't report payment on your order", (await faculty.req(url, { body: { op: "utr", utr: utr() } })).status === 404);
const u1 = utr();
check("student reports a UPI payment", (await student.req(url, { body: { op: "utr", utr: u1.replace(/(\d{4})/g, "$1 ") } })).status === 200);
check("reporting twice blocked", (await student.req(url, { body: { op: "utr", utr: utr() } })).json.code === "ALREADY_SUBMITTED");
check("can't cancel while being checked", (await student.req(url, { body: { op: "cancel" } })).status === 409);
check("cart empties once payment is reported", (await student.req("/api/cart")).json.count === 0);
const meanwhile = await checkout(student, coffee.id);
check("a new checkout doesn't cancel a reported payment", (await student.req(url)).json.status === "payment_pending");
await student.req(`/api/orders/${meanwhile.orderId}`, { body: { op: "cancel" } });

console.log("\nStaff confirm");
let checks = (await counter.req("/api/staff/orders")).json.toVerify;
check("counter sees the payment to check", checks.some((c) => c.orderId === up.orderId && c.utr === u1 && c.total === 65));
check("kitchen doesn't get payments to check", (await kitchen.req("/api/staff/orders")).json.toVerify.length === 0);
check("order hidden from kitchen until confirmed", !(await kitchen.req("/api/staff/orders")).json.orders.some((x) => x.id === up.orderId));
check("other canteen's counter can't see it", !(await otherCounter.req("/api/staff/orders")).json.toVerify.some((c) => c.orderId === up.orderId));
check("AU Food super admin sees it too", (await superAdmin.req("/api/super/payments")).json.toVerify.some((c) => c.orderId === up.orderId && c.canteen === "Aromos"));
const verify = (c, orderId, received) => c.req("/api/counter/payment", { body: { orderId, received } });
check("student can't confirm own payment", (await verify(student, up.orderId, true)).status === 401);
check("kitchen can't confirm payments", (await verify(kitchen, up.orderId, true)).status === 401);
check("other canteen's counter can't confirm", (await verify(otherCounter, up.orderId, true)).status === 403);
check("counter marks not received", (await verify(counter, up.orderId, false)).status === 200);
o = (await student.req(url)).json;
check("declined payment stays unpaid", o.status === "payment_pending" && o.payment.status === "failed" && !o.token);
check("student told payment not found", (await student.req("/api/notifications")).json.notifications.some((n) => n.title === "Payment not found" && n.orderId === up.orderId));
const u2 = utr();
check("student can report a corrected reference", (await student.req(url, { body: { op: "utr", utr: u2 } })).status === 200);
const fo = await checkout(faculty, coffee.id);
check("one UPI reference can't pay two orders", (await faculty.req(`/api/orders/${fo.orderId}`, { body: { op: "utr", utr: u2 } })).json.code === "UTR_USED");
await faculty.req(`/api/orders/${fo.orderId}`, { body: { op: "cancel" } });
await student.req("/api/cart", { body: { op: "add", itemId: coffee.id, qty: 1 } });
const confirmed = await verify(counter, up.orderId, true);
check("counter confirms the money arrived", confirmed.json.status === "placed" && /^A\d{3}$/.test(confirmed.json.token ?? ""), JSON.stringify(confirmed.json).slice(0, 200));
check("confirming keeps the student's new cart", (await student.req("/api/cart")).json.count === 1);
check("checking twice blocked", (await verify(counter, up.orderId, true)).json.code === "ALREADY_CHECKED");
o = (await student.req(url)).json;
check("student gets token and pickup QR", o.token && o.qr && o.payment.utr === u2);
check("confirmed order reaches the kitchen", (await kitchen.req("/api/staff/orders")).json.orders.some((x) => x.id === up.orderId));
const logs = (await superAdmin.req("/api/super/logs")).json.logs;
check("audit log names who confirmed", logs.some((l) => l.action === "payment.upi_confirmed" && l.actorName === "Aromos Counter" && l.detail.includes(u2)));

const ad = await checkout(student, dosa.id);
await student.req(`/api/orders/${ad.orderId}`, { body: { op: "utr", utr: utr() } });
check("canteen admin can confirm", (await verify(admin, ad.orderId, true)).json.status === "placed");
const sa = await checkout(student, dosa.id);
await student.req(`/api/orders/${sa.orderId}`, { body: { op: "utr", utr: utr() } });
check("AU Food super admin can confirm", (await verify(superAdmin, sa.orderId, true)).json.status === "placed");

console.log("\nSettlement and settings");
const month = (await superAdmin.req("/api/super/settlements?cycle=month")).json.periods[0].rows.find((r) => r.canteen === "Aromos");
check("UPI orders count in the settlement report", month.orders >= 3);
const settings = (await admin.req("/api/admin/canteen")).json;
check("canteen settings show the UPI ID", settings.payments.provider === "upi" && settings.payments.upiId === UPI_ID);

await superAdmin.req("/api/super/demo", { body: { op: "reset" } });
console.log(`\n${passed} passed, ${failures.length} failed`);
if (failures.length) {
  console.log(failures.map((f) => ` - ${f}`).join("\n"));
  process.exit(1);
}
process.exit(0);
