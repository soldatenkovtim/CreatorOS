// Use a disposable localhost database and the isolated Twitch HTTP fixture.
// Browser capture is optional; set PLAYWRIGHT_MODULE to the Playwright module.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = new URL(process.argv[2] || "http://localhost:4321");
assert(["localhost", "127.0.0.1", "[::1]"].includes(base.hostname));
const activityApi = "/api/activities";
const tag = randomUUID().slice(0, 8);
const password = randomUUID();
const privateField = "QA-confidential-" + tag;
const prize = "QA-prize-" + randomUUID();
const headers = (cookie) => (cookie ? { cookie } : {});

async function post(route, action, payload, cookie) {
  const res = await fetch(new URL(route, base), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: base.origin,
      ...headers(cookie),
    },
    body: JSON.stringify({ action, payload }),
  });
  const body = await res.json();
  return { res, body };
}
async function ok(route, action, payload, cookie) {
  const result = await post(route, action, payload, cookie);
  assert(
    result.res.ok && result.body.ok,
    action + " " + result.res.status + " " + (result.body.error || ""),
  );
  return result.body;
}
async function denied(route, action, payload, cookie) {
  const { res, body } = await post(route, action, payload, cookie);
  assert(
    res.status >= 400 && res.status < 500,
    action + " must reject this request: " + res.status,
  );
  assert(!JSON.stringify(body).includes(prize));
}
async function get(path, cookie) {
  const res = await fetch(new URL(path, base), { headers: headers(cookie) });
  assert.equal(res.status, 200, path + " HTTP " + res.status);
  return res;
}
async function state(id, view = "public", cookie) {
  return (
    await (await get(activityApi + "/" + id + "?view=" + view, cookie)).json()
  ).data;
}
const command = (action, data, actor) =>
  ok(activityApi, action, { requestId: randomUUID(), ...data }, actor);
const live = (action, data, actor) => ok("/api/live", action, data, actor);
async function register(name) {
  const { res, body } = await post("/api/action", "register", {
    name,
    email: randomUUID() + "@example.invalid",
    password,
  });
  assert(res.ok, body.error);
  return res.headers
    .getSetCookie()
    .find((s) => s.startsWith("bs_session="))
    .split(";")[0];
}
async function oauth(path, name) {
  const begin = await fetch(
    new URL("/api/twitch/viewer?next=" + encodeURIComponent(path), base),
    { redirect: "manual" },
  );
  assert.equal(begin.status, 303, "Twitch sign-in unavailable for " + path);
  const provider = new URL(begin.headers.get("location"));
  assert.equal(provider.origin, "https://id.twitch.tv");
  assert.equal(
    provider.searchParams.get("client_id"),
    "backstage-local-fixture",
    "Use the isolated fixture server.",
  );
  const browser = begin.headers
    .getSetCookie()
    .find((s) => s.startsWith("bs_twitch_browser="))
    .split(";")[0];
  const callback = new URL("/api/twitch/callback", base);
  callback.search = new URLSearchParams({
    state: provider.searchParams.get("state"),
    code: name,
  });
  const end = await fetch(callback, {
    headers: { cookie: browser },
    redirect: "manual",
  });
  assert.equal(end.status, 303);
  const next = new URL(end.headers.get("location"));
  assert.equal(
    next.pathname + next.search,
    path,
    "Twitch callback must return to the exact activity",
  );
  return end.headers
    .getSetCookie()
    .find((s) => s.startsWith("bs_session="))
    .split(";")[0];
}
const owner = await register("Студия Полюс");
const outsider = await register("Другая студия");
await ok(
  "/api/action",
  "createWorkspace",
  { name: "Студия Полюс · тестовый эфир", slug: "qa-polar-" + tag },
  owner,
);
await ok(
  "/api/action",
  "createWorkspace",
  { name: "Другой канал", slug: "qa-other-" + tag },
  outsider,
);
const announcementPath = "/api/community/qa-polar-" + tag + "/announcement";
const notice = await command(
  "announce",
  { text: "Разбор работ после голосования." },
  owner,
);
const announced = async () => (await (await get(announcementPath)).json()).data;
assert.equal((await announced()).id, notice.id);
const revised = await command(
  "announce",
  { text: "Сбор работ открыт до конца эфира." },
  owner,
);
assert.notEqual(revised.id, notice.id);
await denied(
  activityApi,
  "unannounce",
  { id: notice.id, requestId: randomUUID() },
  owner,
);
await denied(
  activityApi,
  "unannounce",
  { id: revised.id, requestId: randomUUID() },
  outsider,
);
assert.equal((await announced()).text, "Сбор работ открыт до конца эфира.");
const communityHtml = await (await get("/c/qa-polar-" + tag)).text();
assert(
  communityHtml.includes('id="on-air"') &&
    communityHtml.includes("Сбор работ открыт до конца эфира."),
);
const pollRequest = {
  requestId: randomUUID(),
  kind: "poll",
  title: "Во что сыграем после перерыва?",
  config: {
    options: ["Minecraft", "Hades II", "Stardew Valley"],
    changeVote: true,
    showResults: true,
    protect: false,
  },
};
const [poll, retry] = await Promise.all([
  command("create", pollRequest, owner),
  command("create", pollRequest, owner),
]);
assert.equal(poll.id, retry.id);
const queue = await command(
  "create",
  {
    kind: "queue",
    title: "Совместная игра со зрителями",
    config: {
      purpose: "Кооператив",
      fields: ["Ник в игре"],
      batch: 1,
      capacity: 4,
      readySeconds: 120,
      protect: false,
    },
  },
  owner,
);
const pool = await live(
  "pool",
  { name: "Пропуск в бета-тест", kind: "Игровой ключ", codes: prize },
  owner,
);
const roulette = await live(
  "create",
  {
    title: "Рулетка сообщества",
    requestId: randomUUID(),
    settings: {
      source: "public",
      method: "roulette",
      duration: 0,
      spinSeconds: 2,
      poolId: pool.id,
    },
  },
  owner,
);
const viewer = await oauth("/a/" + poll.id, "nova");
const secondViewer = await oauth("/a/" + queue.id, "lumen");
const returned = await oauth("/r/" + roulette.id, "nova");
const first = await state(poll.id, "public", viewer);
assert(first.verified && first.signedIn);
assert.equal(first.me, null);
await denied(activityApi, "vote", {
  id: poll.id,
  choices: [0],
  requestId: randomUUID(),
});
const unchanged = { id: poll.id, choices: [0], requestId: randomUUID() };
await Promise.all([
  command("vote", unchanged, viewer),
  command("vote", unchanged, viewer),
]);
assert.deepEqual((await state(poll.id, "overlay")).totals, [1, 0, 0]);
await command("vote", { id: poll.id, choices: [1] }, viewer);
await command("vote", { id: poll.id, choices: [0] }, secondViewer);
for (const [view, cookie] of [
  ["control", owner],
  ["overlay"],
  ["public", returned],
]) {
  const snapshot = await state(poll.id, view, cookie);
  assert.deepEqual(snapshot.totals, [1, 1, 0]);
  assert.equal(snapshot.count, 2);
}
const blind = await command(
  "create",
  {
    kind: "poll",
    title: "Закрытое голосование",
    config: {
      options: ["Да", "Нет"],
      showResults: false,
      changeVote: false,
      protect: false,
    },
  },
  owner,
);
await command("vote", { id: blind.id, choices: [1] }, viewer);
await denied(
  activityApi,
  "vote",
  { id: blind.id, choices: [0], requestId: randomUUID() },
  viewer,
);
assert.equal((await state(blind.id, "overlay")).totals, null);
await command("close", { id: blind.id }, owner);
assert.equal((await state(blind.id, "public", viewer)).totals, null);
assert.equal((await state(blind.id, "overlay", owner)).totals, null);
await command("complete", { id: blind.id }, owner);
assert.deepEqual((await state(blind.id, "overlay")).totals, [0, 1]);
const join = {
  id: queue.id,
  fields: { "Ник в игре": privateField },
  requestId: randomUUID(),
};
await Promise.all([
  command("join", join, viewer),
  command("join", join, viewer),
]);
await command(
  "join",
  { id: queue.id, fields: { "Ник в игре": "QA-2" } },
  secondViewer,
);
assert.equal((await state(queue.id, "public", secondViewer)).me.position, 2);
await command("pause", { id: queue.id }, owner);
await command("open", { id: queue.id }, owner);
await command("call", { id: queue.id }, owner);
const called = await state(queue.id, "public", viewer);
assert.equal(called.me.status, "called");
assert(called.me.deadline && Date.parse(called.me.deadline) > Date.now());
assert(
  !JSON.stringify(await state(queue.id, "overlay")).includes(privateField),
);
assert(
  !JSON.stringify(await state(queue.id, "public", secondViewer)).includes(
    privateField,
  ),
);
await live("join", { id: roulette.id }, returned);
const consoleData = (await (await get(activityApi + "/console", owner)).json())
  .data;
assert(
  consoleData.items.some((s) => s.id === poll.id) &&
    consoleData.items.some((s) => s.id === queue.id) &&
    consoleData.legacy.some((s) => s.id === roulette.id),
);
assert.equal(
  (await state(queue.id, "public", returned)).me.status,
  "called",
  "A fresh session for the same verified Twitch account must restore queue state",
);
await denied(
  activityApi,
  "call",
  { id: queue.id, requestId: randomUUID() },
  outsider,
);
await denied(
  activityApi,
  "complete",
  { id: poll.id, requestId: randomUUID() },
  viewer,
);
const foreignRead = await fetch(
  new URL(activityApi + "/" + queue.id + "?view=control", base),
  { headers: headers(outsider) },
);
assert([403, 404].includes(foreignRead.status));
const wrongOrigin = await fetch(new URL(activityApi, base), {
  method: "POST",
  headers: {
    ...headers(owner),
    "content-type": "application/json",
    origin: "https://another.example",
  },
  body: JSON.stringify({
    action: "close",
    payload: { id: poll.id, requestId: randomUUID() },
  }),
});
assert.equal(wrongOrigin.status, 403);
if (process.env.PLAYWRIGHT_MODULE) {
  const { capture } = await import("./experience-browser.mjs");
  await capture({ base: base.origin, owner, viewer, poll, queue, roulette });
}
if (!process.env.PLAYWRIGHT_MODULE)
  await command("ready", { id: queue.id }, viewer);
assert.equal(
  (await state(queue.id, "control", owner)).entries.find(
    (e) => e.id === called.me.id,
  ).status,
  "confirmed",
);
const entry = { id: queue.id, entryId: called.me.id };
await command("start", entry, owner);
await command("finish", entry, owner);
assert.equal((await state(queue.id, "public", viewer)).me.status, "completed");
await command("leave", { id: queue.id }, secondViewer);
assert.equal(
  (await state(queue.id, "public", secondViewer)).me.status,
  "withdrawn",
);
await command("complete", { id: poll.id }, owner);
await command("complete", { id: queue.id }, owner);
await live("draw", { id: roulette.id, requestId: randomUUID() }, owner);
await new Promise((r) => setTimeout(r, 2300));
const snapshots = await Promise.all(
  [["public", viewer], ["overlay"], ["manage", owner]].map(
    async ([view, cookie]) =>
      (
        await (
          await get("/api/live/" + roulette.id + "?view=" + view, cookie)
        ).json()
      ).data,
  ),
);
const result = snapshots[0].results[0];
assert(
  snapshots.every(
    (s) => s.results[0].id === result.id && !JSON.stringify(s).includes(prize),
  ),
);
await denied(
  "/api/live",
  "confirm",
  { id: roulette.id, resultId: result.id },
  secondViewer,
);
await live("confirm", { id: roulette.id, resultId: result.id }, viewer);
const inventory = await (await get("/viewer/inventory", viewer)).text();
assert(!inventory.includes(prize));
const award = inventory.match(/data-award-id="([\da-f-]+)"/)?.[1];
assert(award);
await denied("/api/action", "reveal", { id: award }, secondViewer);
assert.equal(
  (await ok("/api/action", "reveal", { id: award }, viewer)).code,
  prize,
);
const final = (
  await (await get("/api/live/" + roulette.id + "?view=manage", owner)).json()
).data;
assert.equal(final.results[0].status, "confirmed");
await command("unannounce", { id: revised.id }, owner);
assert.equal(await announced(), null);
console.log(
  "Live Experience E2E passed: announcements, OAuth returns, concurrent sessions and retries, result visibility, queue readiness, reload, tenant permissions, OBS, roulette and private reward.",
);
