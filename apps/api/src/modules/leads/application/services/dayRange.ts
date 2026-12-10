const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/** Start of "today" and "tomorrow" in India (IST), as real instants. Follow-ups are due by IST day. */
export function istDayRange(now: Date): { start: Date; end: Date } {
  const istStartMs = Math.floor((now.getTime() + IST_OFFSET_MS) / DAY_MS) * DAY_MS;
  const start = new Date(istStartMs - IST_OFFSET_MS);
  return { start, end: new Date(start.getTime() + DAY_MS) };
}
