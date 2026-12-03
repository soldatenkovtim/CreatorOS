import { formatExperiment } from "../lib/intelligence/assistant";
import test from "node:test";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdtemp, rm } from "node:fs/promises";
import { database } from "../lib/server/database";
import { hash } from "../lib/server/security";
import { audienceOverview, audienceWindow } from "../lib/intelligence/audience";

test("UTC range includes the final date, rejects overflow and clips today", () => {
  const now = new Date("2026-03-04T12:00Z");
  assert.equal(
    +audienceWindow({ from: "2026-03-01", to: "2026-03-01" }, now).end,
    Date.UTC(2026, 2, 2),
  );
  assert.equal(
    +audienceWindow({ from: "2026-03-01", to: "2026-03-04" }, now).end,
    +now,
  );
  for (const q of [
    { days: "0" },
    { from: "2026-02-31", to: "2026-03-01" },
    { to: "2026-10-10" },
  ])
    assert.throws(() => audienceWindow(q, now));
});

test("workspace aggregates respect confirmation time, membership, moderation, entitlements and rollout", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(join(tmpdir(), "bs-audience-"));
  t.after(() => rm(dir, { recursive: true, force: true }));
  Object.assign(process.env, {
    BACKSTAGE_DATA_DIR: dir,
    BACKSTAGE_ENV: "test",
    BACKSTAGE_BILLING_MODE: "sandbox",
    BACKSTAGE_SANDBOX_WEBHOOK_SECRET: "x".repeat(32),
  });
  const db = await database();
  for (const id of ["alpha", "beta", "alice", "bob"]) {
    await db.rows(
      "INSERT INTO account(id,name,email,password) VALUES($1,$1,$1,'test')",
      [id],
    );
    await db.rows(
      "INSERT INTO session_record VALUES($1,$2,now()+interval '1 day')",
      [hash(id), id],
    );
  }
  for (const id of ["alpha", "beta"]) {
    await db.rows(
      "INSERT INTO workspace(id,owner_id,slug,name) VALUES($1,$1,$1,$1)",
      [id],
    );
    await db.rows("INSERT INTO membership VALUES($1,$1,'creator')", [id]);
  }
  const now = new Date("2026-03-15T00:00Z");
  const read = (token?: string) =>
    audienceOverview(db, token, { days: "7" }, now);
  await assert.rejects(read());
  await assert.rejects(read("alice"));
  await assert.rejects(read("alpha"), /платных/);
  for (const ws of ["alpha", "beta"]) {
    await db.rows(
      "INSERT INTO sandbox_subscription(workspace_id,plan,expires,monthly_cents,currency,plan_version) VALUES($1,'Pro',now()+interval '1 day',1500,'USD',1)",
      [ws],
    );
  }
  for (const [id, ws] of [
    ["p", "alpha"],
    ["q", "alpha"],
    ["r", "alpha"],
    ["s", "alpha"],
    ["other", "beta"],
  ]) {
    await db.rows(
      "INSERT INTO reward(id,workspace_id,title,description,kind,winners,starts,ends,follow_required,min_age,status) VALUES($1,$2,$1,'','Key',1,now(),now()+interval '1 day',false,0,'published')",
      [id, ws],
    );
  }
  for (const [act, person, date] of [
    ["p", "alice", "03-01"],
    ["q", "alice", "03-08"],
    ["r", "alice", "03-09"],
    ["s", "alice", "03-10"],
    ["q", "bob", "03-14"],
    ["other", "bob", "03-15"],
  ]) {
    await db.rows("INSERT INTO entry(reward_id,account_id) VALUES($1,$2)", [
      act,
      person,
    ]);
    await db.rows(
      "UPDATE product_event SET created=$1 WHERE name='participation.confirmed' AND source_id=$2",
      ["2026-" + date + "T00:00Z", act + ":" + person],
    );
  }
  const report = await read("alpha");
  assert.deepEqual(
    [
      report.participants,
      report.returning,
      report.newcomers,
      report.engaged,
      report.occasional,
    ],
    [2, 1, 1, 1, 1],
  );
  assert.deepEqual(
    [
      report.observations,
      report.activities,
      report.frequency,
      report.retention,
      report.growth,
    ],
    [4, 3, 2, 1, 1],
  );
  assert.deepEqual(report.formats, { campaign: 4 });
  assert.equal(formatExperiment(report), null);
  const larger = {
    ...report,
    participants: 12,
    observations: 15,
    formats: { campaign: 15 },
  };
  assert.equal(formatExperiment(larger)?.observedFormat, "campaign");
  assert.equal(formatExperiment(larger)?.action, "/creator/live");
  assert.equal(
    formatExperiment({ ...larger, formats: { poll: 8, campaign: 7 } }),
    null,
  );
  const empty = await read("beta");
  assert.equal(empty.availability, "insufficient_data");
  assert.equal(empty.frequency, null);
  assert.equal(empty.retention, null);
  await db.rows("INSERT INTO review_case VALUES('alpha','alice',true)");
  assert.equal((await read("alpha")).observations, 1);
  await db.rows(
    "UPDATE business_flag SET enabled=false WHERE key='advanced_reports'",
  );
  await assert.rejects(read("alpha"), /недоступна/);
});

test("daily influx requires local history and treats elevated activity as a signal", async () => {
  const { dailyInflux } = await import("../lib/intelligence/anomaly");
  assert.equal(dailyInflux(40, [1, 2]).status, "insufficient_data");
  assert.equal(
    dailyInflux(0, [5, 6, 7, 8, 9, 10, 11]).status,
    "insufficient_data",
  );
  assert.equal(dailyInflux(40, [5, 6, 7, 8, 9, 10, 11]).status, "elevated");
  assert.equal(dailyInflux(40, [35, 36, 37, 38, 39, 40, 41]).status, "typical");
});
