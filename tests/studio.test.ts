import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mutate, readState } from "../lib/server/service";
import { database } from "../lib/server/database";
import { readStudio } from "../lib/studio/service";
import { defaultLayout } from "../lib/studio/types";

test("studio drafts, published layout and competing editor revisions stay scoped to the workspace", async (t) => {
  delete process.env.DATABASE_URL;
  const dir = await mkdtemp(join(tmpdir(), "bs-studio-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  t.after(() => rm(dir, { recursive: true, force: true }));
  const register = async (name: string) =>
    (
      await mutate("register", {
        name,
        email: name + "@example.invalid",
        password: "long-test-password",
      })
    ).token!;
  const owner = await register("Owner"),
    viewer = await register("Viewer");
  await mutate("createWorkspace", { name: "Моя студия" }, owner);
  const w = (await readState(owner)).workspace!;
  assert.match(w.slug, /^club-[a-f0-9]{8}$/);
  const db = await database();
  const page = {
    ...defaultLayout,
    name: "Private draft",
    description: "A note",
    avatar: "",
    cover: "",
    url: "",
    theme: "paper",
    sections: ["activities", "about"],
  };
  const save = (token: string, revision: number, action = "studioDraft") =>
    mutate(action, { page, revision }, token);
  await assert.rejects(save(viewer, 0));
  await assert.rejects(readStudio(db, viewer));
  const result = await Promise.allSettled([save(owner, 0), save(owner, 0)]);
  assert.equal(result.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await readStudio(db, owner)).draft?.name, page.name);
  assert.equal((await readState(undefined, w.slug)).publicSpace?.name, w.name);
  await assert.rejects(save(owner, 0, "studioPublish"));
  await assert.rejects(
    mutate(
      "studioPublish",
      {
        page: { ...page, avatar: "data:image/jpeg;base64,/9j/AAAA" },
        revision: 1,
      },
      owner,
    ),
  );
  assert.equal((await readStudio(db, owner)).revision, 1);
  await save(owner, 1, "studioPublish");
  const live = (await readState(viewer, w.slug)).publicSpace!;
  assert.equal(live.name, page.name);
  assert.deepEqual(live.layout, { theme: "paper", sections: page.sections });
  assert.equal((await readStudio(db, owner)).draft, null);
  await mutate(
    "createWorkspace",
    { name: "Other Studio", slug: "another-studio" },
    viewer,
  );
  await save(viewer, 0);
  assert.equal((await readStudio(db, owner)).draft, null);
  await assert.rejects(
    mutate(
      "studioDraft",
      { page: { ...page, sections: ["about"] }, revision: 2 },
      owner,
    ),
  );
});
