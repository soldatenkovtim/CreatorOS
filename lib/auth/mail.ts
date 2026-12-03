import { randomBytes } from "node:crypto";
import { writeFile, mkdir } from "node:fs/promises";
import path from "node:path";
import { database, localDir, type Connection } from "../server/database";
import { hash } from "../server/security";
import { check } from "../server/model";
import type { Language } from "../i18n/locale";
import { renderMail, type Template } from "../communications/template";
export type Purpose = "reset" | "verify" | "add";
export function mailReady() {
  try {
    const origin = new URL(process.env.AUTH_PUBLIC_ORIGIN || "");
    if (origin.origin !== process.env.AUTH_PUBLIC_ORIGIN) return false;
    if (localMail())
      return ["localhost", "127.0.0.1"].includes(origin.hostname);
    return (
      origin.protocol === "https:" &&
      !!process.env.RESEND_API_KEY &&
      !!process.env.AUTH_MAIL_FROM
    );
  } catch {
    return false;
  }
}
function localMail() {
  return (
    ["test", "local"].includes(process.env.BACKSTAGE_ENV || "") &&
    process.env.AUTH_MAIL_MODE === "file" &&
    !process.env.VERCEL
  );
}
export async function makeChallenge(
  tx: Connection,
  id: string,
  address: string,
  purpose: Purpose,
) {
  const token = randomBytes(32).toString("base64url");
  await tx.rows("DELETE FROM identity_challenge WHERE expires<=now()");
  await tx.rows(
    "INSERT INTO identity_challenge VALUES($1,$2,$3,$4,now()+interval '30 minutes')",
    [hash(token), id, purpose, address],
  );
  return token;
}
async function transport(
  address: string,
  kind: Template,
  lang: Language,
  href: string,
  key: string,
) {
  const letter = { to: address, ...renderMail(kind, lang, href) };
  if (localMail()) {
    const folder = path.join(localDir(), "mail");
    await mkdir(folder, { recursive: true, mode: 0o700 });
    await writeFile(path.join(folder, key + ".json"), JSON.stringify(letter), {
      mode: 0o600,
    });
    return { state: "local", id: null };
  }
  const reply = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Idempotency-Key": key,
      Authorization: "Bearer " + process.env.RESEND_API_KEY,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ ...letter, from: process.env.AUTH_MAIL_FROM }),
    signal: AbortSignal.timeout(6000),
    redirect: "error",
  });
  check(reply.ok, "mailOff", 503);
  const answer = await reply.json();
  return {
    state: "accepted",
    id: typeof answer.id === "string" ? answer.id : null,
  };
}
export async function deliver(
  id: string,
  address: string,
  purpose: Purpose,
  lang: Language,
) {
  const db = await database();
  const token = await makeChallenge(db, id, address, purpose);
  const delivery = hash(token);
  const url = new URL("/auth/" + purpose, process.env.AUTH_PUBLIC_ORIGIN);
  url.hash = token;
  await db.rows(
    "INSERT INTO email_delivery(id,account_id,template,lang,state,attempts) VALUES($1,$2,$3,$4,'sending',1)",
    [delivery, id, purpose, lang],
  );
  try {
    const result = await transport(address, purpose, lang, url.href, delivery);
    await db.rows(
      "UPDATE email_delivery SET state=$2,provider_id=$3 WHERE id=$1",
      [delivery, result.state, result.id],
    );
  } catch (e) {
    await db.rows("UPDATE email_delivery SET state='failed' WHERE id=$1", [
      delivery,
    ]);
    await db.rows("DELETE FROM identity_challenge WHERE digest=$1", [
      hash(token),
    ]);
    throw e;
  }
}

export async function queueSecurityMail(
  tx: Connection,
  id: string,
  kind: "change" | "link" | "unlink",
  lang: Language,
) {
  if (!mailReady()) return;
  await tx.rows(
    "INSERT INTO email_delivery(id,account_id,template,lang) SELECT $1,id,$3,$4 FROM account WHERE id=$2 AND email_verified_at IS NOT NULL",
    [randomBytes(24).toString("hex"), id, kind, lang],
  );
}
export async function flushMail() {
  if (!mailReady()) return;
  const db = await database();
  for (let i = 0; i < 15; i++) {
    const [job] = await db.rows<{
      id: string;
      template: "change" | "link" | "unlink";
      lang: Language;
      attempts: number;
      email: string;
    }>(
      "WITH picked AS (SELECT d.id,a.email FROM email_delivery d JOIN account a ON a.id=d.account_id WHERE d.template IN ('change','link','unlink') AND d.state='pending' AND d.ready<=now() AND a.email_verified_at IS NOT NULL ORDER BY d.ready LIMIT 1 FOR UPDATE OF d SKIP LOCKED) UPDATE email_delivery d SET attempts=d.attempts+1,ready=now()+interval '10 minutes' FROM picked WHERE d.id=picked.id RETURNING d.id,d.template,d.lang,d.attempts,picked.email",
    );
    if (!job) break;
    try {
      const sent = await transport(
        job.email,
        job.template,
        job.lang,
        new URL("/account/security", process.env.AUTH_PUBLIC_ORIGIN).href,
        job.id,
      );
      await db.rows(
        "UPDATE email_delivery SET state=$2,provider_id=$3 WHERE id=$1",
        [job.id, sent.state, sent.id],
      );
    } catch {
      if (job.attempts >= 3)
        await db.rows("UPDATE email_delivery SET state='failed' WHERE id=$1", [
          job.id,
        ]);
    }
  }
  await db.rows(
    "DELETE FROM email_delivery WHERE created<now()-interval '30 days'",
  );
}
