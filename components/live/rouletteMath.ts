import type { LiveEntry, LiveResult } from "@/lib/live/types";

export function wheelGeometry(entries: LiveEntry[], result?: LiveResult) {
  const items = entries
    .filter((entry) => entry.status === "admitted")
    .slice(0, 12)
    .map((entry) => ({ id: entry.id, name: entry.name }));
  if (result && !items.some((entry) => entry.id === result.entryId)) {
    if (items.length === 12) items.pop();
    items.push({ id: result.entryId, name: result.name });
  }
  const slots = Math.max(6, items.length);
  const winner = result
    ? items.findIndex((entry) => entry.id === result.entryId)
    : -1;
  const target = winner < 0 ? 0 : 360 * 5 - ((winner + 0.5) * 360) / slots;
  return { items, slots, target };
}

export function angleAt(
  target: number,
  start: number,
  end: number,
  serverTime: number,
  reduced = false,
) {
  const elapsed =
    end > start
      ? Math.min(1, Math.max(0, (serverTime - start) / (end - start)))
      : 1;
  if (reduced) return elapsed === 1 ? target : 0;
  return target * (1 - Math.pow(1 - elapsed, 2.7));
}
