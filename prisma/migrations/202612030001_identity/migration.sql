ALTER TABLE account ADD COLUMN email_verified_at timestamptz;
ALTER TABLE twitch_identity ADD COLUMN login text, ADD COLUMN avatar text;
CREATE TABLE identity_challenge (
 digest text PRIMARY KEY, account_id text NOT NULL REFERENCES account ON DELETE CASCADE,
 purpose text NOT NULL CHECK (purpose IN ('verify','reset','add')), address text NOT NULL,
 expires timestamptz NOT NULL
);
CREATE INDEX identity_challenge_account ON identity_challenge(account_id);
ALTER TABLE product_event ADD COLUMN auth_provider text, ADD COLUMN auth_context text;
