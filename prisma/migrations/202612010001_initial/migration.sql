CREATE TABLE account (
 id text PRIMARY KEY, name text NOT NULL, email text UNIQUE NOT NULL, password text NOT NULL,
 avatar text NOT NULL DEFAULT '', private_profile boolean NOT NULL DEFAULT false, administrator boolean NOT NULL DEFAULT false, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE session_record (digest text PRIMARY KEY, account_id text NOT NULL REFERENCES account ON DELETE CASCADE, expires timestamptz NOT NULL);
CREATE TABLE workspace (
 id text PRIMARY KEY, owner_id text NOT NULL UNIQUE REFERENCES account ON DELETE CASCADE, slug text NOT NULL UNIQUE, name text NOT NULL, description text NOT NULL DEFAULT '', avatar text NOT NULL DEFAULT '', cover text NOT NULL DEFAULT '', url text NOT NULL DEFAULT ''
);
CREATE TABLE membership (workspace_id text REFERENCES workspace ON DELETE CASCADE, account_id text REFERENCES account ON DELETE CASCADE, role text NOT NULL CHECK(role IN ('creator','manager','moderator')), PRIMARY KEY(workspace_id,account_id));
CREATE TABLE following (workspace_id text REFERENCES workspace ON DELETE CASCADE, account_id text REFERENCES account ON DELETE CASCADE, PRIMARY KEY(workspace_id,account_id));
CREATE TABLE reward (
 id text PRIMARY KEY, workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE, title text NOT NULL, description text NOT NULL, kind text NOT NULL, winners int NOT NULL CHECK(winners>0), starts timestamptz NOT NULL, ends timestamptz NOT NULL CHECK(ends>starts), follow_required boolean NOT NULL, min_age int NOT NULL CHECK(min_age>=0), status text NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','ended','archived'))
);
CREATE TABLE entry (reward_id text REFERENCES reward ON DELETE CASCADE, account_id text REFERENCES account ON DELETE CASCADE, created timestamptz NOT NULL DEFAULT now(), PRIMARY KEY(reward_id,account_id));
CREATE TABLE prize (
 id text PRIMARY KEY, reward_id text NOT NULL REFERENCES reward ON DELETE CASCADE, ciphertext text NOT NULL, fingerprint text NOT NULL UNIQUE, account_id text REFERENCES account ON DELETE SET NULL, awarded timestamptz, claimed timestamptz, UNIQUE(reward_id,account_id)
);
CREATE TABLE behavioral_event (
 id text PRIMARY KEY, workspace_id text REFERENCES workspace ON DELETE CASCADE, account_id text REFERENCES account ON DELETE CASCADE, action text NOT NULL, detail text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX event_workspace_idx ON behavioral_event(workspace_id,created DESC);
CREATE INDEX event_user_idx ON behavioral_event(account_id,created DESC);
CREATE TABLE review_case (workspace_id text REFERENCES workspace ON DELETE CASCADE, account_id text REFERENCES account ON DELETE CASCADE, blocked boolean NOT NULL DEFAULT false, PRIMARY KEY(workspace_id,account_id));
CREATE TABLE moderation_decision (id text PRIMARY KEY, workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE, subject text NOT NULL REFERENCES account ON DELETE CASCADE, reviewer text REFERENCES account ON DELETE SET NULL, blocked boolean NOT NULL, rule_version text NOT NULL, created timestamptz NOT NULL DEFAULT now());
CREATE TABLE rate_window (bucket text PRIMARY KEY, count int NOT NULL, expires timestamptz NOT NULL);
CREATE TABLE integration (workspace_id text REFERENCES workspace ON DELETE CASCADE, provider text NOT NULL, external_id text NOT NULL, token_ciphertext text NOT NULL, scopes text[] NOT NULL, consented timestamptz NOT NULL, PRIMARY KEY(workspace_id,provider));
ALTER TABLE integration ADD COLUMN validated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE oauth_state(state_hash text PRIMARY KEY, session_digest text NOT NULL REFERENCES session_record(digest) ON DELETE CASCADE, workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE, expires timestamptz NOT NULL);
