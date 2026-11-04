# AU Food architecture

## System

```
 Student/Faculty   Canteen admin   Kitchen   Counter   Token TV   Super admin
        │                │            │         │          │           │
        └────────────────┴─ HTTPS + live stream (SSE) ─────┴───────────┘
                                      │
                         Next.js server (one process)
          ┌───────────────────────────┼───────────────────────────┐
     Auth & roles            Order state machine            Event bus
     signed cookies          pricing, tokens, QR,           identifiers only
     per surface             refunds, audit log                   │
                                      │                     pushes "changed"
                               Data store  ◄── Webhook + status check ◄── Paytm (each canteen's MID)
                               data/db.json    (checksum, MID and         (mock, staging or
                                               amount verified)            production)
```

Key decisions:

- **The server is the only source of truth.** Clients send item IDs and a pickup choice. Prices, totals, roles and canteen access are all decided on the server.
- **A payment only becomes real when Paytm confirms it to the server.** The student pays by UPI through the canteen's own Paytm merchant account, so the money settles to the canteen. The app never trusts what the UPI app shows: it polls AU Food's server, which accepts only a checksum-verified Paytm webhook or a signed Transaction Status reply, with the right MID and the exact amount. `settlePayment` in `src/lib/payments.ts` is the only place an order becomes paid, and it is idempotent.
- **Live events carry identifiers, not data.** A screen hears "order X changed" and re-fetches through its authorised API, so the stream can't leak anything and each role sees only its own view.
- **Sessions are per surface.** Student, admin, kitchen, counter and super admin each have their own cookie, and each screen states which it is acting as. This lets a shared kitchen tablet stay separate from personal logins, and lets one laptop run the whole demo.

## Code map

| Path | Purpose |
|---|---|
| `src/lib/orders.ts` | State machine, pricing, tokens, QR signing, refunds |
| `src/lib/payments.ts` | Starting Paytm payments, settling results (webhook, callback, status check), the background status poller |
| `src/lib/paytm/` | Paytm API calls and checksums (`api.ts`), environment and encrypted merchant keys (`config.ts`), the built-in mock Paytm (`mock.ts`) |
| `src/lib/settlements.ts` | Monthly and weekly settlement figures per canteen, and payments recorded from canteens |
| `src/lib/auth.ts` | Sessions and the authorisation gate |
| `src/lib/views.ts` | What each API returns, and reports |
| `src/lib/seed.ts` | Sample canteens, menus and history |
| `src/lib/db.ts` | Data store. This is what Supabase replaces |
| `src/app/api/` | HTTP routes |
| `src/app/{app,admin,kitchen,counter,display,super}/` | The six interfaces |
| `supabase/schema.sql` | Production Postgres schema with RLS |
| `tests/e2e.mjs` | End-to-end checks |

## Order lifecycle

```
payment_pending ──paid──► placed ──► accepted ──► preparing ──► ready ──► collected
      │                     │           │
   expired or            cancelled   rejected (admin, with a reason)
   cancelled                 └─────┬─────┘
                                   ▼
                            refund_pending ──super admin──► refunded
```

| Action | Who | From |
|---|---|---|
| Accept | Canteen admin, kitchen, counter (prints the chef's ticket) | placed |
| Start preparing | Canteen admin, kitchen | accepted |
| Mark ready | Canteen admin, kitchen | preparing |
| Reject with reason | Canteen admin | placed, accepted |
| Cancel | Customer | placed (or unpaid) |
| Collect | Counter staff | ready |
| Process refund | Super admin | refund_pending |

**Refund policy in this prototype:** an order that never reaches the customer is refunded in full, including the ₹5 fee, because the fee applies to successful orders only. A payment that arrives after an order has closed is refunded automatically. The university may want to review this policy before launch.

## Safeguards

| Risk | Protection |
|---|---|
| Tampered price or total | Ignored. Everything is recalculated on the server, and totals are checked against the gateway amount |
| Fake "payment done" from the app | Ignored. Only Paytm's checksum-verified webhook or signed status reply can mark an order paid |
| Forged webhook | `CHECKSUMHASH` verified with the canteen's key (Paytm's own library); MID must match the attempt; amount must equal the server's total to the paisa |
| Duplicate or late webhook | Applying a result twice changes nothing. A payment that lands after the order expired or was cancelled, or a second payment for one order, is refunded automatically |
| Lost webhook | Transaction Status API checked every 45 s for unpaid orders, and every 5 s while the payment page is open |
| Leaked merchant keys | Stored AES-256-GCM encrypted; never returned by any API; masked in the payment log and the activity log |
| Forged QR code | HMAC-signed payload compared in constant time |
| Collecting twice | Status check inside a single atomic step (tested with 5 simultaneous requests), and a re-scan shows when it was collected |
| Wrong canteen | Checked on every staff action. The response names the correct canteen without revealing the order |
| Personal data on the TV | The display API returns tokens only. Kitchen tickets omit the customer's identity |
| Brute-force sign-in | Rate limiting, and scrypt password hashing |

## User flows

**Student:** home → canteen → add items (customise if needed) → cart → choose pickup time → review the fee → Pay with UPI → choose a UPI app (or scan the QR code on a laptop) → Confirming payment… → Paytm confirms to the server → token and QR → live timeline → scan at counter → rate.

**Counter (accepting):** order appears with a chime → accept and print the chef's ticket.

**Kitchen:** order appears → accept if the counter hasn't → start preparing → mark ready.

**Counter:** scan the QR or search the token → four checks (canteen, paid, ready, not collected) → confirm handover.

**Canteen admin:** dashboard → accept or reject with a prep estimate → edit menu and prices → pause when overloaded → reports.

**Super admin:** platform totals and fee revenue → canteens and accounts → payments, settlements, refunds and complaints → settings and activity log.

**Monthly settlement:** month ends → canteen and AU Food see the same fees due on the Settlement tabs → canteen pays AU Food by UPI or bank transfer → super admin records it with the reference → both sides see Settled.

## Moving to production

1. Create a Supabase project and apply `supabase/schema.sql`.
2. Replace `src/lib/db.ts` and its callers with SQL. Move each state change into one database transaction, as the current atomic steps assume.
3. Replace the live stream's event bus with Supabase Realtime, since serverless functions don't share memory.
4. Move sign-in to Supabase Auth and restrict it to the university's email domain or SSO.
5. Complete Razorpay onboarding. Create real orders in `createPendingOrder`, open Razorpay Checkout on the client, and call its refund API in `processRefund`. The webhook handler already reads Razorpay's documented format.
6. Add Firebase Cloud Messaging, then deploy to Vercel with `DEMO_MODE=false`.
