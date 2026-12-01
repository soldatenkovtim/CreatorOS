import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomUUID } from "node:crypto";
import { database } from "../lib/server/database";
import { mutate } from "../lib/server/service";
import { identity } from "../lib/server/model";
import {
  sandboxProvider,
  receivePayment,
  renewSandbox,
} from "../lib/business/billing";
import {
  checkout,
  checkCapacity,
  attributeCampaign,
  exportAccount,
  metrics,
  planFor,
} from "../lib/business/core";
import {
  hqSection,
  retention,
  intervalRetention,
  funnels,
} from "../lib/business/hq";
test("HQ separation, referral registration, cohort maturity, sandbox entitlements and private export", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(join(tmpdir(), "bs-business-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = await database();
  async function register(name: string, code?: string) {
    const { token } = await mutate(
      "register",
      { name, email: name + "@example.test", password: "a-long-test-password" },
      undefined,
      "test",
      code,
    );
    return { token, id: (await identity(db, token))!.id };
  }
  const creator = await register("creator");
  const ws = (
    await mutate(
      "createWorkspace",
      { name: "Studio", slug: "studio" },
      creator.token,
    )
  ).id!;
  const [invite] = await db.rows<{ code: string }>(
    "INSERT INTO referral_link(owner_id) VALUES($1) RETURNING code",
    [creator.id],
  );
  const viewer = await register("viewer", invite.code);
  assert.equal(
    (
      await db.rows(
        "SELECT 1 FROM referral_signup WHERE inviter_id=$1 AND account_id=$2",
        [creator.id, viewer.id],
      )
    ).length,
    1,
  );
  for (const token of [undefined, creator.token, viewer.token])
    await assert.rejects(hqSection(db, token, "overview"));
  await db.rows("INSERT INTO platform_staff VALUES($1,'analyst')", [viewer.id]);
  assert.equal(
    (await hqSection(db, viewer.token, "analytics")).section,
    "analytics",
  );
  await assert.rejects(hqSection(db, viewer.token, "users"));
  const { id } = await mutate(
    "createReward",
    {
      title: "Reward",
      kind: "Key",
      winners: 1,
      starts: new Date(Date.now() - 10000).toISOString(),
      ends: new Date(Date.now() + 3600000).toISOString(),
      followRequired: false,
      codes: "fixture-secret",
    },
    creator.token,
  );
  await mutate("publish", { id }, creator.token);
  await mutate("join", { id }, viewer.token);
  await mutate("join", { id }, viewer.token);
  const counts = await metrics(db);
  assert.equal(counts.weekly_pairs, 1);
  assert.equal(counts.activated_creators, 1);
  assert.equal(counts.activated_viewers, 1);
  assert.equal(counts.dau, 2);
  assert.equal(counts.wau, 2);
  assert.equal(counts.mau, 2);
  assert.equal(counts.cross_creator_percent, 0);
  const cohort = await retention(db);
  assert.equal(cohort[0].size, 1);
  assert.equal(cohort[0].d1, null);
  const event = randomUUID();
  process.env.BACKSTAGE_SANDBOX_WEBHOOK_SECRET = "x".repeat(32);
  process.env.BACKSTAGE_ENV = "test";
  process.env.BACKSTAGE_BILLING_MODE = "sandbox";
  assert.equal((await planFor(db, ws)).advanced_reports, false);
  await assert.rejects(
    db.transaction((tx) => checkout(tx, viewer.id, ws, "Pro", event, false)),
  );
  for (let i = 0; i < 2; i++)
    await db.transaction((tx) =>
      checkout(tx, creator.id, ws, "Pro", event, false),
    );
  assert.equal(
    (await db.rows("SELECT 1 FROM sandbox_payment_event")).length,
    1,
  );
  assert.equal((await planFor(db, ws)).advanced_reports, true);
  await assert.rejects(
    db.transaction((tx) =>
      receivePayment(
        tx,
        "{}",
        String(Math.floor(Date.now() / 1000)),
        "0".repeat(64),
      ),
    ),
  );
  await db.transaction((tx) =>
    sandboxProvider.confirm(tx, {
      id: randomUUID(),
      workspace: ws,
      owner: creator.id,
      plan: "Pro",
      action: "cancel",
    }),
  );
  assert.equal((await planFor(db, ws)).code, "Pro");
  await db.rows(
    "UPDATE business_plan SET monthly_activity_limit=1 WHERE code='Pro'",
  );
  await assert.rejects(
    db.transaction((tx) => checkCapacity(tx, ws, "activity")),
  );
  // A cancelled period cannot be renewed by a retrying worker.
  await db.rows(
    "UPDATE sandbox_subscription SET expires=now()-interval '1 second' WHERE workspace_id=$1",
    [ws],
  );
  await db.transaction(renewSandbox);
  assert.equal((await planFor(db, ws)).code, "Free");
  await db.transaction((tx) =>
    sandboxProvider.confirm(tx, {
      id: randomUUID(),
      workspace: ws,
      owner: creator.id,
      plan: "Pro",
      action: "subscribe",
    }),
  );
  await db.rows(
    "UPDATE sandbox_subscription SET expires=now()-interval '1 second' WHERE workspace_id=$1",
    [ws],
  );
  const beforeRenew = (await db.rows("SELECT 1 FROM sandbox_invoice")).length;
  await db.transaction(renewSandbox);
  await db.transaction(renewSandbox);
  assert.equal(
    (await db.rows("SELECT 1 FROM sandbox_invoice")).length,
    beforeRenew + 1,
  );
  const funnel = await funnels(db);
  assert.deepEqual(
    funnel.map((s) => s.value),
    [2, 1, 1, 1],
  );
  const seen = await intervalRetention(db, "viewer");
  assert.equal(seen.length, 7);
  assert(seen.every((s) => s.observed === 0 && s.percent === null));
  const touch = {
    source: "newsletter",
    landing: "/auth/register",
    time: Date.now() - 50,
  };
  await attributeCampaign(
    db,
    viewer.id,
    JSON.stringify({ first: touch, last: { ...touch, source: "creator" } }),
  );
  const newer = { ...touch, source: "other" };
  await attributeCampaign(
    db,
    viewer.id,
    JSON.stringify({ first: newer, last: newer }),
  );
  const [stored] = await db.rows<{ source: string }>(
    "SELECT first_touch->>'source' AS source FROM acquisition_touch WHERE account_id=$1",
    [viewer.id],
  );
  assert.equal(stored.source, "newsletter");
  await db.rows(
    "UPDATE platform_staff SET role='administrator' WHERE account_id=$1",
    [viewer.id],
  );
  assert.equal(
    (
      await hqSection(db, viewer.token, "users", "", {
        role: "creator",
        status: "active",
      })
    ).rows.length,
    1,
  );
  assert.equal(
    (await hqSection(db, viewer.token, "workspaces")).rows.length,
    1,
  );
  process.env.BACKSTAGE_ENV = "production";
  assert.equal((await planFor(db, ws)).advanced_reports, false);
  await assert.rejects(
    db.transaction((tx) =>
      checkout(tx, creator.id, ws, "Studio", randomUUID(), false),
    ),
  );
  const [ticket] = await db.rows<{ id: string }>(
    "INSERT INTO support_ticket(account_id,topic,body) VALUES($1,'support','mine') RETURNING id",
    [viewer.id],
  );
  await db.rows(
    "INSERT INTO support_reply(ticket_id,body,internal) VALUES($1::uuid,'public reply',false),($1::uuid,'private note',true)",
    [ticket.id],
  );
  const exported = JSON.stringify(await exportAccount(db, viewer.id));
  for (const hidden of [
    "private note",
    "fixture-secret",
    "creator@example.test",
    "password",
    "ciphertext",
  ])
    assert(!exported.includes(hidden));
  assert(exported.includes("public reply"));
  await mutate(
    "deleteAccount",
    { password: "a-long-test-password" },
    viewer.token,
  );
  assert.equal((await db.rows("SELECT 1 FROM referral_signup")).length, 0);
  assert.equal((await db.rows("SELECT 1 FROM support_reply")).length, 0);
});
