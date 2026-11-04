import type { PaymentProvider } from "./types";

// Direct UPI: the student pays a UPI ID straight from their UPI app, with no gateway and no fees.
// Nothing tells the server the money arrived, so staff confirm each payment. Kept free of db imports.

const UPI_ID = /^[a-zA-Z0-9._-]{2,256}@[a-zA-Z]{2,64}$/;
export const isUpiId = (value: string) => UPI_ID.test(value);

/** PAYMENT_PROVIDER picks the mode; without it, a configured UPI_ID means direct UPI. */
export function paymentProvider(): PaymentProvider {
  const p = process.env.PAYMENT_PROVIDER ?? (process.env.UPI_ID ? "upi" : "paytm");
  if (p !== "upi" && p !== "paytm") throw new Error(`PAYMENT_PROVIDER must be upi or paytm, not "${p}"`);
  return p;
}

export function upiPayee() {
  const id = process.env.UPI_ID?.trim().toLowerCase();
  if (!id) return null;
  if (!isUpiId(id)) throw new Error(`UPI_ID "${id}" is not a valid UPI ID`);
  return {
    id,
    name: process.env.UPI_PAYEE_NAME?.trim() || "AU Food",
    // Merchant category code from the payee's own UPI QR (the "mc" value), if the UPI apps need it.
    mc: process.env.UPI_MERCHANT_CODE?.trim() || undefined,
  };
}

/** The standard NPCI UPI link. Every UPI app opens it with the payee and amount filled in; the QR code holds the same text. */
export function upiLink(payee: NonNullable<ReturnType<typeof upiPayee>>, amountPaise: number, note: string) {
  const params = new URLSearchParams({ pa: payee.id, pn: payee.name, am: (amountPaise / 100).toFixed(2), cu: "INR", tn: note });
  if (payee.mc) params.set("mc", payee.mc);
  return `upi://pay?${params.toString().replace(/\+/g, "%20")}`;
}
