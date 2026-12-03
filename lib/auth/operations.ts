import { queueSecurityMail, type Purpose } from "./mail";
import type { Language } from "../i18n/locale";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { identity, check } from "../server/model";
import { encryptPassword, hash, matches } from "../server/security";
import { authEvent } from "./events";
const password = z.string().min(10).max(128);
export async function limit(db: Connection, bucket: string, max: number) {
  const [usage] = await db.rows<{ count: number }>(
    "INSERT INTO rate_window VALUES($1,1,now()+interval '10 minutes') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_window.expires<=now() THEN 1 ELSE rate_window.count+1 END, expires=CASE WHEN rate_window.expires<=now() THEN excluded.expires ELSE rate_window.expires END RETURNING count",
    [hash("identity:" + bucket)],
  );
  check(usage.count <= max, "busy", 429);
}
export async function redeem(
  purpose: Purpose,
  token: unknown,
  newPassword: unknown,
  session?: string,
  lang: Language = "ru",
) {
  const digest = hash(
    z
      .string()
      .regex(/^[A-Za-z0-9_-]{43}$/)
      .parse(token),
  );
  const secret =
    purpose === "verify"
      ? null
      : await encryptPassword(password.parse(newPassword));
  const db = await database();
  await db.transaction(async (tx) => {
    const [row] = await tx.rows<{
      id: string;
      address: string;
      email: string | null;
    }>(
      "SELECT a.id,c.address,a.email FROM identity_challenge c JOIN account a ON a.id=c.account_id WHERE c.digest=$1 AND c.purpose=$2 AND c.expires>now() FOR UPDATE OF a,c",
      [digest, purpose],
    );
    check(row, "invalid", 410);
    if (purpose !== "reset")
      check((await identity(tx, session))?.id === row.id, "invalid", 403);
    check(
      purpose === "add" ? row.email === null : row.address === row.email,
      "invalid",
      410,
    );
    await tx.rows(
      "UPDATE account SET email=$2,email_verified_at=now(),password=coalesce($3,password) WHERE id=$1",
      [row.id, row.address, secret],
    );
    await tx.rows("DELETE FROM identity_challenge WHERE account_id=$1", [
      row.id,
    ]);
    if (purpose !== "verify")
      await queueSecurityMail(
        tx,
        row.id,
        purpose === "reset" ? "change" : "link",
        lang,
      );
    if (purpose === "reset") {
      await tx.rows("DELETE FROM session_record WHERE account_id=$1", [row.id]);
      await authEvent(tx, "password_reset.completed", "email", row.id);
    }
  });
}
export async function manage(
  action: string,
  session: string | undefined,
  current: unknown,
  replacement: unknown,
  lang: Language = "ru",
) {
  const db = await database();
  await db.transaction(async (tx) => {
    const user = await identity(tx, session);
    check(user && session, "wrong", 401);
    const [account] = await tx.rows<{
      password: string | null;
      verified: boolean;
    }>(
      "SELECT password,email_verified_at IS NOT NULL AS verified FROM account WHERE id=$1 FOR UPDATE",
      [user.id],
    );
    if (action !== "revoke") {
      check(
        account.password &&
          (await matches(z.string().max(128).parse(current), account.password)),
        "wrong",
        403,
      );
      if (action === "change") {
        await queueSecurityMail(tx, user.id, "change", lang);
        await tx.rows("UPDATE account SET password=$2 WHERE id=$1", [
          user.id,
          await encryptPassword(password.parse(replacement)),
        ]);
        await tx.rows("DELETE FROM identity_challenge WHERE account_id=$1", [
          user.id,
        ]);
      } else {
        check(action === "unlink" && account.verified, "unlinkHint", 409);
        const removed = await tx.rows(
          "DELETE FROM twitch_identity WHERE account_id=$1 RETURNING account_id",
          [user.id],
        );
        if (removed.length)
          await queueSecurityMail(tx, user.id, "unlink", lang);
        if (removed.length)
          await authEvent(tx, "identity.unlinked", "twitch", user.id);
      }
    }
    await tx.rows(
      "DELETE FROM session_record WHERE account_id=$1 AND digest<>$2",
      [user.id, hash(session)],
    );
  });
}
