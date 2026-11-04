import crypto from "node:crypto";
import type { Canteen, Category, CustomGroup, Db, Secrets, FoodItem, Order, OrderLine, OrderStatus, Payment, Refund, Review, User } from "./types";
import { addMinutes, daysAgo, istDateKey, istMinutes } from "./time";
import { seedMerchant } from "./paytm/config";
import { paymentProvider, upiPayee } from "./upi";

// Sample-data IDs come from a counter, so every server copy that seeds on the same day builds the same
// menus and history. On Vercel several copies can run at once, and a cart made on one must check out on another.
let seedKey = "";
let seedSeq = 0;
const uid = () => stableId(`${seedKey}:${seedSeq++}`);

const spice = (): CustomGroup => ({
  id: uid(),
  name: "Spice level",
  required: false,
  multi: false,
  options: [
    { id: uid(), name: "Mild", priceDelta: 0 },
    { id: uid(), name: "Medium", priceDelta: 0 },
    { id: uid(), name: "Hot", priceDelta: 0 },
  ],
});

const addons = (...list: [string, number][]): CustomGroup => ({
  id: uid(),
  name: "Add-ons",
  required: false,
  multi: true,
  options: list.map(([name, priceDelta]) => ({ id: uid(), name, priceDelta })),
});

const sugar = (): CustomGroup => ({
  id: uid(),
  name: "Sugar",
  required: false,
  multi: false,
  options: [
    { id: uid(), name: "Regular", priceDelta: 0 },
    { id: uid(), name: "Less sugar", priceDelta: 0 },
    { id: uid(), name: "No sugar", priceDelta: 0 },
  ],
});

type SeedItem = [name: string, description: string, price: number, image: string, isVeg: boolean, groups?: () => CustomGroup[]];

interface SeedCanteen {
  slug: string;
  name: string;
  tagline: string;
  image: string;
  prefix: string;
  open: string;
  close: string;
  prep: number;
  menu: Record<string, SeedItem[]>;
}

const CANTEENS: SeedCanteen[] = [
  {
    slug: "aromos", name: "Aromos", tagline: "South Indian classics & fresh filter coffee", image: "/food/masala-dosa.jpg",
    prefix: "A", open: "07:30", close: "20:00", prep: 10,
    menu: {
      Breakfast: [
        ["Masala Dosa", "Crisp golden dosa with spiced potato, sambar and two chutneys", 60, "/food/masala-dosa.jpg", true, () => [spice(), addons(["Extra chutney", 5], ["Cheese", 20])]],
        ["Idli Vada", "Two soft idlis and a crisp vada with sambar", 45, "/food/idli-vada.jpg", true],
        ["Medu Vada", "Two crunchy lentil vadas with coconut chutney", 40, "/food/medu-vada.jpg", true],
        ["Rava Upma", "Semolina tempered with mustard, curry leaves and vegetables", 35, "/food/upma.jpg", true],
        ["Onion Uttapam", "Thick rice pancake topped with onions and green chilli", 55, "/food/uttapam.jpg", true, () => [spice()]],
      ],
      "Rice & Meals": [
        ["Ven Pongal", "Comforting rice and moong dal with ghee and pepper", 50, "/food/pongal.jpg", true],
        ["Lemon Rice", "Tangy turmeric rice with peanuts and curry leaves", 45, "/food/lemon-rice.jpg", true],
      ],
      Beverages: [["Filter Coffee", "Strong South Indian decoction coffee, served hot", 20, "/food/filter-coffee.jpg", true, () => [sugar()]]],
    },
  },
  {
    slug: "savi-sanidhi", name: "Savi Sanidhi", tagline: "Home-style North Indian meals & thalis", image: "/food/veg-thali.jpg",
    prefix: "S", open: "11:00", close: "21:30", prep: 15,
    menu: {
      "Thalis & Meals": [
        ["Veg Thali", "Two curries, dal, rice, rotis, salad and a sweet", 90, "/food/veg-thali.jpg", true],
        ["Paneer Butter Masala", "Soft paneer in a rich tomato gravy, with two rotis", 110, "/food/paneer-butter.jpg", true, () => [spice(), addons(["Extra roti", 12], ["Jeera rice", 30])]],
        ["Chole Bhature", "Spiced chickpeas with two fluffy bhature", 80, "/food/chole-bhature.jpg", true, () => [spice()]],
        ["Rajma Chawal", "Kidney bean curry over steamed rice", 75, "/food/rajma.jpg", true],
        ["Dal Makhani", "Slow-cooked black lentils with cream, served with rice", 85, "/food/dal-makhani.jpg", true],
        ["Aloo Paratha", "Two stuffed parathas with curd and pickle", 60, "/food/aloo-paratha.jpg", true, () => [addons(["Extra butter", 10], ["Extra curd", 10])]],
      ],
      "Sweets & Drinks": [
        ["Gulab Jamun", "Two warm milk dumplings in cardamom syrup", 30, "/food/gulab-jamun.jpg", true],
        ["Sweet Lassi", "Thick chilled yoghurt drink", 35, "/food/lassi.jpg", true],
      ],
    },
  },
  {
    slug: "alfresco", name: "Alfresco", tagline: "Burgers, biryani & open-air hangouts", image: "/food/burger.jpg",
    prefix: "L", open: "10:00", close: "22:00", prep: 12,
    menu: {
      "Burgers & Wraps": [
        ["Chicken Burger", "Crispy chicken patty, lettuce, tomato and house sauce", 110, "/food/burger.jpg", false, () => [addons(["Cheese slice", 20], ["Extra patty", 50])]],
        ["Veg Burger", "Crunchy veggie patty with lettuce and mint mayo", 80, "/food/veg-burger.jpg", true, () => [addons(["Cheese slice", 20])]],
        ["Kathi Roll", "Flaky paratha rolled with spiced paneer and onions", 85, "/food/kathi-roll.jpg", true, () => [spice()]],
        ["Grilled Club Sandwich", "Triple-decker with vegetables, cheese and chutney", 90, "/food/sandwich.jpg", true],
      ],
      Mains: [
        ["Chicken Biryani", "Fragrant basmati layered with spiced chicken, with raita", 140, "/food/biryani.jpg", false, () => [spice(), addons(["Extra raita", 15], ["Boiled egg", 15])]],
        ["Margherita Pizza", "7-inch thin crust with tomato, mozzarella and basil", 130, "/food/pizza.jpg", true, () => [addons(["Olives", 25], ["Extra cheese", 30])]],
        ["Penne Arrabbiata", "Penne in a spicy tomato and garlic sauce", 120, "/food/pasta.jpg", true],
      ],
      "Sides & Drinks": [
        ["French Fries", "Salted, crisp and golden", 60, "/food/fries.jpg", true],
        ["Cold Coffee", "Blended iced coffee with a creamy top", 70, "/food/cold-coffee.jpg", true, () => [sugar()]],
      ],
    },
  },
  {
    slug: "admin-block", name: "Admin Block", tagline: "Quick bites between classes & meetings", image: "/food/samosa.jpg",
    prefix: "B", open: "08:30", close: "18:00", prep: 6,
    menu: {
      Snacks: [
        ["Samosa", "Two crisp pastries filled with spiced potato", 25, "/food/samosa.jpg", true],
        ["Vada Pav", "Mumbai-style potato fritter in a soft bun", 30, "/food/vada-pav.jpg", true, () => [spice()]],
        ["Veg Puff", "Flaky baked pastry with a spiced vegetable filling", 25, "/food/puff.jpg", true],
        ["Masala Omelette", "Three-egg omelette with onions and chilli, plus toast", 50, "/food/omelette.jpg", false],
        ["Masala Noodles", "Instant noodles tossed with vegetables and masala", 45, "/food/maggi.jpg", true, () => [addons(["Cheese", 15], ["Egg", 15])]],
      ],
      Beverages: [
        ["Masala Chai", "Ginger and cardamom tea, boiled fresh", 15, "/food/chai.jpg", true, () => [sugar()]],
        ["Fresh Lime Soda", "Sweet or salted, served chilled", 30, "/food/lemonade.jpg", true],
      ],
      Desserts: [["Chocolate Brownie", "Dense, fudgy and baked in-house", 55, "/food/brownie.jpg", true]],
    },
  },
  {
    // Placeholder name: the brief calls for five canteens but only four sample names were given.
    slug: "food-court", name: "Food Court", tagline: "Indo-Chinese favourites & street food", image: "/food/hakka-noodles.jpg",
    prefix: "C", open: "11:00", close: "21:00", prep: 14,
    menu: {
      Noodles: [
        ["Veg Hakka Noodles", "Wok-tossed noodles with crunchy vegetables", 90, "/food/hakka-noodles.jpg", true, () => [spice()]],
        ["Egg Fried Rice", "Wok-fried rice with egg and spring onions", 100, "/food/fried-rice.jpg", false, () => [spice()]],
      ],
      Starters: [
        ["Veg Manchurian", "Vegetable dumplings in a tangy soy-garlic sauce", 95, "/food/manchurian.jpg", true, () => [spice()]],
        ["Chilli Chicken", "Crisp chicken tossed with peppers and green chilli", 130, "/food/chilli-chicken.jpg", false, () => [spice()]],
        ["Chicken 65", "Fiery South Indian-style fried chicken", 125, "/food/chicken-65.jpg", false, () => [spice()]],
        ["Veg Momos", "Eight steamed dumplings with red chilli chutney", 70, "/food/momos.jpg", true, () => [addons(["Extra chutney", 5])]],
        ["Spring Rolls", "Six crisp rolls with a sweet chilli dip", 75, "/food/spring-roll.jpg", true],
      ],
    },
  },
];

const FIRST = ["Aarav", "Diya", "Rohan", "Ananya", "Vikram", "Meera", "Kabir", "Ishita", "Arjun", "Sneha", "Nikhil", "Priya", "Rahul", "Kavya", "Siddharth", "Tara", "Aditya", "Neha", "Varun", "Pooja"];
const LAST = ["Sharma", "Reddy", "Nair", "Iyer", "Gowda", "Patel", "Menon", "Rao", "Singh", "Das"];

// Roughly matches a campus day: breakfast, a big lunch peak and an evening snack bump.
const HOUR_WEIGHTS: [number, number][] = [[8, 4], [9, 7], [10, 5], [11, 6], [12, 13], [13, 16], [14, 9], [15, 5], [16, 8], [17, 7], [18, 4], [19, 3]];

// Demo accounts keep the same IDs across resets, so open screens stay signed in during a pitch.
function stableId(key: string) {
  const h = crypto.createHash("sha256").update(key).digest("hex");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export function buildSeed(version: number, previousSecrets?: Secrets): Db {
  const now = new Date();
  seedKey = `seed:${version}:${istDateKey(now)}`;
  seedSeq = 0;
  // One hash shared by the demo accounts: scrypt per account would slow first boot for no benefit here.
  const salt = crypto.randomBytes(16).toString("hex");
  const passwordHash = `${salt}:${crypto.scryptSync("demo1234", salt, 32).toString("hex")}`;
  const createdAt = daysAgo(120, now).toISOString();
  const account = (name: string, email: string, role: User["role"], canteenId?: string, extra: Partial<User> = {}): User => ({
    id: stableId(email), name, email, role, canteenId, active: true, passwordHash, createdAt, ...extra,
  });

  const users: User[] = [
    account("Ananya Rao", "student@alliance.edu.in", "student", undefined, { phone: "+91 98765 43210", department: "B.Tech CSE · 2nd year" }),
    account("Dr. Kiran Menon", "faculty@alliance.edu.in", "faculty", undefined, { phone: "+91 98765 01234", department: "School of Business" }),
    account("AU Food Super Admin", "super@aufood.demo", "super_admin"),
  ];

  const canteens: Canteen[] = [];
  const categories: Category[] = [];
  const items: FoodItem[] = [];

  for (const c of CANTEENS) {
    const canteen: Canteen = {
      id: stableId(`canteen:${c.slug}`), slug: c.slug, name: c.name, tagline: c.tagline, image: c.image, tokenPrefix: c.prefix,
      openTime: c.open, closeTime: c.close, prepMinutes: c.prep, paused: false, suspended: false,
      // Mock mode: a simulated Paytm merchant. Staging: the PAYTM_TEST_* account. Production: the canteen connects its own.
      paytm: seedMerchant(c.slug),
    };
    canteens.push(canteen);
    users.push(
      account(`${c.name} Admin`, `${c.slug}.admin@aufood.demo`, "canteen_admin", canteen.id),
      account(`${c.name} Kitchen`, `${c.slug}.kitchen@aufood.demo`, "kitchen", canteen.id),
      account(`${c.name} Counter`, `${c.slug}.counter@aufood.demo`, "counter", canteen.id),
    );
    Object.entries(c.menu).forEach(([catName, list], sort) => {
      const category: Category = { id: uid(), canteenId: canteen.id, name: catName, sort };
      categories.push(category);
      for (const [name, description, price, image, isVeg, groups] of list) {
        items.push({
          id: uid(), canteenId: canteen.id, categoryId: category.id, name, description, price, image, isVeg,
          enabled: true, soldOut: false, allowInstructions: true, groups: groups ? groups() : [], soldCount: 0,
        });
      }
    });
  }

  const customers = [users[0], users[1]];
  for (let i = 0; i < 60; i++) {
    const name = `${FIRST[i % FIRST.length]} ${LAST[(i * 7) % LAST.length]}`;
    customers.push(account(name, `${name.toLowerCase().replace(" ", ".")}${i}@alliance.edu.in`, i % 9 === 0 ? "faculty" : "student"));
  }
  users.push(...customers.slice(2));

  const db: Db = {
    version, seedDate: istDateKey(now),
    secrets: previousSecrets ?? {
      session: process.env.AUF_SESSION_SECRET ?? crypto.randomBytes(32).toString("hex"),
      qr: process.env.AUF_QR_SECRET ?? crypto.randomBytes(32).toString("hex"),
    },
    users, canteens, categories, items, carts: {}, orders: [], payments: [], refunds: [], notifications: [], reviews: [], complaints: [],
    favourites: {},
    settings: { convenienceFee: 5, paymentWindowMinutes: 15, demoAlwaysOpen: true, platformOpen: true },
    audit: [], tokenSeq: {}, paymentLogs: [], settlements: [],
  };

  // Deterministic randomness so the dashboards look the same on every reset.
  let state = 20261;
  const rand = () => (state = (state * 16807) % 2147483647) / 2147483647;
  const pick = <T,>(list: T[]) => list[Math.floor(rand() * list.length)];
  const hourWeightTotal = HOUR_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  const pickHour = () => {
    let roll = rand() * hourWeightTotal;
    for (const [h, w] of HOUR_WEIGHTS) if ((roll -= w) <= 0) return h;
    return 13;
  };
  const popularity = new Map(items.map((i) => [i.id, 0.3 + rand() * rand() * 2]));

  function makeLines(canteen: Canteen, biasCustomer: boolean): OrderLine[] {
    const menu = items.filter((i) => i.canteenId === canteen.id);
    const count = rand() < 0.65 ? 1 : rand() < 0.8 ? 2 : 3;
    const lines = new Map<string, OrderLine>();
    for (let n = 0; n < count; n++) {
      const weights = menu.map((m) => popularity.get(m.id) ?? 1);
      let roll = rand() * weights.reduce((a, b) => a + b, 0);
      const item = menu.find((_, i) => (roll -= weights[i]) <= 0) ?? menu[0];
      const qty = biasCustomer ? 1 : rand() < 0.8 ? 1 : 2;
      if (!lines.has(item.id)) {
        lines.set(item.id, { itemId: item.id, name: item.name, image: item.image, isVeg: item.isVeg, unitPrice: item.price, qty, options: [], lineTotal: item.price * qty });
      }
    }
    return [...lines.values()];
  }

  function addOrder(canteen: Canteen, customer: User, placedAt: Date, status: OrderStatus, opts: { note?: string } = {}) {
    const lines = makeLines(canteen, customer === users[0]);
    if (opts.note) lines[0].instructions = opts.note;
    const subtotal = lines.reduce((s, l) => s + l.lineTotal, 0);
    const fee = db.settings.convenienceFee;
    const dateKey = istDateKey(placedAt);
    const seqKey = `${canteen.id}:${dateKey}`;
    const seq = (db.tokenSeq[seqKey] ?? 100) + 1;
    db.tokenSeq[seqKey] = seq;
    const at = placedAt.toISOString();
    const readyAt = addMinutes(placedAt, canteen.prepMinutes);
    const order: Order = {
      id: uid(),
      number: `AUF-${dateKey.replaceAll("-", "").slice(2)}-${Math.floor(rand() * 0xffffff).toString(16).padStart(6, "0").toUpperCase()}`,
      canteenId: canteen.id, customerId: customer.id, customerName: customer.name, status, lines, subtotal, fee,
      total: subtotal + fee, token: `${canteen.tokenPrefix}${seq}`, dateKey, pickupAt: addMinutes(placedAt, canteen.prepMinutes + 5).toISOString(),
      prepMinutes: canteen.prepMinutes, createdAt: at, placedAt: at,
      history: [{ status: "payment_pending", at }, { status: "placed", at }],
    };
    const flow: OrderStatus[] = ["accepted", "preparing", "ready", "collected"];
    if (status !== "placed") {
      const reach = flow.indexOf(status === "refund_pending" || status === "refunded" || status === "rejected" ? "accepted" : status);
      flow.slice(0, reach + 1).forEach((s, i) => order.history.push({ status: s, at: addMinutes(placedAt, 1 + i * Math.ceil(canteen.prepMinutes / 3)).toISOString() }));
    }
    if (status === "ready" || status === "collected") order.readyAt = readyAt.toISOString();
    if (status === "collected") {
      order.collectedAt = addMinutes(readyAt, 6).toISOString();
      order.collectMethod = rand() < 0.85 ? "qr" : "token";
      order.collectedBy = `${canteen.name} Counter`;
    }
    db.orders.push(order);
    const payment: Payment = {
      id: uid(), orderId: order.id, provider: paymentProvider(), gatewayOrderId: `${order.number}-1`, mid: canteen.paytm?.mid ?? "", payeeUpiId: upiPayee()?.id,
      amountPaise: order.total * 100, status: "captured", method: "upi", createdAt: at, capturedAt: at, confirmedVia: "webhook",
      gatewayPaymentId: `2026${String(Math.floor(rand() * 1e15)).padStart(15, "0")}`,
      utr: String(600000000000 + Math.floor(rand() * 399999999999)),
    };
    db.payments.push(payment);
    if (status === "refund_pending" || status === "refunded") {
      order.rejectReason = pick(["Item ran out", "Kitchen overloaded", "Equipment issue"]);
      const refund: Refund = { id: uid(), orderId: order.id, paymentId: payment.id, amount: order.total, status: status === "refunded" ? "processed" : "pending", reason: `Rejected by canteen: ${order.rejectReason}`, createdAt: at };
      order.history.push({ status: "rejected", at, note: order.rejectReason }, { status: "refund_pending", at });
      if (status === "refunded") {
        payment.status = "refunded";
        refund.processedAt = addMinutes(placedAt, 120).toISOString();
        refund.processedBy = "AU Food Super Admin";
        order.history.push({ status: "refunded", at: refund.processedAt });
      }
      db.refunds.push(refund);
    }
    if (status === "collected") for (const l of lines) {
      const item = items.find((i) => i.id === l.itemId);
      if (item) item.soldCount += l.qty;
    }
    return order;
  }

  // Sixty days of history, with growth so the trend reads like a rollout.
  const nowMinutes = istMinutes(now);
  const startOfTodayIst = new Date(now.getTime() - nowMinutes * 60_000);
  for (let day = 60; day >= 0; day--) {
    const dayStart = daysAgo(day, startOfTodayIst);
    const weekday = new Date(dayStart.getTime() + 5.5 * 3_600_000).getUTCDay();
    const volume = (weekday === 0 ? 0.25 : weekday === 6 ? 0.45 : 1) * (1 - (day / 60) * 0.45);
    for (const canteen of canteens) {
      const count = Math.round(volume * (11 + rand() * 7));
      for (let i = 0; i < count; i++) {
        const placedAt = addMinutes(dayStart, pickHour() * 60 + Math.floor(rand() * 60));
        if (placedAt.getTime() > now.getTime() - 45 * 60_000) continue;
        const roll = rand();
        const status: OrderStatus = roll < 0.965 ? "collected" : "refunded";
        const customer = rand() < 0.03 ? customers[0] : rand() < 0.015 ? customers[1] : pick(customers.slice(2));
        const order = addOrder(canteen, customer, placedAt, status);
        if (status === "collected" && rand() < 0.12) {
          const review: Review = { id: uid(), orderId: order.id, canteenId: canteen.id, customerId: customer.id, rating: rand() < 0.75 ? 5 : rand() < 0.8 ? 4 : 3, createdAt: order.collectedAt as string };
          db.reviews.push(review);
        }
      }
    }
  }

  // A live board for every canteen, so screens aren't empty the moment they're opened.
  const notes = ["Less spicy please", "No onions", "Extra napkins", undefined, undefined];
  for (const canteen of canteens) {
    const live: [OrderStatus, number][] = [["ready", 18], ["ready", 15], ["ready", 13], ["preparing", 11], ["preparing", 9], ["preparing", 7], ["accepted", 4], ["placed", 2], ["placed", 1]];
    for (const [status, minsAgo] of live) {
      addOrder(canteen, pick(customers.slice(2)), addMinutes(now, -minsAgo), status, { note: pick(notes) });
    }
    db.orders.filter((o) => o.canteenId === canteen.id && o.status === "ready" && o.dateKey === istDateKey(now)).forEach((o, i) => {
      o.readyAt = addMinutes(now, -8 + i * 3).toISOString();
    });
  }

  // One refund and one complaint waiting, so the super admin queues have something to act on.
  const firstCanteen = canteens[0];
  const refundOrder = addOrder(firstCanteen, pick(customers.slice(2)), addMinutes(now, -50), "refund_pending");
  db.complaints.push({
    id: uid(), orderId: refundOrder.id, canteenId: firstCanteen.id, customerId: refundOrder.customerId, customerName: refundOrder.customerName,
    subject: "Order rejected after payment", message: "My order was rejected and I'd like to know when the refund will arrive.", status: "open", createdAt: addMinutes(now, -40).toISOString(),
  });

  // The demo student has a little history and some favourites, so the home screen feels lived-in.
  const student = customers[0];
  const aromos = canteens[0];
  db.favourites[student.id] = items.filter((i) => ["Masala Dosa", "Filter Coffee", "Chicken Biryani", "Masala Chai"].includes(i.name)).map((i) => i.id);
  addOrder(aromos, student, addMinutes(now, -26 * 60), "collected");

  // Canteens have paid AU Food for the oldest sample month; the last finished month is still due.
  const thisMonth = istDateKey(now).slice(0, 7);
  const months = [...new Set(db.orders.map((o) => o.dateKey.slice(0, 7)))].sort().filter((m) => m < thisMonth);
  for (const month of months.slice(0, -1)) {
    canteens.forEach((canteen, i) => {
      const fees = db.orders.filter((o) => o.canteenId === canteen.id && o.dateKey.startsWith(month) && o.status === "collected").reduce((sum, o) => sum + o.fee, 0);
      if (!fees) return;
      // The last canteen paid only part, so the "part paid" state shows up in the demo.
      const amount = i === canteens.length - 1 ? Math.round(fees / 2) : fees;
      db.settlements.push({ id: uid(), canteenId: canteen.id, month, amount, reference: `UPI ${String(400000000000 + Math.floor(rand() * 99999999999))}`, settledAt: new Date(Date.UTC(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 5, 5, 0)).toISOString(), recordedBy: "AU Food Super Admin" });
    });
  }

  db.orders.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  db.audit.push({ id: uid(), at: now.toISOString(), actorName: "System", action: "platform.seeded", entity: "platform", detail: "Demo data generated" });
  return db;
}
