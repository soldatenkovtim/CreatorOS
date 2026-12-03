ALTER TABLE workspace
  ADD COLUMN page_layout jsonb,
  ADD COLUMN page_draft jsonb,
  ADD COLUMN page_images jsonb NOT NULL DEFAULT '{}',
  ADD COLUMN page_revision integer NOT NULL DEFAULT 0;
ALTER TABLE integration ADD COLUMN profile_login text;
