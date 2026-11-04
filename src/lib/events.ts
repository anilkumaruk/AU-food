import { EventEmitter } from "node:events";

// Events carry identifiers only. Clients react by re-fetching through the authorised
// API, so nothing sensitive ever travels on the stream.
export interface LiveEvent {
  type: "order" | "canteen" | "menu" | "notification";
  canteenId?: string;
  customerId?: string;
  orderId?: string;
}

const g = globalThis as unknown as { __aufBus?: EventEmitter };
export const bus = g.__aufBus ?? (g.__aufBus = new EventEmitter().setMaxListeners(0));

export function publish(event: LiveEvent) {
  bus.emit("event", event);
}
