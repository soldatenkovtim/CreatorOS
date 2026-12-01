ALTER TABLE account ALTER COLUMN email DROP NOT NULL, ALTER COLUMN password DROP NOT NULL;
ALTER TABLE oauth_state ADD COLUMN purpose text NOT NULL DEFAULT 'channel';
CREATE TABLE twitch_identity (
 account_id text PRIMARY KEY REFERENCES account ON DELETE CASCADE,
 twitch_id text NOT NULL UNIQUE,
 display_name text NOT NULL,
 created_at timestamptz NOT NULL
);
CREATE TABLE twitch_viewer_oauth (
 state_hash text PRIMARY KEY,
 browser_hash text NOT NULL,
 session_digest text REFERENCES session_record ON DELETE CASCADE,
 return_path text NOT NULL,
 delete_account boolean NOT NULL DEFAULT false,
 expires timestamptz NOT NULL
);
CREATE INDEX twitch_viewer_oauth_expiry ON twitch_viewer_oauth(expires);
CREATE TABLE twitch_chat_subscription (
 workspace_id text PRIMARY KEY,
 provider text NOT NULL DEFAULT 'twitch' CHECK(provider='twitch'),
 binding text NOT NULL UNIQUE,
 remote_id text,
 status text NOT NULL DEFAULT 'pending',
 updated_at timestamptz NOT NULL DEFAULT now(),
 FOREIGN KEY(workspace_id,provider) REFERENCES integration(workspace_id,provider) ON DELETE CASCADE
);
CREATE TABLE twitch_announcement (
 result_id text PRIMARY KEY,
 workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
 state text NOT NULL,
 attempts int NOT NULL DEFAULT 1,
 retry_at timestamptz NOT NULL DEFAULT now()
);
