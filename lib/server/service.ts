import { authEvent } from "../auth/events";
import {
  attributeSignup,
  attributeCampaign,
  checkCapacity,
} from "../business/core";
import { saveStudio } from "../studio/service";
import { randomUUID, randomBytes, randomInt } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "./database";
import { hash, encryptPassword, matches, seal, unseal } from "./security";
import { check, identity, record, staff, ServiceError } from "./model";
export { ServiceError } from "./model";
export { readState } from "./state";

const name = z.string().trim().min(2).max(80);
const email = z.email().trim().toLowerCase().max(254);
const password = z.string().min(10).max(128);
const bool = z
  .union([z.boolean(), z.enum(["true", "false", "on", "off", "1", "0"])])
  .optional()
  .transform((x) => x === true || x === "on" || x === "true" || x === "1");
const link = z
  .union([z.literal(""), z.url({ protocol: /^https$/ }).max(1600)])
  .optional()
  .default("");
const idInput = z.object({ id: z.uuid() });
const credentials = z.object({ email, password });
const date = z.coerce.date();
type Result = {
  token?: string;
  clearSession?: boolean;
  id?: string;
  code?: string;
};
export async function session(db: Connection, user: string) {
  const blocked = await db.rows(
    "SELECT 1 FROM account_restriction WHERE account_id=$1 AND expires>now()",
    [user],
  );
  check(!blocked.length, "Недостаточно прав", 403);
  const token = randomBytes(32).toString("base64url");
  await db.rows(
    "INSERT INTO session_record(digest,account_id,expires) VALUES($1,$2,now()+interval '30 days')",
    [hash(token), user],
  );
  return { token };
}
async function settle(
  db: Connection,
  id: string,
  workspace: string,
  actor: string,
) {
  const [reward] = await db.rows<{
    status: string;
    winners: number;
    title: string;
    started: boolean;
    follow: boolean;
    age: number;
  }>(
    "SELECT status,winners,title,starts<=now() AS started,follow_required AS follow,min_age AS age FROM reward WHERE id=$1 AND workspace_id=$2 FOR UPDATE",
    [id, workspace],
  );
  check(reward, "Розыгрыш не найден", 404);
  if (reward.status === "ended" || reward.status === "archived") return;
  check(
    reward.status === "published" && reward.started,
    "Розыгрыш ещё не начался",
    409,
  );
  const pool = await db.rows<{ id: string }>(
    `SELECT e.account_id AS id FROM entry e JOIN account a ON a.id=e.account_id WHERE reward_id=$1
    AND NOT EXISTS(SELECT 1 FROM review_case WHERE workspace_id=$2 AND account_id=e.account_id AND blocked)
    AND (NOT $3::boolean OR EXISTS(SELECT 1 FROM following WHERE workspace_id=$2 AND account_id=e.account_id))
    AND a.created <= now() - $4::int * interval '1 day' ORDER BY e.account_id`,
    [id, workspace, reward.follow, reward.age],
  );
  const codes = await db.rows<{ id: string }>(
    "SELECT id FROM prize WHERE reward_id=$1 AND awarded IS NULL ORDER BY id LIMIT $2::int FOR UPDATE",
    [id, reward.winners],
  );
  check(codes.length >= reward.winners, "Недостаточно наград", 409);
  for (const prize of codes) {
    if (!pool.length) break;
    const index = randomInt(pool.length),
      winner = pool[index];
    pool[index] = pool[pool.length - 1];
    pool.pop();
    await db.rows("UPDATE prize SET account_id=$1,awarded=now() WHERE id=$2", [
      winner.id,
      prize.id,
    ]);
    await record(db, workspace, winner.id, "award", reward.title);
  }
  await db.rows("UPDATE reward SET status='ended' WHERE id=$1", [id]);
  await record(db, workspace, actor, "end", reward.title);
}
// Can also be invoked by an external scheduled worker. Row locks serialize competing draws.
export async function settleDue() {
  const db = await database();
  const due = await db.rows<{ id: string; workspace: string; actor: string }>(
    "SELECT r.id,r.workspace_id AS workspace,w.owner_id AS actor FROM reward r JOIN workspace w ON w.id=r.workspace_id WHERE r.status='published' AND r.ends<=now() ORDER BY r.ends LIMIT 32",
  );
  for (const row of due)
    await db.transaction((tx) => settle(tx, row.id, row.workspace, row.actor));
}
export async function mutate(
  action: string,
  payload: unknown,
  token?: string,
  clientKey = "local",
  referral?: string,
  attribution?: string,
): Promise<Result> {
  const db = await database();
  const auth = ["register", "login"].includes(action);
  check(
    [
      "register",
      "login",
      "logout",
      "createWorkspace",
      "profile",
      "deleteAccount",
      "follow",
      "join",
      "reveal",
      "review",
      "community",
      "studioDraft",
      "studioPublish",
      "team",
      "createReward",
      "end",
      "publish",
      "archive",
    ].includes(action),
    "Неизвестная операция",
  );
  const account = auth ? null : await identity(db, token);
  const bucket = hash((account?.id || clientKey) + ":" + action);
  const [usage] = await db.rows<{ count: number }>(
    `INSERT INTO rate_window VALUES($1,1,now()+interval '1 minute') ON CONFLICT(bucket) DO UPDATE SET count=CASE WHEN rate_window.expires<=now() THEN 1 ELSE rate_window.count+1 END, expires=CASE WHEN rate_window.expires<=now() THEN excluded.expires ELSE rate_window.expires END RETURNING count`,
    [bucket],
  );
  check(
    usage.count <= (auth ? 12 : 60),
    "Слишком много запросов. Повторите через минуту.",
    429,
  );
  if (auth) {
    await authEvent(db, "auth.started", "email");
    await authEvent(db, "auth.provider_selected", "email");
  }
  try {
    return await db.transaction(async (tx) => {
      if (action === "register") {
        const input = credentials.extend({ name }).parse(payload),
          id = randomUUID();
        const created = await tx.rows(
          "INSERT INTO account(id,name,email,password) VALUES($1,$2,$3,$4) ON CONFLICT(email) DO NOTHING RETURNING id",
          [id, input.name, input.email, await encryptPassword(input.password)],
        );
        check(
          created.length,
          "Не удалось выполнить действие. Повторите попытку.",
          409,
        );
        await attributeSignup(tx, id, referral);
        await attributeCampaign(tx, id, attribution);
        return session(tx, id);
      }
      if (action === "login") {
        const input = credentials.parse(payload);
        const [user] = await tx.rows<{ id: string; password: string }>(
          "SELECT id,password FROM account WHERE email=$1 FOR UPDATE",
          [input.email],
        );
        check(
          (await matches(
            input.password,
            user?.password ?? "0".repeat(32) + "." + "0".repeat(128),
          )) && user,
          "Неверный адрес или пароль",
          401,
        );
        return session(tx, user.id);
      }
      const user = await identity(tx, token);
      check(user, "Войдите в аккаунт", 401);
      const ws = user.workspaceId;
      if (action === "logout") {
        await tx.rows("DELETE FROM session_record WHERE digest=$1", [
          hash(token!),
        ]);
        return { clearSession: true };
      }
      if (action === "createWorkspace") {
        const input = z
          .object({
            name,
            slug: z
              .union([
                z.literal(""),
                z.string().regex(/^[a-z0-9](?:[a-z0-9-]{0,46}[a-z0-9])?$/),
              ])
              .optional(),
          })
          .parse(payload);
        const id = randomUUID();
        await tx.rows(
          "INSERT INTO workspace(id,owner_id,name,slug) VALUES($1,$2,$3,$4)",
          [
            id,
            user.id,
            input.name,
            input.slug ||
              (input.name
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .slice(0, 30)
                .replace(/^-|-$/g, "") || "club") +
                "-" +
                id.slice(0, 8),
          ],
        );
        await tx.rows("INSERT INTO membership VALUES($1,$2,'creator')", [
          id,
          user.id,
        ]);
        await record(tx, id, user.id, action, input.name);
        return { id };
      }
      if (action === "profile") {
        const input = z
          .object({ name, avatar: link, privateProfile: bool })
          .parse(payload);
        await tx.rows(
          "UPDATE account SET name=$2,avatar=$3,private_profile=$4 WHERE id=$1",
          [user.id, input.name, input.avatar, input.privateProfile],
        );
        return {};
      }
      if (action === "deleteAccount") {
        const input = z.object({ password }).parse(payload);
        const [account] = await tx.rows<{ password: string | null }>(
          "SELECT password FROM account WHERE id=$1",
          [user.id],
        );
        check(
          account.password && (await matches(input.password, account.password)),
          "Неверный пароль",
          403,
        );
        await tx.rows("DELETE FROM account WHERE id=$1", [user.id]);
        return { clearSession: true };
      }
      if (action === "follow") {
        const { id, following } = idInput
          .extend({ following: z.boolean().default(true) })
          .parse(payload);
        const [target] = await tx.rows(
          "SELECT id FROM workspace WHERE id=$1 FOR UPDATE",
          [id],
        );
        check(target, "Сообщество не найдено", 404);
        const changed = following
          ? await tx.rows(
              "INSERT INTO following VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING account_id",
              [id, user.id],
            )
          : await tx.rows(
              "DELETE FROM following WHERE workspace_id=$1 AND account_id=$2 RETURNING account_id",
              [id, user.id],
            );
        if (changed.length)
          await record(
            tx,
            id,
            user.id,
            following ? "follow" : "unfollow",
            "Backstage",
          );
        return {};
      }
      if (action === "join") {
        const { id } = idInput.parse(payload);
        const [r] = await tx.rows<{
          workspace: string;
          title: string;
          eligible: boolean;
          follow: boolean;
          age: number;
        }>(
          `SELECT workspace_id AS workspace,title,status='published' AND starts<=now() AND ends>now() AS eligible,follow_required AS follow,min_age AS age FROM reward WHERE id=$1 FOR UPDATE`,
          [id],
        );
        check(r?.eligible, "Приём заявок закрыт", 409);
        check(
          !(
            await tx.rows(
              "SELECT 1 FROM membership WHERE account_id=$1 AND workspace_id=$2",
              [user.id, r.workspace],
            )
          ).length,
          "Организаторы не могут участвовать",
          403,
        );
        check(
          !(
            await tx.rows(
              "SELECT 1 FROM review_case WHERE account_id=$1 AND workspace_id=$2 AND blocked",
              [user.id, r.workspace],
            )
          ).length,
          "Заявка ограничена модератором",
          403,
        );
        check(
          !r.follow ||
            (
              await tx.rows(
                "SELECT 1 FROM following WHERE account_id=$1 AND workspace_id=$2",
                [user.id, r.workspace],
              )
            ).length,
          "Подпишитесь на сообщество в Backstage",
          403,
        );
        check(
          (
            await tx.rows(
              "SELECT 1 FROM account WHERE id=$1 AND created<=now()-$2::int*interval '1 day'",
              [user.id, r.age],
            )
          ).length,
          "Возраст аккаунта меньше требуемого",
          403,
        );
        const added = await tx.rows(
          "INSERT INTO entry(reward_id,account_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING reward_id",
          [id, user.id],
        );
        if (added.length)
          await record(tx, r.workspace, user.id, "join", r.title);
        return { id };
      }
      if (action === "reveal") {
        const { id } = idInput.parse(payload);
        const [prize] = await tx.rows<{ ciphertext: string }>(
          "UPDATE prize SET claimed=coalesce(claimed,now()) WHERE id=$1 AND account_id=$2 RETURNING ciphertext",
          [id, user.id],
        );
        check(prize, "Награда не найдена", 404);
        return { code: await unseal(prize.ciphertext) };
      }
      check(ws, "Создайте рабочее пространство", 403);
      if (action === "review") {
        staff(user.role, ["creator", "manager", "moderator"]);
        const input = idInput.extend({ blocked: bool }).parse(payload);
        check(
          (
            await tx.rows(
              "SELECT 1 FROM behavioral_event WHERE account_id=$1 AND workspace_id=$2 LIMIT 1",
              [input.id, ws],
            )
          ).length,
          "Участник не найден",
          404,
        );
        await tx.rows(
          "INSERT INTO review_case VALUES($1,$2,$3) ON CONFLICT(workspace_id,account_id) DO UPDATE SET blocked=excluded.blocked",
          [ws, input.id, input.blocked],
        );
        await tx.rows(
          "INSERT INTO moderation_decision(id,workspace_id,subject,reviewer,blocked,rule_version) VALUES($1,$2,$3,$4,$5,'manual-v1')",
          [randomUUID(), ws, input.id, user.id, input.blocked],
        );
        await record(
          tx,
          ws,
          user.id,
          "review",
          input.blocked ? "Доступ ограничен" : "Доступ восстановлен",
        );
        return {};
      }
      staff(user.role);
      if (action === "studioDraft" || action === "studioPublish") {
        check(ws, "Недостаточно прав", 403);
        return saveStudio(tx, ws, user.id, action, payload);
      }
      if (action === "community") {
        const input = z
          .object({
            name,
            description: z.string().max(2000),
            avatar: link,
            cover: link,
            url: link,
          })
          .parse(payload);
        await tx.rows(
          "UPDATE workspace SET name=$2,description=$3,avatar=$4,cover=$5,url=$6,page_revision=page_revision+1 WHERE id=$1",
          [
            ws,
            input.name,
            input.description,
            input.avatar,
            input.cover,
            input.url,
          ],
        );
        await record(tx, ws, user.id, action, input.name);
        return {};
      }
      if (action === "team") {
        staff(user.role, ["creator"]);
        const input = z
          .object({ email, role: z.enum(["manager", "moderator", "viewer"]) })
          .parse(payload);
        const [target] = await tx.rows<{ id: string }>(
          "SELECT id FROM account WHERE email=$1",
          [input.email],
        );
        check(
          target && target.id !== user.id,
          "Выберите другого зарегистрированного пользователя",
        );
        if (input.role !== "viewer")
          await checkCapacity(tx, ws!, "team", target.id);
        if (input.role === "viewer")
          await tx.rows(
            "DELETE FROM membership WHERE workspace_id=$1 AND account_id=$2",
            [ws, target.id],
          );
        else
          await tx.rows(
            "INSERT INTO membership VALUES($1,$2,$3) ON CONFLICT(workspace_id,account_id) DO UPDATE SET role=excluded.role",
            [ws, target.id, input.role],
          );
        await record(tx, ws, user.id, action, input.role);
        return {};
      }
      if (action === "createReward") {
        const input = z
          .object({
            title: name,
            description: z.string().max(2000).optional().default(""),
            kind: name,
            winners: z.coerce.number().int().min(1).max(500),
            starts: date,
            ends: date,
            followRequired: bool,
            minAge: z.coerce.number().int().min(0).max(3650).default(0),
            codes: z.string().max(250000),
          })
          .parse(payload);
        const codes = input.codes
          .split(/\r?\n/)
          .map((x) => x.trim())
          .filter(Boolean);
        check(
          codes.length >= input.winners &&
            codes.length <= 500 &&
            codes.every((x) => x.length <= 500),
          "Загрузите от одного до 500 кодов, по одному для каждого победителя",
        );
        check(
          new Set(codes).size === codes.length,
          "В списке есть повторяющиеся коды",
        );
        check(
          input.ends > input.starts && input.ends.getTime() > Date.now(),
          "Проверьте время начала и завершения",
        );
        const id = randomUUID();
        await checkCapacity(tx, ws!, "activity");
        await tx.rows(
          "INSERT INTO reward(id,workspace_id,title,description,kind,winners,starts,ends,follow_required,min_age) VALUES($1,$2,$3,$4,$5,$6,$7::timestamptz,$8::timestamptz,$9,$10)",
          [
            id,
            ws,
            input.title,
            input.description,
            input.kind,
            input.winners,
            input.starts.toISOString(),
            input.ends.toISOString(),
            input.followRequired,
            input.minAge,
          ],
        );
        await tx.rows(
          "UPDATE product_event SET actor=$2 WHERE name='activity.created' AND activity_id=$1",
          [id, user.id],
        );
        for (const value of codes) {
          const { ciphertext, fingerprint } = await seal(value);
          await tx.rows(
            "INSERT INTO prize(id,reward_id,ciphertext,fingerprint) VALUES($1,$2,$3,$4)",
            [randomUUID(), id, ciphertext, fingerprint],
          );
        }
        await record(tx, ws, user.id, action, input.title);
        return { id };
      }
      const { id } = idInput.parse(payload);
      if (action === "end") {
        await settle(tx, id, ws, user.id);
        return { id };
      }
      check(
        action === "publish" || action === "archive",
        "Неизвестная операция",
      );
      const target = action === "publish" ? "published" : "archived",
        source = action === "publish" ? "draft" : "ended";
      const changed = await tx.rows<{ title: string }>(
        "UPDATE reward SET status=$1 WHERE id=$2 AND workspace_id=$3 AND status=$4 AND ($1<>'published' OR ends>now()) RETURNING title",
        [target, id, ws, source],
      );
      if (!changed.length) {
        check(
          (
            await tx.rows(
              "SELECT id FROM reward WHERE id=$1 AND workspace_id=$2 AND status=$3",
              [id, ws, target],
            )
          ).length,
          "Действие недоступно",
          409,
        );
      } else await record(tx, ws, user.id, action, changed[0].title);
      return { id };
    });
  } catch (error) {
    if (error instanceof z.ZodError)
      throw new ServiceError(
        400,
        "Проверьте поле " + error.issues[0].path.join("."),
      );
    if (
      error instanceof Error &&
      (/23505|unique constraint/i.test(error.message) ||
        (error as { code?: string }).code === "23505")
    )
      throw new ServiceError(
        409,
        "Запись уже существует. Проверьте адрес сообщества и уникальность кодов.",
      );
    throw error;
  }
}
