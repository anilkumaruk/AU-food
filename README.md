# AU Food

Multi-canteen food pre-ordering and pickup for Alliance University: browse, order, pay, get a token, track it live, and collect with a QR code.

This is a working prototype for the E-Cell incubator pitch. The backend, order logic and live updates are real. Payments are UPI only, through each canteen's own Paytm merchant account, so money goes straight to the canteen. Paytm is simulated by default (`PAYTM_ENV=mock`), so no money moves in the demo. Past sales are sample data.

## Run it

You need Node 20 or newer.

```bash
npm install
npm run build
npm start
```

Open **http://localhost:3000**. That page opens every screen, already signed in, and shows a QR code for trying the student app on a phone on the same Wi-Fi.

To sign in by hand, the password for every demo account is `demo1234`.

| Role | Email |
|---|---|
| Student | `student@alliance.edu.in` |
| Faculty | `faculty@alliance.edu.in` |
| Canteen admin | `aromos.admin@aufood.demo` |
| Kitchen | `aromos.kitchen@aufood.demo` |
| Counter | `aromos.counter@aufood.demo` |
| Super admin | `super@aufood.demo` |

For other canteens, replace `aromos` with `savi-sanidhi`, `alfresco`, `admin-block` or `food-court`.

## Screens

| Screen | URL |
|---|---|
| Student and faculty app | `/app` |
| Canteen admin | `/admin` |
| Kitchen display | `/kitchen` |
| Counter | `/counter` |
| Token TV (no login) | `/display/aromos` |
| Super admin | `/super` |

## Five-minute demo script

**Before you present**
1. Open Super admin, then Settings, and press **Reset demo data**. This makes the live boards look fresh. Sample orders are timed from the moment of the reset.
2. Open the Kitchen, Counter and Token TV screens for Aromos, and arrange them side by side. Open the student app on your phone or in a narrow window.
3. Turn on sound on the TV screen. Browsers block audio until you click once.

**During the pitch**
1. **Student:** order a Masala Dosa at Aromos. Point out the ₹60 food + ₹5 platform fee = ₹65 summary, then tap **Pay ₹65 with UPI**. A simulated UPI app opens (with real Paytm, this is GPay, PhonePe or Paytm). Tap **Pay ₹65.00**. The app shows **Confirming payment…**, then the token and pickup QR once the server has Paytm's confirmation.
   To show the safety net, pay with **Bank declines** (the student gets **Try again**) or with **Pay, but Paytm's webhook gets lost** (the order still goes through a few seconds later, from the status check).
2. **Counter:** the order has already arrived with no refresh. Press **Accept and print ticket**. The chef's ticket prints with the food details.
   **Kitchen:** press Start preparing, then Mark ready. The student's timeline and the TV move with each press.
3. **Counter:** press **Start camera** and show the phone's QR code to the laptop webcam, then confirm the handover.
4. **Fraud check:** scan the same code again. The counter refuses with "Already collected". This is usually the moment people remember.
5. **Canteen admin:** change a price and pause orders, and watch the student app update.
6. **Super admin:** show the ₹5 fee totals, then press **Simulate lunch rush** on the Settings tab and let every screen fill up.
7. **Settlements:** on the super admin's **Settlements** tab, show what each canteen owes AU Food for last month. Press **Record payment** for one canteen, then open that canteen's **Settlement** tab to show it now reads Settled. **Orders** downloads every order behind the figures.

**Camera on a phone:** browsers only allow camera access on HTTPS or localhost. Run the counter on the laptop. On any other device, use token search or the **Photo** button.

**Say this about the numbers:** the sales and order history are generated sample data, and the dashboards label them that way. Don't present them as traction.

## What is real and what isn't

| Area | Prototype | Needed for launch |
|---|---|---|
| Orders, roles, QR checks, duplicate protection, audit log, live updates | Real and tested | Move to Supabase (below) |
| Payments | Paytm UPI integration built to Paytm's docs: Initiate Transaction, Process Transaction with `UPI_INTENT`, checksum-verified S2S webhook, Transaction Status API backup check every 45 s, 15-minute expiry. Each canteen uses its own Paytm MID and merchant key, encrypted on the server. Tested end to end against a built-in mock Paytm that signs with Paytm's own checksum library | Test on Paytm staging with a test MID and key (see "Paytm setup"), then each canteen signs up for its own Paytm merchant account and enters it in Canteen settings. AU Food invoices canteens monthly for its fees. Refunds are issued by the canteen from its Paytm dashboard |
| Database | JSON file on one server | Apply `supabase/schema.sql`, then rewrite `src/lib/db.ts` and its callers as SQL. The schema loads on Postgres with RLS and constraints checked, but hasn't been run on a live Supabase project |
| Sign-in | Email and password with signed cookies | Supabase Auth, ideally university SSO. New accounts don't verify email yet |
| Notifications | In-app, toast, and browser alerts | Firebase Cloud Messaging for push when the app is closed |
| Hosting | One Node process | Vercel plus Supabase. **The prototype itself won't work on Vercel**, because it needs one long-running process and a writable disk. Use a laptop, or a single-server host such as Railway or Render |
| Rate limiting | In memory, per process | Shared store such as Redis, with the real client IP from the host |
| Ticket printing | Prints through the browser to the default printer, on 80mm paper | Install the printer as the system default and start Chrome with `--kiosk-printing` to skip the print dialog |
| Not built | Admin screens for editing customisation options, and renaming or deleting categories | |

**Before any real deployment,** set `DEMO_MODE=false`. It switches off one-click sign-in and the demo tools. Then change every demo password.

## Settlement with canteens

Students pay each canteen directly, so each canteen holds AU Food's ₹5 platform fees and pays them over once a month.
- **Super admin → Settlements:** every canteen, monthly or weekly. For each canteen the report shows:
  - successful orders
  - food sales (what the canteen keeps)
  - platform fees (owed to AU Food)
  - total collected
  - refunded orders
  - paid, balance and status
- **Canteen admin → Settlement:** the same figures for that canteen only, so both sides work from one set of numbers.
- **Which orders carry a fee:** only successful orders. Rejected, cancelled and refunded orders were paid back in full, fee included, so no fee is due on them.
- **Recording payments:** the super admin records each payment from a canteen with its UPI or bank reference. Part payments are allowed, and a month can't be settled until it has ended. Every change is in the activity log.
- **Downloads:** **CSV** downloads the summary. **Orders** downloads every order behind a row, with its Paytm transaction ID and UPI reference.
- **Weeks** run Monday to Sunday and are for checking along the way. Settlement itself is monthly.

## Payment modes

Set `PAYMENT_PROVIDER` in `.env`:

- **`upi`: direct UPI, free.**
  - Students pay `UPI_ID` from any UPI app, with the amount filled in, or by scanning the QR code on a laptop.
  - They then enter the 12-digit UPI reference.
  - Counter staff, the canteen admin or the super admin check the money in the UPI app or soundbox and tap **Received** under **Check UPI payments**. Only then does the order get its token.
  - No gateway and no fees, but every payment needs that one tap.
- **`paytm`: Paytm gateway.** Confirmed automatically, on each canteen's own Paytm merchant account (setup below). Paytm's gateway may charge for UPI, so confirm its rate first.

Tests: `npm run test:upi` for UPI mode, and `npm run test:e2e` with `PAYMENT_PROVIDER=paytm` for Paytm mode.

## Paytm setup

Settings live in environment variables; [.env.example](.env.example) lists them all.

1. **Mock (default).** `PAYTM_ENV=mock` runs a simulated Paytm and UPI app inside AU Food. Nothing to configure.
2. **Staging.** Set:
   - `PAYTM_ENV=staging`
   - `PAYTM_KEY_ENCRYPTION_KEY` (64 hex characters)
   - `PUBLIC_BASE_URL`, a public HTTPS address such as a tunnel to your laptop

   Then either set `PAYTM_TEST_MID`, `PAYTM_TEST_MERCHANT_KEY` and `PAYTM_TEST_WEBSITE` from the Paytm dashboard's test mode, or enter them in Canteen settings. In the Paytm dashboard, set the Payment Status webhook to `PUBLIC_BASE_URL/api/payments/paytm/webhook`.
3. **Production.** Set `PAYTM_ENV=production` and `DEMO_MODE=false`. Each canteen enters its live MID, website name and merchant key in Canteen settings, and sets the same webhook URL in its own Paytm dashboard.

**Check on staging before launch.** Paytm's public docs leave these out, so the code handles the likely cases and they need confirming with a real staging account:
- **Webhook format.** The docs don't say whether the webhook arrives form-encoded or as JSON. Both are accepted.
- **Webhook reply and retries.** The docs don't give the expected reply or the retry policy. The server replies HTTP 200 with JSON, and the status check covers missed webhooks.
- **`websiteName`.** The value comes from each merchant's dashboard. `WEBSTAGING` is only a default for the staging test account.
- **iPhone.** A `upi://` link doesn't show an app chooser on iPhone. Paytm offers app-specific iOS links, but their request fields aren't on the public page. Until then, iPhone users can scan the QR code, or the link opens their default UPI app.
- **Real UPI apps.** Pay a real ₹1 order from GPay, PhonePe and Paytm, on Android and iPhone.

UPI on Paytm's Standard plan is listed at 0%. Confirm this in writing for each canteen's account. The new network fee from 15 October 2026 applies only to UPI payments above ₹2,000.

## Sample content to replace

- **Canteens:** Aromos, Savi Sanidhi, Alfresco and Admin Block are from the brief. **Food Court is a placeholder**, because the brief needs five. Edit `CANTEENS` in `src/lib/seed.ts`.
- **Menus, prices and hours** are invented examples.
- **Photos** come from Wikipedia. See [docs/IMAGE_CREDITS.md](docs/IMAGE_CREDITS.md).

## Tests

```bash
PAYTM_ENV=mock PAYTM_POLL_SECONDS=2 npm start   # in one terminal
npm run test:e2e         # in another
```

This runs 219 checks against the running server. They cover the full order flow and every Paytm case: success, bank failure, user cancel, duplicate webhooks, a lost webhook caught by the status check, a late payment after the order closed, paying twice, amount mismatch, forged checksums and wrong MIDs. They also cover wrong-canteen access, simultaneous collection, and that merchant keys never appear in any response. The last check waits about a minute for an order to expire; set `QUICK=1` to skip it. It ends with a demo data reset, so don't run it during a pitch.

## Notes

- Demo data lives in `data/db.json`. It regenerates on first start each day, or run `npm run reset` and restart.
- Payments go to each canteen's own Paytm account, not to an AU Food account, because holding money for merchants needs an RBI payment aggregator licence.
- Demo mode ignores canteen hours so the demo works at any time. Turn this off in Super admin, Settings.
- If this folder stays in iCloud Drive, set it to "Keep Downloaded" or copy it elsewhere before presenting, so iCloud can't offload `node_modules` at a bad moment.

Architecture, data model and user flows are in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
