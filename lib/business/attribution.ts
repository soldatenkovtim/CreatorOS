import { z } from "zod";
const label = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);
export const touch = z
  .object({
    landing: z
      .string()
      .regex(/^\/(?:auth\/(?:login|register)|[arc]\/[A-Za-z0-9_-]{1,100}|)$/),
    source: label,
    medium: label.optional(),
    campaign: label.optional(),
    content: label.optional(),
    time: z.number().int().positive(),
  })
  .strict();
const attribution = z.object({ first: touch, last: touch }).strict();
export type Touch = z.infer<typeof touch>;
export function readTouches(raw?: string, windowDays = 30) {
  if (!raw || raw.length > 3000) return null;
  try {
    const result = attribution.parse(JSON.parse(raw)),
      now = Date.now();
    return result.first.time <= result.last.time &&
      result.last.time <= now &&
      now - result.first.time <= windowDays * 86400000
      ? result
      : null;
  } catch {
    return null;
  }
}
export function publicTouch(url: URL): Touch | null {
  const result = touch.safeParse({
    landing: url.pathname,
    source: url.searchParams.get("utm_source"),
    medium: url.searchParams.get("utm_medium") || undefined,
    campaign: url.searchParams.get("utm_campaign") || undefined,
    content: url.searchParams.get("utm_content") || undefined,
    time: Date.now(),
  });
  return result.success ? result.data : null;
}
export function attributionWindow() {
  const days = Number(process.env.BACKSTAGE_ATTRIBUTION_DAYS ?? 30);
  return Number.isInteger(days) && days >= 1 && days <= 90 ? days : 30;
}
