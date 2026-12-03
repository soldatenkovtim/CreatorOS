// Preload only in a local test process. It simulates Twitch's three HTTP replies;
// the application still performs its complete state, cookie and identity checks.
const assert = require("node:assert/strict");
const profiles = {
  studio: { id: "9987003", display_name: "studio.live" },
  nova: { id: "9987001", display_name: "nova.wav" },
  lumen: { id: "9987002", display_name: "lumen.art" },
};
const redirect = new URL(process.env.TWITCH_REDIRECT_URI);
assert(["localhost", "127.0.0.1"].includes(redirect.hostname));
assert.equal(process.env.TWITCH_CLIENT_ID, "backstage-local-fixture");
assert.equal(process.env.TWITCH_CLIENT_SECRET, "local-test-only");

const originalFetch = globalThis.fetch;
globalThis.fetch = async (input, init) => {
  const url = new URL(input instanceof Request ? input.url : input);
  if (!["api.twitch.tv", "id.twitch.tv"].includes(url.hostname))
    return originalFetch(input, init);

  const request = new Request(input, init);
  if (url.pathname === "/oauth2/token") {
    const params = new URLSearchParams(await request.text());
    const code = params.get("code");
    if (!Object.hasOwn(profiles, code))
      return new Response(null, { status: 401 });
    return Response.json({
      access_token: "fixture-" + code,
      refresh_token: "unused-test-token",
      expires_in: 3600,
    });
  }
  const key = request.headers
    .get("authorization")
    ?.replace(/^Bearer fixture-/, "");
  const profile = profiles[key];
  if (!profile) return new Response(null, { status: 401 });
  if (url.pathname === "/oauth2/validate")
    return Response.json({
      client_id: process.env.TWITCH_CLIENT_ID,
      user_id: profile.id,
      scopes: [],
    });
  if (url.pathname === "/helix/users")
    return Response.json({
      data: [
        {
          ...profile,
          created_at: "2019-03-08T12:00:00Z",
          profile_image_url: "",
        },
      ],
    });
  throw Error("Unexpected Twitch fixture operation " + url.pathname);
};
