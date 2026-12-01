import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import test from "node:test";
import { beginViewer, finishViewer } from "../lib/integrations/twitch-viewer";
import {
  handleWebhook,
  provisionChat,
  postSessionChat,
  twitchChatStatus,
  sweepWinnerAnnouncements,
} from "../lib/integrations/twitch-chat";
import { chatScopes } from "../lib/integrations/twitch";
import { liveDefaults } from "../lib/live/types";
import { database } from "../lib/server/database";
import { identity } from "../lib/server/model";

test("Twitch viewer callback and signed EventSub preserve identities, sessions and unique deliveries", async (t) => {
  delete process.env.DATABASE_URL;
  process.env.BACKSTAGE_DATA_DIR = await mkdtemp(
    path.join(tmpdir(), "bs-twitch-live-"),
  );
  t.after(() =>
    rm(process.env.BACKSTAGE_DATA_DIR!, { recursive: true, force: true }),
  );
  Object.assign(process.env, {
    TWITCH_CLIENT_ID: "test-client",
    TWITCH_CLIENT_SECRET: "app-secret",
    TWITCH_REDIRECT_URI: "https://backstage.test/api/twitch/callback",
    TWITCH_EVENTSUB_SECRET: "test-eventsub-secret",
  });
  const db = await database(),
    sessionId = randomUUID(),
    space = randomUUID(),
    profileId = "44556",
    owner = randomUUID();
  let published = 0,
    webhook = "",
    signatureKey = "",
    lastMessage = "";
  t.mock.method(
    globalThis,
    "fetch",
    async (input: URL | string, opts: RequestInit) => {
      const url = new URL(String(input));
      if (url.pathname === "/oauth2/token")
        return Response.json({
          access_token: "token",
          refresh_token: "refresh",
          expires_in: 86400,
        });
      if (url.pathname === "/oauth2/validate")
        return Response.json({
          client_id: "test-client",
          user_id: profileId,
          scopes: [],
        });
      if (url.pathname === "/helix/users")
        return Response.json({
          data: [
            {
              id: profileId,
              display_name: "justViewer",
              created_at: "2019-01-01T10:00:00Z",
              profile_image_url: "https://static-cdn.jtvnw.net/example.png",
            },
          ],
        });
      if (url.pathname === "/helix/eventsub/subscriptions") {
        const params = JSON.parse(String(opts.body));
        webhook = params.transport.callback;
        signatureKey = params.transport.secret;
        return Response.json({ data: [{ id: "sub1" }] }, { status: 202 });
      }
      if (url.pathname === "/helix/chat/messages") {
        lastMessage = JSON.parse(String(opts.body)).message;
        published++;
        return Response.json({ data: [{ is_sent: true }] });
      }
      throw Error("unexpected provider call " + url.pathname);
    },
  );
  const next = "/r/" + sessionId;
  await assert.rejects(beginViewer("//example.invalid"));
  const first = await beginViewer(next),
    firstState = first.url.searchParams.get("state")!;
  assert.equal(first.url.searchParams.get("scope"), "");
  await assert.rejects(finishViewer(firstState, "x".repeat(43), "code"));
  const auth = await finishViewer(firstState, first.browser, "code");
  assert.equal(auth.next, next);
  assert.ok(auth.token);
  const user = await identity(db, auth.token);
  assert.equal(user?.name, "justViewer");
  assert.equal(user?.email, null);
  assert.equal((await db.rows("SELECT 1 FROM following")).length, 0);
  await assert.rejects(finishViewer(firstState, first.browser, "code"));
  const again = await beginViewer("/claim/" + sessionId);
  assert.ok(
    (
      await finishViewer(
        again.url.searchParams.get("state")!,
        again.browser,
        "code",
      )
    ).token,
  );
  assert.equal((await db.rows("SELECT 1 FROM twitch_identity")).length, 1);
  await db.rows(
    "INSERT INTO account(id,name,email,password) VALUES($1,'creator','creator@test.invalid','test')",
    [owner],
  );
  await db.rows(
    "INSERT INTO workspace(id,owner_id,slug,name) VALUES($1,$2,'test','test')",
    [space, owner],
  );
  await db.rows(
    "INSERT INTO integration VALUES($1,'twitch','6644','opaque',$2::text[],now(),now())",
    [space, chatScopes],
  );
  await provisionChat(space);
  assert.equal((await twitchChatStatus(space)).connected, false);
  const binding = new URL(webhook).searchParams.get("link")!,
    condition = { user_id: "6644", broadcaster_user_id: "6644" };
  const base = {
    subscription: {
      id: "sub1",
      status: "webhook_callback_verification_pending",
      type: "channel.chat.message",
      version: "1",
      condition,
    },
  };
  const signed = (type: string, payload: object, ago = 0) => {
    const at = new Date(Date.now() - ago).toISOString(),
      id = randomUUID(),
      raw = JSON.stringify(payload);
    const headers = new Headers({
      "twitch-eventsub-message-id": id,
      "twitch-eventsub-message-timestamp": at,
      "twitch-eventsub-message-type": type,
      "twitch-eventsub-message-signature":
        "sha256=" +
        createHmac("sha256", signatureKey)
          .update(id + at + raw)
          .digest("hex"),
    });
    return { raw, headers };
  };
  let packet = signed("webhook_callback_verification", {
    ...base,
    challenge: "hello",
  });
  assert.equal(
    await handleWebhook(packet.raw, packet.headers, binding),
    "hello",
  );
  assert.equal((await twitchChatStatus(space)).connected, true);
  const settings = { ...liveDefaults, source: "chat", keyword: "!join" };
  await db.rows(
    "INSERT INTO live_session(id,workspace_id,title,status,settings) VALUES($1,$2,'Test','open',$3::jsonb)",
    [sessionId, space, JSON.stringify(settings)],
  );
  const msg = {
    ...base,
    subscription: { ...base.subscription, status: "enabled" },
    event: {
      broadcaster_user_id: "6644",
      chatter_user_id: "9900",
      chatter_user_name: "chatViewer",
      message_id: "abc-123",
      message: { text: "!join" },
    },
  };
  packet = signed("notification", msg, 660000);
  await assert.rejects(handleWebhook(packet.raw, packet.headers, binding));
  packet = signed("notification", msg);
  await assert.rejects(
    handleWebhook(packet.raw + " ", packet.headers, binding),
  );
  await handleWebhook(packet.raw, packet.headers, binding);
  await handleWebhook(packet.raw, packet.headers, binding);
  const entries = await db.rows<{
    id: string;
    identity_key: string;
    account_id: string | null;
  }>("SELECT id,identity_key,account_id FROM live_entry");
  assert.equal(entries.length, 1);
  assert.equal(entries[0].identity_key, "twitch:9900");
  assert.equal(entries[0].account_id, null);
  await assert.rejects(postSessionChat(space, sessionId));
  await db.rows(
    "INSERT INTO live_result(id,session_id,entry_id,slot,reveal_at,status) VALUES($1,$2,$3,1,now(),'pending')",
    [randomUUID(), sessionId, entries[0].id],
  );
  await Promise.all([sweepWinnerAnnouncements(), sweepWinnerAnnouncements()]);
  assert.equal(published, 1);
  assert.ok(lastMessage.endsWith("/claim/" + sessionId));
  const out = await beginViewer("/viewer/profile", auth.token, true);
  assert.equal(
    (
      await finishViewer(
        out.url.searchParams.get("state")!,
        out.browser,
        "code",
        auth.token,
      )
    ).removed,
    true,
  );
  assert.equal(await identity(db, auth.token), null);
});
