export type Role = "student" | "faculty" | "canteen_admin" | "kitchen" | "counter" | "super_admin";
export type Surface = "customer" | "admin" | "kitchen" | "counter" | "super";

export const ROLE_SURFACE: Record<Role, Surface> = {
  student: "customer",
  faculty: "customer",
  canteen_admin: "admin",
  kitchen: "kitchen",
  counter: "counter",
  super_admin: "super",
};

export const SURFACE_HOME: Record<Surface, string> = {
  customer: "/app",
  admin: "/admin",
  kitchen: "/kitchen",
  counter: "/counter",
  super: "/super",
};

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  department?: string;
  role: Role;
  canteenId?: string;
  active: boolean;
  passwordHash: string;
  createdAt: string;
}

export interface Canteen {
  id: string;
  slug: string;
  name: string;
  tagline: string;
  image: string;
  tokenPrefix: string;
  openTime: string;
  closeTime: string;
  prepMinutes: number;
  paused: boolean;
  suspended: boolean;
  paytm?: PaytmMerchant;
}

/** The canteen's own Paytm merchant account. Money goes straight to it. The key is stored encrypted. */
export interface PaytmMerchant {
  mid: string;
  website: string;
  keyEnc: string;
  keyLast4: string;
  updatedAt: string;
}

export interface Category {
  id: string;
  canteenId: string;
  name: string;
  sort: number;
}

export interface CustomOption {
  id: string;
  name: string;
  priceDelta: number;
}

export interface CustomGroup {
  id: string;
  name: string;
  required: boolean;
  multi: boolean;
  options: CustomOption[];
}

export interface FoodItem {
  id: string;
  canteenId: string;
  categoryId: string;
  name: string;
  description: string;
  price: number;
  image: string;
  isVeg: boolean;
  enabled: boolean;
  soldOut: boolean;
  allowInstructions: boolean;
  groups: CustomGroup[];
  soldCount: number;
}

export interface CartLine {
  id: string;
  itemId: string;
  qty: number;
  optionIds: string[];
  instructions?: string;
}

export interface Cart {
  canteenId: string;
  lines: CartLine[];
}

export type OrderStatus =
  | "payment_pending"
  | "placed"
  | "accepted"
  | "preparing"
  | "ready"
  | "collected"
  | "rejected"
  | "cancelled"
  | "refund_pending"
  | "refunded";

export interface OrderLine {
  itemId: string;
  name: string;
  image: string;
  isVeg: boolean;
  unitPrice: number;
  qty: number;
  options: { name: string; priceDelta: number }[];
  instructions?: string;
  lineTotal: number;
}

export interface OrderEvent {
  status: OrderStatus;
  at: string;
  by?: string;
  note?: string;
}

export interface Order {
  id: string;
  number: string;
  canteenId: string;
  customerId: string;
  customerName: string;
  status: OrderStatus;
  lines: OrderLine[];
  subtotal: number;
  fee: number;
  total: number;
  token?: string;
  dateKey: string;
  pickupAt: string;
  prepMinutes: number;
  createdAt: string;
  placedAt?: string;
  readyAt?: string;
  collectedAt?: string;
  collectedBy?: string;
  collectMethod?: "qr" | "token";
  rejectReason?: string;
  cancelReason?: string;
  history: OrderEvent[];
}

// "submitted": direct UPI only. The student says they paid and gave the UPI reference; staff haven't checked it yet.
export type PaymentStatus = "created" | "submitted" | "captured" | "failed" | "refunded";

/** "upi": paid straight to a UPI ID (free, staff confirm). "paytm": Paytm gateway (confirmed automatically). */
export type PaymentProvider = "upi" | "paytm";

/** One attempt to pay an order through Paytm. A retry after a failure is a new attempt with a new Paytm order ID. */
export interface Payment {
  id: string;
  orderId: string;
  provider: PaymentProvider;
  /** The ORDERID sent to Paytm. */
  gatewayOrderId: string;
  /** Paytm only: the canteen MID the attempt was started with. Every Paytm reply must carry the same one. */
  mid: string;
  /** Direct UPI only: the UPI ID the student was asked to pay. */
  payeeUpiId?: string;
  submittedAt?: string;
  verifiedBy?: string;
  /** Paytm's TXNID. */
  gatewayPaymentId?: string;
  /** The bank reference (Paytm's BANKTXNID), which is the UPI UTR. */
  utr?: string;
  amountPaise: number;
  status: PaymentStatus;
  method?: string;
  failureReason?: string;
  /** Set when Paytm reported a different amount. Such an attempt can never be marked paid. */
  amountMismatch?: boolean;
  deepLink?: string;
  confirmedVia?: "webhook" | "status_check" | "callback" | "staff";
  lastCheckedAt?: string;
  createdAt: string;
  capturedAt?: string;
}

export interface PaymentLog {
  id: string;
  at: string;
  kind: "initiate" | "process" | "status" | "webhook" | "callback";
  direction: "out" | "in";
  canteenId?: string;
  gatewayOrderId?: string;
  ok: boolean;
  summary: string;
  /** The request or response with every key, signature and token masked. */
  data: string;
}

export interface Refund {
  id: string;
  orderId: string;
  paymentId: string;
  amount: number;
  status: "pending" | "processed";
  reason: string;
  createdAt: string;
  processedAt?: string;
  processedBy?: string;
}

export interface Notification {
  id: string;
  userId: string;
  orderId?: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export interface Review {
  id: string;
  orderId: string;
  canteenId: string;
  customerId: string;
  rating: number;
  comment?: string;
  createdAt: string;
}

export interface Complaint {
  id: string;
  orderId?: string;
  canteenId?: string;
  customerId: string;
  customerName: string;
  subject: string;
  message: string;
  status: "open" | "resolved";
  resolution?: string;
  createdAt: string;
  resolvedAt?: string;
}

export interface AuditLog {
  id: string;
  at: string;
  actorId?: string;
  actorName: string;
  action: string;
  entity: string;
  entityId?: string;
  detail?: string;
  canteenId?: string;
}

/** A payment from a canteen to AU Food for one month's platform fees. A month can be paid in parts. */
export interface Settlement {
  id: string;
  canteenId: string;
  month: string;
  amount: number;
  reference: string;
  settledAt: string;
  recordedBy: string;
}

export interface Settings {
  convenienceFee: number;
  paymentWindowMinutes: number;
  demoAlwaysOpen: boolean;
  platformOpen: boolean;
}

export interface Secrets {
  session: string;
  qr: string;
}

export interface Db {
  version: number;
  seedDate: string;
  secrets: Secrets;
  users: User[];
  canteens: Canteen[];
  categories: Category[];
  items: FoodItem[];
  carts: Record<string, Cart>;
  orders: Order[];
  payments: Payment[];
  refunds: Refund[];
  notifications: Notification[];
  reviews: Review[];
  complaints: Complaint[];
  favourites: Record<string, string[]>;
  settings: Settings;
  audit: AuditLog[];
  tokenSeq: Record<string, number>;
  paymentLogs: PaymentLog[];
  settlements: Settlement[];
}
