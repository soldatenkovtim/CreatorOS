import { z } from "zod";
import type { Connection } from "../server/database";
import { check } from "../server/model";
import { fieldValues, insertEntry, event, type Row } from "./core";
import { eligibility } from "./protect";
import type { EntryStatus } from "./types";
interface Stored {
  id: string;
  account_id: string;
  status: EntryStatus;
  rank: string;
}
type Input = Record<string, unknown>;
export async function modEntry(tx: Connection, s: Row, input: Input) {
  const [entry] = await tx.rows<Stored>(
    "SELECT id,account_id,status,rank::text FROM activity_entry WHERE session_id=$1 AND id=$2",
    [s.id, z.uuid().parse(input.entryId)],
  );
  check(entry, "Заявка не найдена", 404);
  return entry;
}
export async function moderate(
  tx: Connection,
  s: Row,
  actor: string,
  action: string,
  input: Input,
) {
  const entry = await modEntry(tx, s, input);
  check(
    ["open", "paused", "closed"].includes(s.status),
    "Активность завершена",
    409,
  );
  check(
    action === "approve"
      ? ["review", "removed"].includes(entry.status)
      : ["review", "voted", "waiting"].includes(entry.status),
    "Решение недоступно",
    409,
  );
  if (action === "approve") {
    await eligibility(tx, s, entry.account_id, false);
    if (s.kind === "queue") await capacity(tx, s, entry.id);
  }
  const status =
    action === "approve"
      ? s.kind === "poll"
        ? "voted"
        : "waiting"
      : "removed";
  await tx.rows("UPDATE activity_entry SET status=$2 WHERE id=$1", [
    entry.id,
    status,
  ]);
  await event(tx, s, "risk." + action, actor, "moderation", {
    entryId: entry.id,
  });
}
async function poll(
  tx: Connection,
  s: Row,
  actor: string,
  action: string,
  input: Input,
) {
  check(action === "vote", "Команда недоступна для голосования");
  check(s.status === "open", "Приём голосов закрыт", 409);
  const choices = z
    .array(
      z
        .number()
        .int()
        .min(0)
        .max(s.config.options.length - 1),
    )
    .min(1)
    .max(s.config.maxChoices)
    .parse(input.choices);
  check(new Set(choices).size === choices.length, "Повтор варианта");
  choices.sort((a, b) => a - b);
  const [prev] = await tx.rows<{
    id: string;
    status: string;
    choices: number[];
  }>(
    "SELECT id,status,choices FROM activity_entry WHERE session_id=$1 AND account_id=$2",
    [s.id, actor],
  );
  const review = await eligibility(tx, s, actor, !prev);
  if (prev) {
    check(["voted", "review"].includes(prev.status), "Заявка отклонена", 403);
    if (JSON.stringify(choices) === JSON.stringify(prev.choices)) return;
    check(s.config.changeVote, "Изменение голоса отключено", 409);
    await tx.rows("UPDATE activity_entry SET choices=$2::jsonb WHERE id=$1", [
      prev.id,
      JSON.stringify(choices),
    ]);
  } else {
    const entryId = await insertEntry(
      tx,
      s,
      actor,
      review ? "review" : "voted",
      choices,
      {},
    );
    if (review)
      await event(tx, s, "risk.assessment_created", null, "protect", {
        entryId,
        rule: "live-frequency/v1",
      });
  }
  await event(tx, s, "poll.vote_submitted", actor);
}
const liveQueue = "('waiting','review','called','confirmed','in_progress')";
async function capacity(tx: Connection, s: Row, except = "") {
  const [row] = await tx.rows<{ n: number }>(
    "SELECT count(*)::int AS n FROM activity_entry WHERE session_id=$1 AND id<>$2 AND status IN " +
      liveQueue,
    [s.id, except],
  );
  check(row.n < s.config.capacity, "Очередь заполнена", 409);
}
async function join(tx: Connection, s: Row, actor: string, input: Input) {
  check(s.status === "open", "Приём заявок закрыт", 409);
  const [old] = await tx.rows<Stored>(
    "SELECT id,status FROM activity_entry WHERE session_id=$1 AND account_id=$2",
    [s.id, actor],
  );
  const review = await eligibility(tx, s, actor, !old);
  if (
    old &&
    ["waiting", "review", "called", "confirmed", "in_progress"].includes(
      old.status,
    )
  )
    return;
  check(
    !old || old.status === "withdrawn",
    "Вернуть участника может модератор",
    409,
  );
  await capacity(tx, s);
  const fields = fieldValues.parse(input.fields || {});
  check(
    s.config.fields.every((k) => Object.hasOwn(fields, k)) &&
      Object.keys(fields).every((k) => s.config.fields.includes(k)),
    "Заполните поля очереди",
  );
  const status = review ? "review" : "waiting";
  const id = old?.id ?? (await insertEntry(tx, s, actor, status, [], fields));
  if (old)
    await tx.rows(
      "UPDATE activity_entry SET status=$2,fields=$3::jsonb,rank=(SELECT coalesce(max(rank),0)+1 FROM activity_entry WHERE session_id=$4) WHERE id=$1",
      [id, status, JSON.stringify(fields), s.id],
    );
  await event(tx, s, "queue.participant_joined", actor);
  if (review)
    await event(tx, s, "risk.assessment_created", null, "protect", {
      entryId: id,
      rule: "live-frequency/v1",
    });
}
async function call(tx: Connection, s: Row, actor: string) {
  const [row] = await tx.rows<{ n: number }>(
    "SELECT count(*)::int AS n FROM activity_entry WHERE session_id=$1 AND status IN ('called','confirmed','in_progress')",
    [s.id],
  );
  const slots = s.config.batch - row.n;
  check(slots > 0, "Все места вызова заняты", 409);
  const entries = await tx.rows<{ id: string }>(
    `UPDATE activity_entry SET status='called',deadline=CASE WHEN $3::int>0 THEN now()+$3::int*interval '1 second' END WHERE id IN (SELECT e.id FROM activity_entry e WHERE session_id=$1 AND status='waiting' AND NOT EXISTS(SELECT 1 FROM review_case rc WHERE rc.workspace_id=$4 AND rc.account_id=e.account_id AND blocked) ORDER BY rank,id LIMIT $2::int) RETURNING id`,
    [s.id, slots, s.config.readySeconds, s.workspace_id],
  );
  check(entries.length, "Нет ожидающих участников", 409);
  for (const e of entries)
    await event(tx, s, "queue.participant_called", actor, "queue", {
      entryId: e.id,
    });
}
const transitions: Record<string, [EntryStatus[], EntryStatus]> = {
  ready: [["called"], "confirmed"],
  leave: [["review", "waiting", "called", "confirmed"], "withdrawn"],
  skip: [["waiting", "called", "confirmed"], "skipped"],
  restore: [["skipped", "removed", "withdrawn"], "waiting"],
  remove: [
    ["review", "waiting", "called", "confirmed", "in_progress"],
    "removed",
  ],
  start: [["confirmed"], "in_progress"],
  finish: [["confirmed", "in_progress"], "completed"],
};
async function queue(
  tx: Connection,
  s: Row,
  actor: string,
  action: string,
  input: Input,
) {
  if (action === "join") return join(tx, s, actor, input);
  check(
    ["open", "paused", "closed"].includes(s.status),
    "Очередь завершена",
    409,
  );
  if (action === "call") return call(tx, s, actor);
  const entry = ["ready", "leave"].includes(action)
    ? (
        await tx.rows<Stored>(
          "SELECT id,status,account_id,rank::text FROM activity_entry WHERE session_id=$1 AND account_id=$2",
          [s.id, actor],
        )
      )[0]
    : await modEntry(tx, s, input);
  check(entry, "Заявка не найдена", 404);
  if (action === "up" || action === "down") {
    check(
      entry.status === "waiting",
      "Изменить можно только порядок ожидания",
      409,
    );
    const upwards = action === "up";
    const [other] = await tx.rows<Stored>(
      "SELECT id,rank::text FROM activity_entry WHERE session_id=$1 AND status='waiting' AND rank " +
        (upwards ? "<" : ">") +
        " $2::bigint ORDER BY activity_entry.rank " +
        (upwards ? "DESC" : "ASC") +
        " LIMIT 1",
      [s.id, entry.rank],
    );
    check(other, "Достигнут край очереди", 409);
    await tx.rows(
      "UPDATE activity_entry SET rank=CASE WHEN id=$1 THEN $3::bigint ELSE $4::bigint END WHERE id IN ($1,$2)",
      [entry.id, other.id, other.rank, entry.rank],
    );
  } else {
    const rule = transitions[action];
    check(rule && rule[0].includes(entry.status), "Переход недоступен", 409);
    if (["restore", "ready", "start"].includes(action))
      await eligibility(tx, s, entry.account_id, false);
    if (action === "restore") await capacity(tx, s, entry.id);
    await tx.rows(
      "UPDATE activity_entry SET status=$2,deadline=NULL,rank=CASE WHEN $2='waiting' THEN (SELECT max(rank)+1 FROM activity_entry WHERE session_id=$3) ELSE rank END WHERE id=$1",
      [entry.id, rule[1], s.id],
    );
  }
  await event(
    tx,
    s,
    action === "ready" ? "queue.participant_confirmed" : "queue." + action,
    actor,
    "queue",
    { entryId: entry.id },
  );
}
export const handlers = { poll, queue };
