import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { tmpdir } from "node:os";
import path from "node:path";
import { mutate, readState } from "../lib/server/service";
import { database } from "../lib/server/database";
import { liveAction, liveState } from "../lib/live/engine";
import { assignWinner, createPool, listPools } from "../lib/live/stock";

test("post-draw assignment, private claims and reusable stock", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(path.join(tmpdir(), "live-stock-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = await database(),
    password = "studio-account-test";
  const register = async (name: string) =>
    (
      await mutate("register", {
        name,
        email: name + "@example.invalid",
        password,
      })
    ).token!;
  const owner = await register("Host"),
    other = await register("OtherHost"),
    fan = await register("Listener");
  const ws = (
    await mutate(
      "createWorkspace",
      { name: "First studio", slug: "first-studio" },
      owner,
    )
  ).id!;
  await mutate(
    "createWorkspace",
    { name: "Another studio", slug: "other-studio" },
    other,
  );
  const person = (await readState(fan)).user!;
  await db.rows(
    "INSERT INTO twitch_identity VALUES($1,'777','Listener',now()-interval '2 years')",
    [person.id],
  );
  const codes = ["test-alpha-198", "test-bravo-522"];
  const pool = (
    await createPool(owner, {
      name: "Game night",
      kind: "Игровой ключ",
      codes: codes.join("\n"),
    })
  ).id;
  await assert.rejects(
    createPool(owner, {
      name: "duplicate",
      kind: "Игровой ключ",
      codes: codes[0],
    }),
  );
  const run = async (poolId = "") => {
    const { id } = await liveAction(
      "create",
      {
        requestId: randomUUID(),
        settings: { source: "public", method: "instant", duration: 0, poolId },
      },
      owner,
    );
    await liveAction("join", { id }, fan);
    await liveAction("draw", { id, requestId: randomUUID() }, owner);
    const state = await liveState(id, undefined, "overlay");
    assert.ok(!codes.some((c) => JSON.stringify(state).includes(c)));
    return { id, resultId: state.results[0].id };
  };
  const first = await run(pool);
  await assert.rejects(liveAction("confirm", first, other));
  await Promise.all([
    liveAction("confirm", first, fan),
    liveAction("confirm", first, fan),
  ]);
  const stored = (await readState(fan)).inventory;
  assert.equal(stored.length, 1);
  assert.equal(stored[0].community, "First studio");
  assert.ok(!JSON.stringify(stored).includes(codes[0]));
  await assert.rejects(mutate("reveal", { id: stored[0].id }, owner));
  assert.ok(
    codes.includes((await mutate("reveal", { id: stored[0].id }, fan)).code!),
  );
  const second = await run();
  await liveAction("confirm", second, fan);
  await assert.rejects(assignWinner(other, { ...second, poolId: pool }));
  await Promise.all([
    assignWinner(owner, { ...second, poolId: pool }),
    assignWinner(owner, { ...second, poolId: pool }),
  ]);
  assert.equal((await listPools(db, ws))[0].available, 0);
  const third = await run();
  await assignWinner(owner, { ...third, manual: true });
  const state = await readState(fan);
  assert.equal(state.inventory.length, 3);
  assert.equal(state.inventory.filter((i) => i.manual).length, 1);
  assert.equal(state.liveHistory?.length, 3);
  assert.equal(state.communities.filter((c) => c.following).length, 0);
  await mutate("deleteAccount", { password }, owner);
  assert.equal((await readState(fan)).inventory.length, 3);
});
