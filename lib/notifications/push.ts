import {setVapidDetails,sendNotification} from "web-push";
import { z } from "zod";
import { database } from "../server/database";
import { hash, seal, unseal } from "../server/security";
import { check } from "../server/model";
import { expText } from "../experience/copy";
import type { Language } from "../i18n/locale";
export function pushConfig() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY,
    privateKey = process.env.WEB_PUSH_PRIVATE_KEY,
    subject = process.env.WEB_PUSH_SUBJECT;
  if (!publicKey || !privateKey || !subject) return null;
  try {
    setVapidDetails(subject, publicKey, privateKey);
    return { publicKey };
  } catch {
    return null;
  }
}
const subscription = z.object({
  endpoint: z.url({ protocol: /^https$/ }).max(2048),
  expirationTime: z.number().positive().nullable().optional(),
  keys: z.object({
    auth: z.string().regex(/^[\w-]{22}={0,2}$/),
    p256dh: z.string().regex(/^[\w-]{87}=?$/),
  }),
});
function checkEndpoint(value: string) {
  const url = new URL(value);
  check(
    !url.port &&
      !url.username &&
      !url.password &&
      !url.hash &&
      [
        "fcm.googleapis.com",
        "updates.push.services.mozilla.com",
        "web.push.apple.com",
        "push.services.mozilla.com",
      ].includes(url.hostname),
    "Invalid push endpoint",
  );
}
export async function registerDevice(
  account: string,
  payload: unknown,
  lang: Language,
) {
  check(pushConfig(), "Unavailable", 503);
  const p = z
    .object({ subscription, reward: z.boolean(), queue: z.boolean() })
    .parse(payload);
  checkEndpoint(p.subscription.endpoint);
  const db = await database(),
    id = hash(p.subscription.endpoint),
    secret = (await seal(JSON.stringify(p.subscription))).ciphertext;
  const rows = await db.rows(
    "INSERT INTO push_device(id,account_id,secret,lang,reward,queue,expires) VALUES($1,$2,$3,$4,$5,$6,$7) ON CONFLICT(id) DO UPDATE SET secret=excluded.secret,lang=excluded.lang,reward=excluded.reward,queue=excluded.queue,expires=excluded.expires WHERE push_device.account_id=excluded.account_id RETURNING id",
    [
      id,
      account,
      secret,
      lang,
      p.reward,
      p.queue,
      p.subscription.expirationTime
        ? new Date(p.subscription.expirationTime)
        : null,
    ],
  );
  check(rows.length, "Subscription already registered", 409);
}
export async function flushPush() {
  if (!pushConfig()) return;
  const db = await database();
  await db.rows("DELETE FROM push_device WHERE expires<=now()");
  await db.rows("DELETE FROM push_delivery WHERE expires<=now()");
  for (let i = 0; i < 20; i++) {
    const claimed = await db.transaction(async (tx) => {
      const [row] = await tx.rows<{
        device: string;
        event: string;
        kind: "queue" | "reward";
        href: string;
        secret: string;
        lang: Language;
        attempts: number;
      }>(
        "SELECT p.device,p.event,p.kind,p.href,d.secret,d.lang,p.attempts FROM push_delivery p JOIN push_device d ON d.id=p.device WHERE p.state='pending' AND p.ready<=now() AND p.expires>now() AND ((p.kind='reward' AND d.reward) OR (p.kind='queue' AND d.queue)) ORDER BY p.ready LIMIT 1 FOR UPDATE OF p SKIP LOCKED",
      );
      if (!row) return;
      await tx.rows(
        "UPDATE push_delivery SET ready=now()+interval '5 minutes',attempts=attempts+1 WHERE device=$1 AND event=$2",
        [row.device, row.event],
      );
      return row;
    });
    if (!claimed) break;
    const row = claimed;
    try {
      const sub = subscription.parse(JSON.parse(await unseal(row.secret)));
      checkEndpoint(sub.endpoint);
      await sendNotification(
        sub,
        JSON.stringify({
          title: "Backstage",
          body: expText(row.lang)(row.kind),
          href: row.href,
          tag: hash(row.event),
        }),
        { TTL: 60, timeout: 4000 },
      );
      await db.rows(
        "UPDATE push_delivery SET state='sent' WHERE device=$1 AND event=$2",
        [row.device, row.event],
      );
    } catch (e) {
      if ([404, 410].includes((e as { statusCode: number }).statusCode))
        await db.rows("DELETE FROM push_device WHERE id=$1", [row.device]);
      else if (row.attempts >= 2)
        await db.rows(
          "UPDATE push_delivery SET state='failed' WHERE device=$1 AND event=$2",
          [row.device, row.event],
        );
    }
  }
}
