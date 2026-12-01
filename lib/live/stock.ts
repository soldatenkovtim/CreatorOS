import { randomUUID } from "node:crypto";
import { z } from "zod";
import { database, type Connection } from "../server/database";
import { identity, check, record, staff } from "../server/model";
import { seal } from "../server/security";

export interface PoolSummary {
  id: string;
  name: string;
  kind: string;
  available: number;
  total: number;
}
export async function listPools(db: Connection, workspace: string) {
  return db.rows<PoolSummary>(
    `SELECT l.id,l.name,l.kind,count(p.id)::int AS total,
 count(p.id) FILTER(WHERE p.awarded IS NULL AND (d.result_id IS NULL OR r.status='replaced'))::int AS available
 FROM live_pool l LEFT JOIN live_pool_item i ON i.pool_id=l.id LEFT JOIN prize p ON p.id=i.prize_id
 LEFT JOIN live_delivery d ON d.prize_id=p.id LEFT JOIN live_result r ON r.id=d.result_id
 WHERE l.workspace_id=$1 GROUP BY l.id ORDER BY l.created DESC`,
    [workspace],
  );
}
export async function managerWorkspace(db: Connection, token?: string) {
  const user = await identity(db, token);
  check(user?.workspaceId, "Требуется доступ к студии", 403);
  staff(user.role);
  return { workspace: user.workspaceId, user: user.id };
}
const poolInput = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(["Промокод", "Игровой ключ"]),
  codes: z.string().min(1).max(120000),
});
export async function createPool(token: string | undefined, payload: unknown) {
  const input = poolInput.parse(payload),
    codes = input.codes
      .split(/\r?\n/)
      .map((x) => x.trim())
      .filter(Boolean);
  check(
    codes.length > 0 &&
      codes.length <= 500 &&
      codes.every((x) => x.length <= 500),
    "Допускается от 1 до 500 кодов, по одному на строку",
  );
  check(
    new Set(codes).size === codes.length,
    "Коды в пуле должны быть уникальными",
  );
  const db = await database();
  return db.transaction(async (tx) => {
    const { workspace, user } = await managerWorkspace(tx, token),
      id = randomUUID();
    await tx.rows(
      "INSERT INTO live_pool(id,workspace_id,name,kind) VALUES($1,$2,$3,$4)",
      [id, workspace, input.name, input.kind],
    );
    for (const code of codes) {
      const key = await seal(code),
        prize = randomUUID();
      const added = await tx.rows(
        "INSERT INTO prize(id,original_title,original_kind,ciphertext,fingerprint) VALUES($1,$2,$3,$4,$5) ON CONFLICT(fingerprint) DO NOTHING RETURNING id",
        [prize, input.name, input.kind, key.ciphertext, key.fingerprint],
      );
      check(added.length, "Один из кодов уже был загружен", 409);
      await tx.rows("INSERT INTO live_pool_item VALUES($1,$2)", [prize, id]);
    }
    await record(tx, workspace, user, "live.pool", "Добавлен пул наград");
    return { id };
  });
}

interface Winner {
  workspace: string;
  pool: string;
  status: string;
  revealed: boolean;
  expired: boolean;
  account: string | null;
  manualEntry: boolean;
  winner: string;
  session: string;
}
async function winner(tx: Connection, id: string, resultId: string) {
  const [session] = await tx.rows<{ id: string }>(
    "SELECT id FROM live_session WHERE id=$1 FOR UPDATE",
    [id],
  );
  check(session, "Сессия не найдена", 404);
  const [row] = await tx.rows<Winner>(
    `SELECT s.workspace_id AS workspace,s.id AS session,coalesce(s.settings->>'poolId','') AS pool,r.status,r.reveal_at<=now() AS revealed,
 r.expires IS NOT NULL AND r.expires<=now() AS expired, t.account_id AS account, e.identity_key LIKE 'manual:%' AS "manualEntry",e.name AS winner
 FROM live_result r JOIN live_entry e ON e.id=r.entry_id JOIN live_session s ON s.id=r.session_id
 LEFT JOIN twitch_identity t ON e.identity_key='twitch:'||t.twitch_id WHERE r.id=$1 AND s.id=$2 AND s.status<>'cancelled' FOR UPDATE OF r`,
    [resultId, id],
  );
  check(
    row && row.revealed && row.status !== "replaced",
    "Результат недоступен",
    409,
  );
  return row;
}
async function manualReceipt(tx: Connection, row: Winner, resultId: string) {
  if (row.account)
    await tx.rows(
      `INSERT INTO live_manual_receipt(id,account_id,title,community)
 SELECT $1,$2,coalesce(nullif(s.settings->>'rewardLabel',''),s.title),w.name FROM live_session s JOIN workspace w ON w.id=s.workspace_id WHERE s.id=$3 ON CONFLICT(id) DO NOTHING`,
      [resultId, row.account, row.session],
    );
}
async function deliver(
  tx: Connection,
  row: Winner,
  resultId: string,
  poolId: string,
  strict: boolean,
) {
  let [delivery] = await tx.rows<{
    prize: string | null;
    manual: boolean;
    done: boolean;
  }>(
    "SELECT prize_id AS prize,manual,delivered IS NOT NULL AS done FROM live_delivery WHERE result_id=$1",
    [resultId],
  );
  if (delivery?.done) {
    if (delivery.manual) await manualReceipt(tx, row, resultId);
    return;
  }
  if (!delivery?.prize && poolId) {
    const [pool] = await tx.rows(
      "SELECT id FROM live_pool WHERE id=$1 AND workspace_id=$2 FOR UPDATE",
      [poolId, row.workspace],
    );
    check(pool, "Пул не найден", 404);
    const [item] = await tx.rows<{ id: string }>(
      `SELECT p.id FROM live_pool_item i JOIN prize p ON p.id=i.prize_id LEFT JOIN live_delivery d ON d.prize_id=p.id
 LEFT JOIN live_result r ON r.id=d.result_id WHERE i.pool_id=$1 AND p.awarded IS NULL AND (d.result_id IS NULL OR r.status='replaced')
 ORDER BY p.id LIMIT 1 FOR UPDATE OF p`,
      [poolId],
    );
    if (!item) {
      if (strict) check(false, "Свободных кодов в пуле нет", 409);
      return;
    }
    await tx.rows(
      "DELETE FROM live_delivery WHERE prize_id=$1 AND delivered IS NULL",
      [item.id],
    );
    await tx.rows(
      "INSERT INTO live_delivery(result_id,prize_id) VALUES($1,$2)",
      [resultId, item.id],
    );
    delivery = { prize: item.id, manual: false, done: false };
  }
  if (row.status === "confirmed" && row.account && delivery?.prize) {
    const assigned = await tx.rows(
      "UPDATE prize SET account_id=$1,awarded=now() WHERE id=$2 AND awarded IS NULL RETURNING id",
      [row.account, delivery.prize],
    );
    check(assigned.length, "Награда уже распределена", 409);
    await tx.rows(
      "UPDATE live_delivery SET delivered=now() WHERE result_id=$1",
      [resultId],
    );
  }
}
export async function fulfilConfirmedTx(
  tx: Connection,
  id: string,
  resultId: string,
  accountId: string,
) {
  const row = await winner(tx, id, resultId);
  check(
    row.account === accountId && row.status === "confirmed",
    "Получатель не подтверждён",
    403,
  );
  await deliver(tx, row, resultId, row.pool, false);
}
const assignInput = z.object({
  id: z.string(),
  resultId: z.string(),
  poolId: z.string().max(80).optional(),
  manual: z.boolean().default(false),
});
export async function assignWinner(
  token: string | undefined,
  payload: unknown,
) {
  const input = assignInput.parse(payload),
    db = await database();
  return db.transaction(async (tx) => {
    const { workspace, user } = await managerWorkspace(tx, token),
      row = await winner(tx, input.id, input.resultId);
    check(row.workspace === workspace, "Результат не найден", 404);
    const [existing] = await tx.rows<{ manual: boolean; done: boolean }>(
      "SELECT manual, delivered IS NOT NULL AS done FROM live_delivery WHERE result_id=$1",
      [input.resultId],
    );
    if (existing?.done) return { id: input.id };
    check(
      row.status === "confirmed" || !row.expired,
      "Время подтверждения истекло",
      409,
    );
    if (input.manual) {
      check(!existing, "Код уже закреплён за победителем", 409);
      await tx.rows(
        "INSERT INTO live_delivery(result_id,manual,delivered) VALUES($1,true,now())",
        [input.resultId],
      );
      await tx.rows("UPDATE live_result SET status='confirmed' WHERE id=$1", [
        input.resultId,
      ]);
      await manualReceipt(tx, row, input.resultId);
    } else {
      check(
        !row.manualEntry,
        "Для участника из ручного списка используйте ручную выдачу",
      );
      check(input.poolId, "Выберите пул");
      await deliver(tx, row, input.resultId, input.poolId, true);
    }
    await record(
      tx,
      workspace,
      user,
      "live.assign",
      input.manual ? "Ручная выдача" : "Назначение награды",
    );
    return { id: input.id };
  });
}
export async function stockState(token: string | undefined, id: string) {
  const db = await database(),
    { workspace } = await managerWorkspace(db, token);
  const [session] = await db.rows(
    "SELECT id FROM live_session WHERE id=$1 AND workspace_id=$2",
    [id, workspace],
  );
  check(session, "Сессия не найдена", 404);
  const awards = await db.rows<{
    resultId: string;
    manual: boolean;
    delivered: boolean;
    opened: boolean;
    label: string;
  }>(
    `SELECT d.result_id AS "resultId",d.manual,d.delivered IS NOT NULL AS delivered,p.claimed IS NOT NULL AS opened,coalesce(p.original_title,'Ручная выдача') AS label
 FROM live_delivery d JOIN live_result r ON r.id=d.result_id LEFT JOIN prize p ON p.id=d.prize_id WHERE r.session_id=$1`,
    [id],
  );
  return { pools: await listPools(db, workspace), awards };
}
