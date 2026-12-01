// Run against a local test server with its own disposable database.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = new URL(process.argv[2] || "http://localhost:3000");
assert(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
async function post(route, action, payload, token) {
  const res = await fetch(new URL(route, base), {
    method: "POST",
    headers: {
      Origin: base.origin,
      "Content-Type": "application/json",
      ...(token ? { Cookie: token } : {}),
    },
    body: JSON.stringify({ action, payload }),
  });
  const data = await res.json();
  return { data, res };
}
async function ok(route, action, payload, token) {
  const out = await post(route, action, payload, token);
  assert(out.res.ok, action + ": " + JSON.stringify(out.data));
  return out;
}
const tag = randomUUID(),
  password = randomUUID();
const auth = await ok("/api/action", "register", {
  name: "Live operator",
  email: tag + "@example.invalid",
  password,
});
const cookie = auth.res.headers.getSetCookie()[0].split(";")[0];
const live = (action, payload) => ok("/api/live", action, payload, cookie);
const read = async (id, view, token) => {
  const res = await fetch(new URL("/api/live/" + id + "?view=" + view, base), {
    headers: token ? { Cookie: token } : {},
  });
  assert(res.ok);
  return (await res.json()).data;
};
try {
  await ok(
    "/api/action",
    "createWorkspace",
    { name: "Live test", slug: "live-" + tag.slice(0, 8) },
    cookie,
  );
  const settings = {
    source: "manual",
    method: "roulette",
    duration: 0,
    spinSeconds: 2,
  };
  await live("preset", {
    name: "Live preset",
    settings,
    requestId: randomUUID(),
  });
  const request = { requestId: randomUUID(), settings };
  const [one, two] = await Promise.all([
    live("create", request),
    live("create", request),
  ]);
  const id = one.data.id;
  assert.equal(id, two.data.id);
  for (const name of ["Participant A", "Participant B", "Participant A"])
    await live("manual", { id, name });
  assert.equal((await read(id, "public")).counts.total, 2);
  for (const route of [
    "/r/" + id,
    "/overlay/" + id,
    "/claim/" + id,
    "/creator/live/" + id,
  ])
    assert.equal(
      (
        await fetch(new URL(route, base), {
          headers: route.startsWith("/creator") ? { Cookie: cookie } : {},
        })
      ).status,
      200,
    );
  assert.equal(
    (await fetch(new URL("/api/live/" + id + "?view=manage", base))).status,
    403,
  );
  assert.equal(
    (await post("/api/live", "draw", { id, requestId: randomUUID() })).res
      .status,
    401,
  );
  const draw = { id, requestId: randomUUID() };
  await Promise.all([live("draw", draw), live("draw", draw)]);
  const snapshots = await Promise.all([
    read(id, "public"),
    read(id, "overlay"),
    read(id, "manage", cookie),
  ]);
  assert(
    snapshots.every(
      (s) =>
        s.results.length === 1 &&
        s.results[0].id === snapshots[0].results[0].id,
    ),
  );
  await new Promise((resolve) => setTimeout(resolve, 2200));
  const ended = await read(id, "manage", cookie);
  assert.equal(ended.status, "ended");
  await live("assign", { id, resultId: ended.results[0].id, manual: true });
  const clone = await live("repeat", { id, requestId: randomUUID() });
  assert.notEqual(clone.data.id, id);
  assert.equal((await read(clone.data.id, "public")).counts.total, 0);
  console.log(
    "Live HTTP E2E passed: create, preset, deduplication, synchronized clients, private control, fulfilment and fresh repeat.",
  );
} finally {
  await ok("/api/action", "deleteAccount", { password }, cookie);
}
