import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { database } from "../lib/server/database";
import { mutate, readState, settleDue } from "../lib/server/service";
import { assessRecentEntries } from "../lib/server/trust";

test("entry-frequency/v1 separates recorded activity from a review hypothesis", () => {
  assert.equal(assessRecentEntries(undefined).status, "insufficient_data");
  assert.equal(assessRecentEntries(2).status, "no_flag");
  const result = assessRecentEntries(3);
  assert.equal(result.status, "review");
  assert.match(result.factors[0].fact, /3.*60/);
});

test("two-account giveaway, tenant boundaries, retries, privacy and inventory retention", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(path.join(tmpdir(), "backstage-rewards-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const password = "a-test-passphrase";
  const register = async (name: string) => {
    const { token } = await mutate("register", {
      name,
      email: name + "@example.test",
      password,
    });
    assert.ok(token);
    return token;
  };
  const owner = await register("Owner");
  const viewer = await register("PrivateViewer");
  const stranger = await register("OtherOwner");
  const { id: workspace } = await mutate(
    "createWorkspace",
    { name: "First Space", slug: "first" },
    owner,
  );
  await mutate(
    "createWorkspace",
    { name: "Other Space", slug: "other" },
    stranger,
  );
  await mutate(
    "profile",
    { name: "PrivateViewer", privateProfile: true },
    viewer,
  );
  const secret = "BACKSTAGE-TEST-UNIQUE";
  const input = {
    title: "Weekend keys",
    kind: "Game key",
    winners: 1,
    starts: new Date(Date.now() - 3_600_000).toISOString(),
    ends: new Date(Date.now() + 3_600_000).toISOString(),
    followRequired: true,
    codes: secret,
  };
  const { id } = await mutate("createReward", input, owner);
  const db = await database();
  const draft = await readState(stranger);
  assert.ok(!draft.rewards.some((reward) => reward.id === id));
  await assert.rejects(mutate("publish", { id }, stranger));
  await assert.rejects(mutate("publish", { id }, viewer));
  await mutate("publish", { id }, owner);
  const community = await readState(undefined, "first");
  assert.equal(community.publicSpace?.id, workspace);
  assert.ok(community.rewards.some((reward) => reward.id === id));
  assert.ok(!JSON.stringify(community).includes(secret));
  await assert.rejects(mutate("join", { id }, viewer));
  await mutate("follow", { id: workspace, following: true }, viewer);
  await mutate("follow", { id: workspace, following: true }, viewer);
  await Promise.all([
    mutate("join", { id }, viewer),
    mutate("join", { id }, viewer),
  ]);
  await assert.rejects(mutate("join", { id }, owner));
  const state = await readState(owner);
  assert.equal(state.entrants.length, 1);
  assert.notEqual(state.entrants[0].name, "PrivateViewer");
  assert.notEqual(state.audience[0].name, "PrivateViewer");
  assert.ok(!state.events.some((event) => event.user === "PrivateViewer"));
  await db.rows(
    "UPDATE reward SET ends=now()-interval '1 second' WHERE id=$1",
    [id],
  );
  await Promise.all([settleDue(), settleDue()]);
  const result = await readState(owner);
  assert.equal(result.rewards.find((reward) => reward.id === id)?.awarded, 1);
  assert.equal(result.entrants[0].won, true);
  const { inventory } = await readState(viewer);
  assert.equal(inventory.length, 1);
  assert.equal(inventory[0].claimed, false);
  const award = { id: inventory[0].id };
  await assert.rejects(mutate("reveal", award, owner));
  await assert.rejects(mutate("reveal", award, stranger));
  await assert.rejects(mutate("reveal", award));
  assert.equal((await mutate("reveal", award, viewer)).code, secret);
  assert.equal((await mutate("reveal", award, viewer)).code, secret);
  assert.equal(
    (await readState(owner)).rewards.find((reward) => reward.id === id)
      ?.claimed,
    1,
  );
  await mutate("archive", { id }, owner);
  await mutate("deleteAccount", { password }, owner);
  assert.equal((await readState(owner)).user, null);
  assert.equal((await readState(viewer)).inventory.length, 1);
  assert.equal((await mutate("reveal", award, viewer)).code, secret);
});
