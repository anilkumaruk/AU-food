// Runs once when the server starts. Paytm's webhook is the main signal; this checks the
// Transaction Status API for unpaid orders in case a webhook never arrives.
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { startPaymentPoller } = await import("./lib/payments");
  startPaymentPoller();
}
