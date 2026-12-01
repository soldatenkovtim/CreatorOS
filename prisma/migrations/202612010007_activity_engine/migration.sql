CREATE TABLE activity_session (
 id text PRIMARY KEY, workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
 kind text NOT NULL CHECK(kind IN ('poll','queue')),title text NOT NULL,config jsonb NOT NULL,
 status text NOT NULL CHECK(status IN ('draft','scheduled','open','paused','closed','completed','cancelled')),
 starts timestamptz,ends timestamptz,created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_workspace_recent ON activity_session(workspace_id,created DESC);
CREATE INDEX activity_deadlines ON activity_session(status,ends,starts);
CREATE TABLE activity_entry (
 id text PRIMARY KEY, session_id text NOT NULL REFERENCES activity_session ON DELETE CASCADE,
 account_id text NOT NULL REFERENCES account ON DELETE CASCADE, status text NOT NULL
 CHECK(status IN ('waiting','called','confirmed','in_progress','completed','skipped','withdrawn','removed','voted','review')),
 choices jsonb NOT NULL DEFAULT '[]', fields jsonb NOT NULL DEFAULT '{}',
 rank bigint NOT NULL,deadline timestamptz,created timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,account_id)
);
CREATE INDEX activity_entry_order ON activity_entry(session_id,status,rank);
CREATE TABLE activity_event (
 id text PRIMARY KEY DEFAULT gen_random_uuid()::text,workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
 activity_id text NOT NULL,actor_id text REFERENCES account ON DELETE SET NULL, type text NOT NULL,source text NOT NULL,
 version int NOT NULL DEFAULT 1,payload jsonb NOT NULL DEFAULT '{}',created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX activity_events_timeline ON activity_event(activity_id,created DESC);
CREATE TABLE activity_preset (
 id text PRIMARY KEY,workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,name text NOT NULL,
 kind text NOT NULL,title text NOT NULL,config jsonb NOT NULL,UNIQUE(workspace_id,name)
);
CREATE TABLE activity_request (
 account_id text NOT NULL REFERENCES account ON DELETE CASCADE,request_id text NOT NULL,operation text NOT NULL,
 resource text NOT NULL,result_id text NOT NULL,PRIMARY KEY(account_id,request_id)
);
CREATE VIEW activity_catalog AS
 SELECT id,workspace_id,kind,title,status,starts,ends,created FROM activity_session
 UNION ALL SELECT id,workspace_id,CASE WHEN settings->>'method'='roulette' THEN 'roulette' ELSE 'giveaway' END,title,
 CASE status WHEN 'drawing' THEN 'resolving' WHEN 'ended' THEN 'completed' ELSE status END,created,ends,created FROM live_session
 UNION ALL SELECT id,workspace_id,'campaign',title,CASE WHEN status='published' THEN CASE WHEN starts>now() THEN 'scheduled' WHEN ends<=now() THEN 'closed' ELSE 'open' END WHEN status='ended' THEN 'completed' ELSE status END,starts,ends,starts FROM reward;
CREATE FUNCTION activity_legacy_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_OP='INSERT' OR OLD.status IS DISTINCT FROM NEW.status THEN
 INSERT INTO activity_event(workspace_id,activity_id,type,source,payload)
 VALUES(NEW.workspace_id,NEW.id,CASE WHEN TG_OP='INSERT' THEN 'activity.created' ELSE 'activity.status_changed' END,TG_TABLE_NAME,jsonb_build_object('status',NEW.status));
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER live_session_event AFTER INSERT OR UPDATE OF status ON live_session FOR EACH ROW EXECUTE FUNCTION activity_legacy_event();
CREATE TRIGGER campaign_event AFTER INSERT OR UPDATE OF status ON reward FOR EACH ROW EXECUTE FUNCTION activity_legacy_event();
ALTER TABLE activity_request ADD COLUMN delivery text CHECK(delivery IN ('pending','sent','failed'));
