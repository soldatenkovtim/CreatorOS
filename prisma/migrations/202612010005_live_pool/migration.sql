CREATE TABLE live_pool (
 id text PRIMARY KEY, workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
 name text NOT NULL, kind text NOT NULL, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX live_pool_workspace ON live_pool(workspace_id);
CREATE TABLE live_pool_item (
 prize_id text PRIMARY KEY REFERENCES prize ON DELETE CASCADE,
 pool_id text NOT NULL REFERENCES live_pool ON DELETE CASCADE
);
CREATE INDEX live_pool_stock ON live_pool_item(pool_id);
CREATE TABLE live_delivery (
 result_id text PRIMARY KEY REFERENCES live_result ON DELETE CASCADE,
 prize_id text UNIQUE REFERENCES prize ON DELETE SET NULL,
 manual boolean NOT NULL DEFAULT false, delivered timestamptz,
 CHECK (NOT manual OR prize_id IS NULL)
);
CREATE FUNCTION clean_live_pool() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 DELETE FROM prize WHERE awarded IS NULL AND id IN (SELECT prize_id FROM live_pool_item WHERE pool_id=OLD.id);
 RETURN OLD;
END $$;
CREATE TRIGGER live_pool_cleanup BEFORE DELETE ON live_pool FOR EACH ROW EXECUTE FUNCTION clean_live_pool();
CREATE TABLE live_manual_receipt (
 id text PRIMARY KEY,account_id text NOT NULL REFERENCES account ON DELETE CASCADE,
 title text NOT NULL,community text NOT NULL,created timestamptz NOT NULL DEFAULT now()
);
