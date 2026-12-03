import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import assert from "node:assert/strict";
import test from "node:test";
import { database } from "../lib/server/database";
import { mutate } from "../lib/server/service";
import { defaults } from "../lib/overlays/types";
import { publish, revoke, studio } from "../lib/overlays/service";
import { readFrame } from "../lib/overlays/snapshot";
test("OBS publication, restrictions, stable binding, public results and revocation", async (t) => {
  delete process.env.DATABASE_URL;
  const tmp = await mkdtemp(join(tmpdir(), "bs-overlay-"));
  process.env.BACKSTAGE_DATA_DIR = tmp;
  t.after(() => rm(tmp, { force: true, recursive: true }));
  const db = await database();
  async function creator(slug: string) {
    const { token } = await mutate("register", {
      name: slug,
      email: slug + "@example.invalid",
      password: "isolated-test-password",
    });
    const { id } = await mutate("createWorkspace", { name: slug, slug }, token);
    return { token, id };
  }
  const a = await creator("studio-one"),
    b = await creator("studio-two");
  const input = { title: "OBS main", revision: 0, config: defaults };
  const source = await publish(a.token, input);
  assert.equal((await readFrame(source.token))?.shot, null);
  assert.equal((await studio(b.token)).sources.length, 0);
  await assert.rejects(publish(a.token, input));
  await assert.rejects(
    publish(b.token, { ...input, config: { ...defaults, theme: "arcade" } }),
  );
  const poll = randomUUID();
  await db.rows(
    "INSERT INTO activity_session(id,workspace_id,kind,title,status,config) VALUES($1,$2,'poll','Encore?','open',$3::jsonb)",
    [
      poll,
      a.id,
      JSON.stringify({ options: ["Yes", "No"], showResults: false }),
    ],
  );
  const r = await readFrame(source.token);
  assert.deepEqual(r?.shot?.options, [
    { label: "Yes", votes: null },
    { label: "No", votes: null },
  ]);
  await assert.rejects(
    publish(b.token, { ...input, config: { ...defaults, activity: poll } }),
  );
  const updated = await publish(a.token, {
    ...input,
    id: source.id,
    revision: 1,
    config: { ...defaults, activity: poll },
  });
  assert.equal(updated.token, source.token);
  await assert.rejects(
    publish(a.token, { ...input, id: source.id, revision: 1 }),
  );
  await db.rows("UPDATE activity_session SET status='completed' WHERE id=$1", [
    poll,
  ]);
  assert.deepEqual((await readFrame(source.token))?.shot?.options, [
    { label: "Yes", votes: 0 },
    { label: "No", votes: 0 },
  ]);
  await assert.rejects(revoke(b.token, source.id, updated.revision));
  await revoke(a.token, source.id, updated.revision);
  assert.equal(await readFrame(source.token), null);
});
