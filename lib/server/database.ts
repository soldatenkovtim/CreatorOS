import { PGlite } from "@electric-sql/pglite";
import { PrismaClient } from "@prisma/client";
import { mkdir, readdir, readFile } from "node:fs/promises";
import path from "node:path";

export interface Connection {
  rows<T>(sql: string, params?: unknown[]): Promise<T[]>;
}
interface Store extends Connection {
  transaction<T>(work: (connection: Connection) => Promise<T>): Promise<T>;
}
export const localDir = () =>
  path.resolve(process.env.BACKSTAGE_DATA_DIR || ".backstage");
async function open(): Promise<Store> {
  if (process.env.DATABASE_URL) {
    const client = new PrismaClient();
    const wrap = (
      source: Pick<PrismaClient, "$queryRawUnsafe" | "$executeRawUnsafe">,
    ): Connection => ({
      async rows<T>(sql: string, params: unknown[] = []) {
        if (/^\s*(select|with)\b/i.test(sql) || /\breturning\b/i.test(sql)) {
          return source.$queryRawUnsafe<T[]>(sql, ...params);
        }
        await source.$executeRawUnsafe(sql, ...params);
        return [];
      },
    });
    return {
      ...wrap(client),
      transaction: (work) =>
        client.$transaction((tx) => work(wrap(tx)), { timeout: 30000 }),
    };
  }
  if (process.env.VERCEL)
    throw new Error("DATABASE_URL is required for deployment");
  await mkdir(localDir(), { recursive: true, mode: 0o700 });
  const pg = new PGlite(path.join(localDir(), "postgres"));
  const check = await pg.query<{ exists: boolean }>(
    "SELECT to_regclass('public.account') IS NOT NULL AS exists",
  );
  const folder = path.resolve("prisma/migrations");
  const migrations = (await readdir(folder, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
  await pg.exec(
    "CREATE TABLE IF NOT EXISTS backstage_local_migration (name text PRIMARY KEY)",
  );
  for (const name of migrations) {
    const applied = await pg.query(
      "SELECT 1 FROM backstage_local_migration WHERE name=$1",
      [name],
    );
    if (applied.rows.length) continue;
    const skipInitial = check.rows[0].exists && name === "202612010001_initial";
    const sql = await readFile(
      path.join(folder, name, "migration.sql"),
      "utf8",
    );
    await pg.transaction(async (tx) => {
      if (!skipInitial) await tx.exec(sql);
      await tx.query("INSERT INTO backstage_local_migration VALUES($1)", [
        name,
      ]);
    });
  }
  const wrap = (source: Pick<PGlite, "query">): Connection => ({
    async rows<T>(sql: string, params: unknown[] = []) {
      return (await source.query<T>(sql, params)).rows;
    },
  });
  return {
    ...wrap(pg),
    transaction: (work) => pg.transaction((tx) => work(wrap(tx))),
  };
}
const runtime = globalThis as typeof globalThis & {
  backstageDb?: Promise<Store>;
};
export function database() {
  return (runtime.backstageDb ??= open().catch((error) => {
    delete runtime.backstageDb;
    throw error;
  }));
}
