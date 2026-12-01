import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { activityAction, advanceActivities } from "../lib/activities/engine";
import { database } from "../lib/server/database";
import { mutate } from "../lib/server/service";
import { identity } from "../lib/server/model";

test("activity transactions preserve poll and queue decisions, eligibility, scope and deadlines", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(path.join(tmpdir(), "backstage-activity-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = await database();
  const account = async (name: string) => {
    const { token } = await mutate("register", {
      name,
      email: name + "@example.invalid",
      password: "qa-local-password",
    });
    assert(token);
    const user = await identity(db, token);
    assert(user);
    return { token, user };
  };
  const host = await account("Host"),
    other = await account("Other"),
    fan = await account("Fan"),
    second = await account("Second");
  const studio = await mutate(
    "createWorkspace",
    { name: "Студия", slug: "studio-qa" },
    host.token,
  );
  await mutate(
    "createWorkspace",
    { name: "Другая студия", slug: "studio-qa-other" },
    other.token,
  );
  for (const [id, person] of [
    ["301", fan],
    ["302", second],
  ] as const) {
    await db.rows(
      "INSERT INTO twitch_identity VALUES($1,$2,$3,now()-interval '10 years')",
      [person.user.id, id, person.user.name],
    );
  }
  const action = (
    operation: string,
    payload: Record<string, unknown>,
    token = host.token,
  ) =>
    activityAction(operation, { requestId: randomUUID(), ...payload }, token);
  const one = async <T>(sql: string, args: unknown[]) => {
    const [r] = await db.rows<T>(sql, args);
    assert(r);
    return r;
  };
  const getEntry = (id: string, person = fan) =>
    one<{ id: string; status: string; rank: number; choices: number[] }>(
      "SELECT id,status,rank::int,choices FROM activity_entry WHERE session_id=$1 AND account_id=$2",
      [id, person.user.id],
    );
  const status = async (id: string) =>
    (
      await one<{ status: string }>(
        "SELECT status FROM activity_session WHERE id=$1",
        [id],
      )
    ).status;
  await t.test(
    "publication, time windows, corrected vote and unique commands",
    async () => {
      const draft = await action("create", {
        kind: "poll",
        title: "Вопрос",
        draft: true,
        config: {
          options: ["Раз", "Два", "Три"],
          maxChoices: 2,
          changeVote: true,
        },
      });
      await assert.rejects(
        action("vote", { id: draft.id, choices: [1] }, fan.token),
      );
      await action("open", { id: draft.id });
      const same = { id: draft.id, choices: [0, 1], requestId: randomUUID() };
      await Promise.all([
        action("vote", same, fan.token),
        action("vote", same, fan.token),
      ]);
      assert.deepEqual((await getEntry(draft.id)).choices, [0, 1]);
      await assert.rejects(
        action("vote", { id: draft.id, choices: [2, 2] }, fan.token),
      );
      await action("vote", { id: draft.id, choices: [2] }, fan.token);
      assert.deepEqual((await getEntry(draft.id)).choices, [2]);
      assert.equal(
        (
          await one<{ n: number }>(
            "SELECT count(*)::int AS n FROM activity_event WHERE activity_id=$1 AND type='poll.vote_submitted'",
            [draft.id],
          )
        ).n,
        2,
      );
      await assert.rejects(action("pause", { id: draft.id }, other.token));
      await action("close", { id: draft.id });
      await assert.rejects(
        action("vote", { id: draft.id, choices: [1] }, second.token),
      );
      const repeated = await action("repeat", { id: draft.id });
      assert.notEqual(draft.id, repeated.id);
      assert.equal(
        (
          await db.rows("SELECT id FROM activity_entry WHERE session_id=$1", [
            repeated.id,
          ])
        ).length,
        0,
      );
      const scheduled = await action("create", {
        kind: "poll",
        title: "Расписание",
        config: { options: ["Да", "Нет"], duration: 60 },
        starts: new Date(Date.now() + 60_000).toISOString(),
        presetName: "Ежедневный эфир",
      });
      assert.equal(await status(scheduled.id), "scheduled");
      await db.rows(
        "UPDATE activity_session SET starts=now()-interval '1 second',ends=now()+interval '1 minute' WHERE id=$1",
        [scheduled.id],
      );
      await advanceActivities();
      assert.equal(await status(scheduled.id), "open");
      await db.rows(
        "UPDATE activity_session SET ends=now()-interval '1 second' WHERE id=$1",
        [scheduled.id],
      );
      await advanceActivities();
      assert.equal(await status(scheduled.id), "completed");
      assert.equal(
        (
          await db.rows(
            "SELECT id FROM activity_preset WHERE workspace_id=$1 AND name=$2",
            [studio.id, "Ежедневный эфир"],
          )
        ).length,
        1,
      );
    },
  );
  await t.test(
    "private application fields, manual order changes, ready deadlines and capacity",
    async () => {
      const { id } = await action("create", {
        kind: "queue",
        title: "Разбор работ",
        config: {
          capacity: 2,
          batch: 1,
          readySeconds: 30,
          fields: ["Работа"],
          protect: false,
        },
      });
      const submit = (person: typeof fan) =>
        action(
          "join",
          { id, fields: { Работа: "private-portfolio" } },
          person.token,
        );
      await submit(fan);
      await submit(second);
      const first = await getEntry(id),
        next = await getEntry(id, second);
      await action("up", { id, entryId: next.id });
      assert((await getEntry(id, second)).rank < (await getEntry(id)).rank);
      await action("call", { id });
      assert.equal((await getEntry(id, second)).status, "called");
      await assert.rejects(action("call", { id }));
      await assert.rejects(
        action("ready", { id, entryId: next.id }, fan.token),
      );
      await action("ready", { id }, second.token);
      await action("finish", { id, entryId: next.id });
      await action("call", { id });
      await db.rows(
        "UPDATE activity_entry SET deadline=now()-interval '1 second' WHERE id=$1",
        [first.id],
      );
      await advanceActivities();
      assert.equal((await getEntry(id)).status, "skipped");
      await action("restore", { id, entryId: first.id });
      assert.equal((await getEntry(id)).status, "waiting");
      await action("remove", { id, entryId: first.id });
      assert.equal((await getEntry(id)).status, "removed");
      const events = await db.rows<{
        type: string;
        payload: Record<string, unknown>;
      }>("SELECT type,payload FROM activity_event WHERE activity_id=$1", [id]);
      assert(events.some((e) => e.type === "queue.up"));
      assert(events.some((e) => e.type === "queue.ready_expired"));
      assert(!JSON.stringify(events).includes("private-portfolio"));
      const limited = await action("create", {
        kind: "queue",
        title: "Один слот",
        config: { capacity: 1 },
      });
      const competing = await Promise.allSettled(
        [fan, second].map((person) =>
          action("join", { id: limited.id, fields: {} }, person.token),
        ),
      );
      assert.equal(competing.filter((v) => v.status === "fulfilled").length, 1);
    },
  );
  await t.test(
    "verified age, shared restrictions and reversible review",
    async () => {
      const unverified = await account("New");
      const createPoll = () =>
        action("create", {
          kind: "poll",
          title: "Допуск",
          config: { options: ["Да", "Нет"], protect: true },
        });
      const { id } = await createPoll();
      await assert.rejects(
        action("vote", { id, choices: [0] }, unverified.token),
      );
      await db.rows(
        "UPDATE twitch_identity SET created_at=now() WHERE account_id=$1",
        [fan.user.id],
      );
      const aged = await action("create", {
        kind: "poll",
        title: "Возраст",
        config: { options: ["Да", "Нет"], minAge: 7 },
      });
      await assert.rejects(
        action("vote", { id: aged.id, choices: [0] }, fan.token),
      );
      await db.rows(
        "UPDATE twitch_identity SET created_at=now()-interval '10 years' WHERE account_id=$1",
        [fan.user.id],
      );
      for (let i = 0; i < 4; i++) {
        const extra = await createPoll();
        await action("vote", { id: extra.id, choices: [1] }, fan.token);
      }
      await action("vote", { id, choices: [0] }, fan.token);
      const entry = await getEntry(id);
      assert.equal(entry.status, "review");
      await action("reject", { id, entryId: entry.id });
      assert.equal((await getEntry(id)).status, "removed");
      await action("approve", { id, entryId: entry.id });
      assert.equal((await getEntry(id)).status, "voted");
      assert.equal(
        (
          await db.rows("SELECT 1 FROM following WHERE account_id=$1", [
            fan.user.id,
          ])
        ).length,
        0,
      );
    },
  );
});
