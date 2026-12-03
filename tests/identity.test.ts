import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { makeChallenge } from "../lib/auth/mail";
import { redeem, manage } from "../lib/auth/operations";
import { database } from "../lib/server/database";
import { mutate } from "../lib/server/service";
import { identity } from "../lib/server/model";
import { hash } from "../lib/server/security";
import { returnPath } from "../lib/auth/return";
test("email ownership, recovery, session revocation and alternative sign-in", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(join(tmpdir(), "bs-identity-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = await database(),
    address = "account@example.invalid",
    old = "original-test-password",
    replacement = "replacement-test-password";
  const reg = await mutate("register", {
      name: "Listener",
      email: address,
      password: old,
    }),
    session = reg.token!;
  const account = (await identity(db, session))!;
  const verify = await makeChallenge(db, account.id, address, "verify");
  await redeem("verify", verify, null, session);
  assert.equal(
    (await db.rows("SELECT 1 FROM account WHERE email_verified_at IS NOT NULL"))
      .length,
    1,
  );
  const two = (await mutate("login", { email: address, password: old })).token!;
  await manage("revoke", session, null, null);
  assert.equal(await identity(db, two), null);
  const expired = await makeChallenge(db, account.id, address, "reset");
  await db.rows(
    "UPDATE identity_challenge SET expires=now()-interval '1 minute' WHERE digest=$1",
    [hash(expired)],
  );
  await assert.rejects(redeem("reset", expired, replacement));
  const reset = await makeChallenge(db, account.id, address, "reset");
  await redeem("reset", reset, replacement);
  await assert.rejects(redeem("reset", reset, replacement));
  assert.equal(await identity(db, session), null);
  const active = (
    await mutate("login", { email: address, password: replacement })
  ).token;
  await db.rows(
    "INSERT INTO twitch_identity(account_id,twitch_id,display_name,created_at) VALUES($1,'100','Listener',now())",
    [account.id],
  );
  await manage("unlink", active, replacement, null);
  assert.equal((await db.rows("SELECT 1 FROM twitch_identity")).length, 0);
  assert.equal(returnPath("/claim/raffle-1"), "/claim/raffle-1");
});
