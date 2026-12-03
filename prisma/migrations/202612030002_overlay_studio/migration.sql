CREATE TABLE overlay_plan (
  code text PRIMARY KEY REFERENCES business_plan(code),
  source_limit int NOT NULL CHECK (source_limit > 0),
  themes text[] NOT NULL
);
INSERT INTO overlay_plan VALUES
 ('Free',1,ARRAY['signature','minimal']),
 ('Pro',5,ARRAY['signature','minimal','broadcast','arcade','editorial']),
 ('Studio',20,ARRAY['signature','minimal','broadcast','arcade','editorial']),
 ('Enterprise',100,ARRAY['signature','minimal','broadcast','arcade','editorial']);
CREATE TABLE overlay_source (
  id text PRIMARY KEY,
  workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
  title text NOT NULL,
  config jsonb NOT NULL,
  revision int NOT NULL DEFAULT 1,
  token_hash text UNIQUE NOT NULL,
  token_ciphertext text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX overlay_source_workspace ON overlay_source(workspace_id, updated_at DESC);
