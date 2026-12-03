// Run against a disposable database. Each run creates three isolated accounts.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

const base = new URL(process.argv[2] || "http://127.0.0.1:3000");
assert(
  ["localhost", "127.0.0.1", "[::1]"].includes(base.hostname),
  "Use a local test server.",
);
const tag = randomUUID().slice(0, 8);
const title = "HTTP Reward " + tag;
const slug = "test-" + tag;
const secret = randomUUID();
const password = randomUUID();
const account = (role) => ({
  name: role + tag,
  email: role + tag + "@example.invalid",
  password,
});
const created = [];
async function request(action, payload, cookie) {
  const response = await fetch(new URL("/api/action", base), {
    method: "POST",
    headers: {
      "content-type": "application/json",
      origin: base.origin,
      ...(cookie ? { cookie } : {}),
    },
    body: JSON.stringify({ action, payload }),
  });
  const data = await response.json();
  return { response, data };
}
async function ok(action, payload, cookie) {
  const { response, data } = await request(action, payload, cookie);
  assert(
    response.ok && data.ok,
    action +
      " failed (" +
      response.status +
      "): " +
      (data.error || "no details"),
  );
  return data;
}
async function denied(action, payload, cookie) {
  const { response, data } = await request(action, payload, cookie);
  assert(
    response.status >= 400 && response.status < 500,
    action + " should be rejected",
  );
  assert(
    !data.code && !JSON.stringify(data).includes(secret),
    "Secret in rejected response",
  );
}
async function register(role) {
  const input = account(role);
  const { response, data } = await request("register", input);
  assert(response.ok && data.ok, "Registration failed: " + (data.error || ""));
  const cookie = response.headers
    .getSetCookie()
    .map((s) => s.split(";")[0])
    .join("; ");
  assert(cookie, "No session cookie");
  created.push(cookie);
  return cookie;
}
async function html(path, cookie) {
  const res = await fetch(new URL(path, base), {
    headers: { "accept-language": "ru", ...(cookie ? { cookie } : {}) },
    redirect: "manual",
  });
  assert.equal(res.status, 200, path + " failed");
  const content = await res.text();
  assert(!content.includes(secret), "Unrevealed code present in " + path);
  return content;
}
try {
  const creator = await register("creator");
  const workspace = await ok(
    "createWorkspace",
    { name: "HTTP Studio " + tag, slug },
    creator,
  );
  await ok(
    "community",
    {
      name: "Studio " + tag,
      description: "Private test community " + tag,
      cover: "",
      avatar: "",
      url: "",
    },
    creator,
  );
  const config = {
    title,
    description: "Draw verification",
    kind: "Игровой ключ",
    winners: 1,
    starts: new Date(Date.now() - 60000).toISOString(),
    ends: new Date(Date.now() + 3600000).toISOString(),
    minAge: 0,
    followRequired: true,
    codes: secret,
  };
  const draft = await ok("createReward", config, creator);
  assert(!(await html("/c/" + slug)).includes(title), "Draft exposed publicly");
  await ok("publish", { id: draft.id }, creator);
  const publicPage = await html("/c/" + slug);
  assert(
    publicPage.includes(title) && publicPage.includes(tag),
    "Missing public giveaway",
  );
  const viewer = await register("viewer");
  const outsider = await register("outside");
  await denied("end", { id: draft.id }, outsider);
  await denied("join", { id: draft.id }, viewer);
  await ok("follow", { id: workspace.id, following: true }, viewer);
  await Promise.all([
    ok("join", { id: draft.id }, viewer),
    ok("join", { id: draft.id }, viewer),
  ]);
  const signed = await html("/c/" + slug, viewer);
  assert(signed.includes("Ваша заявка принята"), "Participation missing");
  await Promise.all([
    ok("end", { id: draft.id }, creator),
    ok("end", { id: draft.id }, creator),
  ]);
  const inventory = await html("/viewer/inventory", viewer);
  assert(inventory.includes(title), "Missing awarded reward");
  const prizes = [...inventory.matchAll(/data-award-id="([\da-f-]+)"/g)].map(
    (match) => match[1],
  );
  assert.equal(prizes.length, 1, "Unexpected award count");
  assert(
    !(await html("/viewer/inventory", outsider)).includes(prizes[0]),
    "Inventory leaked to outsider",
  );
  await denied("reveal", { id: prizes[0] }, outsider);
  await denied("reveal", { id: prizes[0] }, creator);
  await denied("reveal", { id: prizes[0] }, undefined);
  const codes = await Promise.all([
    ok("reveal", { id: prizes[0] }, viewer),
    ok("reveal", { id: prizes[0] }, viewer),
  ]);
  assert(
    codes.every((c) => c.code === secret),
    "Persisted claim mismatch",
  );
  const outcome = await html("/creator/rewards?id=" + draft.id, creator);
  assert(
    outcome.includes("Победитель") && outcome.includes(account("viewer").name),
    "Workspace results missing",
  );
  await ok("archive", { id: draft.id }, creator);
  await denied("join", { id: draft.id }, outsider);
  console.log(
    "HTTP E2E passed: accounts, community, public draw, admission, concurrent requests, inventory, results and code isolation.",
  );
} finally {
  for (const cookie of created.reverse()) {
    await ok("deleteAccount", { password }, cookie);
  }
}
