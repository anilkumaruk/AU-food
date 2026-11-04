// All business logic runs on campus time regardless of where the server is hosted.
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function shifted(d: Date) {
  return new Date(d.getTime() + IST_OFFSET_MS);
}

export function istDateKey(d: Date = new Date()) {
  return shifted(d).toISOString().slice(0, 10);
}

export function istMinutes(d: Date = new Date()) {
  const s = shifted(d);
  return s.getUTCHours() * 60 + s.getUTCMinutes();
}

export function istHour(d: Date = new Date()) {
  return shifted(d).getUTCHours();
}

export function hhmmToMinutes(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function addMinutes(d: Date, minutes: number) {
  return new Date(d.getTime() + minutes * 60_000);
}

export function daysAgo(n: number, from: Date = new Date()) {
  return new Date(from.getTime() - n * 86_400_000);
}
