import { clock } from "./client";

const esc = (text: unknown) =>
  String(text ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c] as string);

/** The chef's ticket: food only, so no prices and no customer details. Sized for 80mm thermal paper. */
export function kitchenTicketHtml(order: any, canteenName: string, copy = false) {
  const items = order.lines.map((l: any) => `
    <div class="item">
      <div class="line"><span class="qty">${esc(l.qty)} x</span><span class="name">${esc(l.name)}</span></div>
      <div class="sub">${l.isVeg ? "VEG" : "NON-VEG"}</div>
      ${l.options.length ? `<div class="sub">${l.options.map((o: any) => esc(o.name)).join(", ")}</div>` : ""}
      ${l.instructions ? `<div class="note">NOTE: ${esc(l.instructions)}</div>` : ""}
    </div>`).join("");
  const count = order.lines.reduce((sum: number, l: any) => sum + l.qty, 0);
  return `<!doctype html><html><head><meta charset="utf-8"><title>Kitchen ticket ${esc(order.token)}</title><style>
    @page { size: 80mm auto; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; width: 80mm; padding: 4mm; color: #000; background: #fff; font: 13px/1.35 "Courier New", Courier, monospace; }
    .center { text-align: center; }
    .canteen { font-size: 15px; font-weight: 700; }
    .label { font-size: 12px; letter-spacing: 1px; }
    .copy { margin-top: 1mm; border: 2px solid #000; font-weight: 700; }
    .token { margin: 2mm 0; font-size: 44px; line-height: 1; font-weight: 700; }
    .rule { margin: 2mm 0; border-top: 1px dashed #000; }
    .row { display: flex; justify-content: space-between; gap: 2mm; }
    .row b { white-space: nowrap; }
    .item { padding: 1.5mm 0; break-inside: avoid; }
    .line { display: flex; gap: 2mm; font-size: 16px; font-weight: 700; }
    .qty { flex: none; }
    .name { overflow-wrap: anywhere; }
    .sub { padding-left: 2mm; font-size: 12px; overflow-wrap: anywhere; }
    .note { margin-top: 1mm; padding: 1mm 2mm; border: 2px solid #000; font-weight: 700; overflow-wrap: anywhere; }
  </style></head><body>
    <div class="center">
      <div class="canteen">${esc(canteenName)}</div>
      <div class="label">KITCHEN TICKET</div>
      ${copy ? `<div class="copy">COPY - DO NOT COOK AGAIN</div>` : ""}
      <div class="token">${esc(order.token)}</div>
    </div>
    <div class="row"><span>Ordered</span><b>${esc(clock(order.placedAt))}</b></div>
    <div class="row"><span>Pickup by</span><b>${esc(clock(order.pickupAt))}</b></div>
    <div class="rule"></div>
    ${items}
    <div class="rule"></div>
    <div class="row"><span>Total items</span><b>${esc(count)}</b></div>
    <div class="row"><span>Printed</span><b>${esc(clock(new Date()))}</b></div>
    <div class="center sub">${esc(order.number)}</div>
  </body></html>`;
}

/** Prints through the browser to the default printer, without leaving the screen. */
export function printKitchenTicket(order: any, canteenName: string, copy = false) {
  const frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.style.cssText = "position:fixed;width:0;height:0;border:0;";
  frame.dataset.kitchenTicket = order.token;
  frame.srcdoc = kitchenTicketHtml(order, canteenName, copy);
  frame.onload = () => {
    const win = frame.contentWindow;
    if (!win) return;
    win.addEventListener("afterprint", () => frame.remove());
    win.focus();
    win.print();
  };
  document.body.append(frame);
}
