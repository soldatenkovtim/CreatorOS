import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import {
  beginTwitch,
  disconnectTwitch,
  finishTwitch,
  twitchStatus,
  validateConnections,
} from "../lib/integrations/twitch";
import { database } from "../lib/server/database";
import { hash } from "../lib/server/security";

test("Twitch verifies state, issuer and roles, encrypts credentials and revokes grants", async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), "backstage-oauth-"));
  process.env.BACKSTAGE_DATA_DIR = dir;
  delete process.env.DATABASE_URL;
  delete process.env.TWITCH_CLIENT_ID;
  assert.deepEqual(await twitchStatus(), {
    available: false,
    connected: false,
  });
  process.env.TWITCH_CLIENT_ID = "test-app";
  process.env.TWITCH_CLIENT_SECRET = "test-secret";
  process.env.TWITCH_REDIRECT_URI = "http://localhost:3000/api/twitch/callback";
  t.after(() => rm(dir, { recursive: true, force: true }));
  const db = await database();
  const owner = "test-owner",
    viewer = "test-viewer",
    workspace = "test-workspace";
  const token = randomBytes(32).toString("base64url"),
    other = randomBytes(32).toString("base64url");
  for (const [id, digest] of [
    [owner, token],
    [viewer, other],
  ]) {
    await db.rows(
      "INSERT INTO account(id,name,email,password) VALUES($1,$1,$2,'test')",
      [id, id + "@test.invalid"],
    );
    await db.rows(
      "INSERT INTO session_record VALUES($1,$2,now()+interval '1 day')",
      [hash(digest), id],
    );
  }
  await db.rows(
    "INSERT INTO workspace(id,owner_id,slug,name) VALUES($1,$2,$1,$1)",
    [workspace, owner],
  );
  await db.rows("INSERT INTO membership VALUES($1,$2,'creator')", [
    workspace,
    owner,
  ]);
  await assert.rejects(beginTwitch(other), /доступ/);
  const url = await beginTwitch(token);
  assert.equal(url.origin, "https://id.twitch.tv");
  assert.equal(url.searchParams.get("scope"), "");
  const state = url.searchParams.get("state")!;
  await assert.rejects(
    finishTwitch(other, state, "mismatched-session"),
    /истекла/,
  );
  const called: string[] = [];
  const fakeAccess = "opaque-access-token",
    fakeRefresh = "opaque-refresh-token";
  t.mock.method(
    globalThis,
    "fetch",
    async (input: URL | string, options: RequestInit) => {
      const url = new URL(String(input));
      called.push(url.pathname);
      if (url.pathname === "/oauth2/token")
        return Response.json({
          access_token: fakeAccess,
          refresh_token: fakeRefresh,
          expires_in: 14400,
        });
      if (url.pathname === "/oauth2/revoke") {
        assert.equal(
          (options.body as URLSearchParams).get("token"),
          fakeAccess,
        );
        return new Response(null, { status: 200 });
      }
      assert.equal(url.pathname, "/oauth2/validate");
      assert.equal(
        new Headers(options.headers).get("authorization"),
        "Bearer " + fakeAccess,
      );
      return Response.json({
        client_id: "test-app",
        user_id: "external-id",
        scopes: [],
      });
    },
  );
  assert.equal(await finishTwitch(token, state, "one-time-code"), "connected");
  await assert.rejects(finishTwitch(token, state, "one-time-code"), /истекла/);
  const [persisted] = await db.rows<{ token_ciphertext: string }>(
    "SELECT token_ciphertext FROM integration",
  );
  assert.ok(persisted.token_ciphertext.length > 64);
  assert.ok(
    !persisted.token_ciphertext.includes(fakeAccess) &&
      !persisted.token_ciphertext.includes(fakeRefresh),
  );
  assert.deepEqual(await twitchStatus(owner), {
    available: true,
    connected: true,
  });
  assert.deepEqual(await twitchStatus(viewer), {
    available: true,
    connected: false,
  });
  await assert.rejects(disconnectTwitch(other), /доступ/);
  await db.rows("UPDATE integration SET validated_at=now()-interval '2 hours'");
  assert.deepEqual(await validateConnections(), { checked: 1, failed: 0 });
  await disconnectTwitch(token);
  assert.equal((await twitchStatus(owner)).connected, false);
  assert.deepEqual(called, [
    "/oauth2/token",
    "/oauth2/validate",
    "/oauth2/validate",
    "/oauth2/revoke",
  ]);
});
