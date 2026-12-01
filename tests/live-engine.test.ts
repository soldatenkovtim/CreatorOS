import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { database } from "../lib/server/database";
import { mutate } from "../lib/server/service";
import {
  liveAction,
  liveState,
  liveWorkspace,
  advanceLiveSessions,
  ingestChatMessage,
  liveEntryPage,
} from "../lib/live/engine";
import { liveDefaults } from "../lib/live/types";

test("live sessions share persisted results while participant identity, review and control remain isolated", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(path.join(tmpdir(), "backstage-live-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = await database();
  async function account(name: string, twitch = false) {
    const res = await mutate("register", {
      name,
      email: name + "@example.invalid",
      password: "isolated-test-account",
    });
    assert.ok(res.token);
    const [a] = await db.rows<{ id: string }>(
      "SELECT id FROM account WHERE email=$1",
      [name.toLowerCase() + "@example.invalid"],
    );
    if (twitch)
      await db.rows(
        "INSERT INTO twitch_identity VALUES($1,$2,$3,now()-interval '2 years')",
        [a.id, "test-" + name, name],
      );
    return { token: res.token, id: a.id };
  }
  const owner = await account("Host"),
    other = await account("Other"),
    mod = await account("Moderator"),
    alice = await account("Alice", true),
    bob = await account("Bob", true);
  const { id: space } = await mutate(
    "createWorkspace",
    { name: "Host", slug: "host" },
    owner.token,
  );
  await mutate(
    "createWorkspace",
    { name: "Other", slug: "other" },
    other.token,
  );
  await db.rows("INSERT INTO membership VALUES($1,$2,'moderator')", [
    space,
    mod.id,
  ]);
  const form = {
    settings: {
      source: "public",
      method: "roulette",
      duration: 30,
      winners: 2,
      protect: "strict",
      confirmSeconds: 30,
    },
    requestId: randomUUID(),
  };
  const [{ id }, replay] = await Promise.all([
    liveAction("create", form, owner.token),
    liveAction("create", form, owner.token),
  ]);
  assert.equal(replay.id, id);
  assert.equal((await liveWorkspace(owner.token)).sessions.length, 1);
  await assert.rejects(liveAction("join", { id }, other.token), /Twitch/);
  await assert.rejects(liveAction("close", { id }, other.token), /найден/);
  await assert.rejects(liveState(id, other.token, "control"), /доступ/i);
  await Promise.all([
    liveAction("join", { id }, alice.token),
    liveAction("join", { id }, alice.token),
  ]);
  await liveAction("join", { id }, bob.token);
  const viewer = await liveState(id, alice.token);
  assert.equal(viewer.counts.total, 2);
  assert.equal(viewer.me.status, "admitted");
  assert.equal(viewer.canManage, false);
  assert.equal(
    (await liveEntryPage(id, mod.token, { status: "admitted", q: "Ali" }))
      .total,
    1,
  );
  await assert.rejects(liveEntryPage(id, other.token, { q: "Alice" }));
  assert.equal((await db.rows("SELECT workspace_id FROM following")).length, 0);
  const b = (await liveState(id, bob.token)).me.entryId!;
  await liveAction("review", { id, entryId: b, status: "rejected" }, mod.token);
  assert.equal((await liveState(id, undefined, "overlay")).entries.length, 1);
  await liveAction("review", { id, entryId: b, status: "admitted" }, mod.token);
  await assert.rejects(
    liveAction("draw", { id, requestId: randomUUID() }, mod.token),
    /прав/,
  );
  const draw = { id, requestId: randomUUID() };
  await Promise.all([
    liveAction("draw", draw, owner.token),
    liveAction("draw", draw, owner.token),
  ]);
  const spin = await liveState(id, owner.token, "control");
  assert.equal(spin.results.length, 1);
  assert.equal(spin.status, "drawing");
  const overlay = await liveState(id, undefined, "overlay");
  assert.deepEqual(spin.results, overlay.results);
  assert.deepEqual(spin.wheelEntries, overlay.wheelEntries);
  assert.equal(overlay.me.authenticated, false);
  assert.ok(!JSON.stringify(overlay).includes("test-Alice"));
  await assert.rejects(
    liveAction("draw", { id, requestId: randomUUID() }, owner.token),
    /недоступен/,
  );
  await db.rows(
    "UPDATE live_result SET reveal_at=now()-interval '1 second' WHERE session_id=$1",
    [id],
  );
  const winner = spin.results[0].name === "Alice" ? alice : bob,
    loser = winner === alice ? bob : alice;
  await assert.rejects(
    liveAction("confirm", { id, resultId: spin.results[0].id }, loser.token),
    /недоступно/,
  );
  await liveAction(
    "confirm",
    { id, resultId: spin.results[0].id },
    winner.token,
  );
  await assert.rejects(
    liveAction(
      "reroll",
      { id, resultId: spin.results[0].id, requestId: randomUUID() },
      owner.token,
    ),
    /заменить/,
  );
  await liveAction("draw", { id, requestId: randomUUID() }, owner.token);
  await db.rows(
    "UPDATE live_result SET reveal_at=now()-interval '1 second' WHERE session_id=$1",
    [id],
  );
  const ended = await liveState(id, winner.token);
  assert.equal(ended.status, "ended");
  assert.equal(new Set(ended.results.map((r) => r.entryId)).size, 2);
  const again = await liveAction(
    "repeat",
    { id, requestId: randomUUID() },
    owner.token,
  );
  assert.notEqual(again.id, id);
  assert.equal((await liveState(again.id)).counts.total, 0);
  await db.rows(
    "UPDATE live_session SET ends=now()-interval '1 second' WHERE id=$1",
    [again.id],
  );
  await advanceLiveSessions();
  assert.equal((await liveState(again.id)).status, "closed");
  await liveAction(
    "extend",
    { id: again.id, seconds: 60, requestId: randomUUID() },
    owner.token,
  );
  assert.equal((await liveState(again.id)).status, "open");
  await liveAction("cancel", { id: again.id }, owner.token);
  await assert.rejects(liveAction("join", { id: again.id }, alice.token));
  await liveAction(
    "preset",
    { name: "Стрим", settings: form.settings, requestId: randomUUID() },
    owner.token,
  );
  assert.equal((await liveWorkspace(owner.token)).presets[0].name, "Стрим");
  await assert.rejects(
    liveAction(
      "create",
      { settings: { source: "chat" }, requestId: randomUUID() },
      owner.token,
    ),
    /Twitch/,
  );

  const next = await liveAction(
    "create",
    {
      settings: {
        source: "manual",
        method: "instant",
        duration: 0,
        confirmSeconds: 10,
        autoReroll: true,
      },
      requestId: randomUUID(),
    },
    owner.token,
  );
  for (const name of ["один", "ОДИН", "два"])
    await liveAction("manual", { id: next.id, name }, owner.token);
  assert.equal((await liveState(next.id)).counts.total, 2);
  await liveAction(
    "draw",
    { id: next.id, requestId: randomUUID() },
    owner.token,
  );
  await db.rows(
    "UPDATE live_result SET expires=now()-interval '1 second' WHERE session_id=$1",
    [next.id],
  );
  const replaced = await liveState(next.id);
  assert.equal(replaced.results.length, 2);
  assert.equal(
    replaced.results.filter((r) => r.status === "replaced").length,
    1,
  );
  assert.equal(replaced.results[0].slot, replaced.results[1].slot);
  const chat = randomUUID();
  await db.rows(
    "INSERT INTO live_session(id,workspace_id,title,status,settings) VALUES($1,$2,'Chat','open',$3::jsonb)",
    [
      chat,
      space,
      JSON.stringify({ ...liveDefaults, source: "chat", method: "instant" }),
    ],
  );
  const msg = {
    id: "message-1",
    twitchId: "888",
    name: "ChatGuest",
    text: "!УЧАСТВУЮ",
  };
  await ingestChatMessage(space!, { ...msg, id: "ordinary", text: "hi" });
  await Promise.all([
    ingestChatMessage(space!, msg),
    ingestChatMessage(space!, msg),
    ingestChatMessage(space!, { ...msg, id: "again" }),
  ]);
  assert.equal((await liveState(chat)).counts.total, 1);
  const [entry] = await db.rows<{ account_id: string | null }>(
    "SELECT account_id FROM live_entry WHERE session_id=$1",
    [chat],
  );
  assert.equal(entry.account_id, null);
  await liveAction("close", { id: chat }, owner.token);
  await ingestChatMessage(space!, { ...msg, id: "late", twitchId: "999" });
  assert.equal((await liveState(chat)).counts.total, 1);
  for (const method of ["roulette", "instant"]) {
    const short = await liveAction(
      "create",
      {
        requestId: randomUUID(),
        settings: { source: "manual", method, winners: 3 },
      },
      owner.token,
    );
    await liveAction(
      "manual",
      { id: short.id, name: "Only participant" },
      owner.token,
    );
    await liveAction(
      "draw",
      { id: short.id, requestId: randomUUID() },
      owner.token,
    );
    if (method === "roulette")
      await db.rows(
        "UPDATE live_result SET reveal_at=now()-interval '1 second' WHERE session_id=$1",
        [short.id],
      );
    assert.equal((await liveState(short.id)).status, "ended");
  }
  const strict = {
    ...liveDefaults,
    source: "public",
    method: "instant",
    duration: 0,
    protect: "strict",
  };
  const one = await liveAction(
    "create",
    { settings: strict, requestId: randomUUID() },
    owner.token,
  );
  await liveAction("join", { id: one.id }, alice.token);
  const two = await liveAction(
    "create",
    { settings: strict, requestId: randomUUID() },
    owner.token,
  );
  await liveAction("join", { id: two.id }, alice.token);
  const risk = await liveState(two.id, alice.token);
  assert.equal(risk.me.status, "review");
  assert.equal(risk.entries.length, 0);
  const review = (await liveEntryPage(two.id, mod.token, { status: "review" }))
    .entries[0];
  assert.match(review.reason, /live-frequency/);
  await liveAction(
    "review",
    { id: two.id, entryId: review.id, status: "admitted" },
    mod.token,
  );
  assert.equal((await liveState(two.id, alice.token)).me.status, "admitted");
  await db.rows("DELETE FROM twitch_identity WHERE account_id=$1", [alice.id]);
  const anonymous = await liveState(two.id, owner.token, "control");
  assert.equal(anonymous.entries[0].name, "Удалённый участник");
  assert.equal(anonymous.entries[0].status, "rejected");
});
