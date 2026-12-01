CREATE TABLE platform_staff (
 account_id text PRIMARY KEY REFERENCES account ON DELETE CASCADE,
 role text NOT NULL CHECK(role IN ('owner','administrator','support','trust','analyst','finance','growth'))
);
CREATE TABLE platform_audit (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor text REFERENCES account ON DELETE SET NULL,
 action text NOT NULL, target text, created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE business_plan (
 code text PRIMARY KEY, version int NOT NULL DEFAULT 1, advanced_reports boolean NOT NULL,
 sandbox_monthly_cents int CHECK(sandbox_monthly_cents>=0), currency text NOT NULL DEFAULT 'USD'
);
INSERT INTO business_plan(code,advanced_reports,sandbox_monthly_cents) VALUES
 ('Free',false,0),('Pro',true,1500),('Studio',true,4900),('Enterprise',true,NULL);
CREATE TABLE sandbox_subscription (
 workspace_id text PRIMARY KEY REFERENCES workspace ON DELETE CASCADE,
 plan text NOT NULL REFERENCES business_plan, started timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL, cancelled boolean NOT NULL DEFAULT false
);
CREATE TABLE sandbox_payment_event (
 id uuid PRIMARY KEY,workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
 plan text NOT NULL REFERENCES business_plan, action text NOT NULL CHECK(action IN ('subscribe','cancel')),created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE referral_link (
 code uuid PRIMARY KEY DEFAULT gen_random_uuid(), owner_id text NOT NULL UNIQUE REFERENCES account ON DELETE CASCADE
);
CREATE TABLE referral_signup (
 account_id text PRIMARY KEY REFERENCES account ON DELETE CASCADE, inviter_id text NOT NULL REFERENCES account ON DELETE CASCADE,
 created timestamptz NOT NULL DEFAULT now(),CHECK(account_id<>inviter_id)
);
CREATE TABLE consent_choice (
 account_id text NOT NULL REFERENCES account ON DELETE CASCADE, purpose text NOT NULL CHECK(purpose IN ('product_research')),
 version int NOT NULL, allowed boolean NOT NULL, created timestamptz NOT NULL DEFAULT now(),
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY
);
CREATE TABLE support_ticket (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_id text NOT NULL REFERENCES account ON DELETE CASCADE,
 topic text NOT NULL CHECK(topic IN ('support','appeal')),body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
 status text NOT NULL DEFAULT 'open' CHECK(status IN ('open','in_progress','waiting','resolved','closed')),
 assignee text REFERENCES account ON DELETE SET NULL,created timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE support_reply (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,ticket_id uuid NOT NULL REFERENCES support_ticket ON DELETE CASCADE,
 body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),internal boolean NOT NULL,created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX support_ticket_account ON support_ticket(account_id,created DESC);
CREATE INDEX support_reply_ticket ON support_reply(ticket_id,id);
-- Only accepted, identified participation. Historical tables remain the source of truth
-- so reversed or removed entries are reflected without a second event delivery.
CREATE VIEW business_interaction AS
 SELECT p.account_id AS viewer,w.owner_id AS creator,w.id AS workspace_id,p.activity_id,p.created,p.kind
 FROM (
 SELECT e.account_id,e.reward_id AS activity_id,r.workspace_id,e.created,'campaign'::text AS kind FROM entry e JOIN reward r ON r.id=e.reward_id WHERE r.status IN ('published','ended','archived')
 UNION ALL
 SELECT e.account_id,e.session_id,s.workspace_id,e.created,'giveaway' FROM live_entry e JOIN live_session s ON s.id=e.session_id WHERE e.status='admitted' AND s.status<>'cancelled' AND s.settings->>'source' IS DISTINCT FROM 'manual'
 UNION ALL
 SELECT e.account_id,e.session_id,s.workspace_id,e.created,s.kind FROM activity_entry e JOIN activity_session s ON s.id=e.session_id WHERE e.status IN ('voted','confirmed','in_progress','completed') AND s.status<>'cancelled'
 ) p JOIN workspace w ON w.id=p.workspace_id
 WHERE p.account_id IS NOT NULL AND p.account_id<>w.owner_id AND NOT EXISTS
 (SELECT 1 FROM review_case r WHERE r.workspace_id=w.id AND r.account_id=p.account_id AND r.blocked);
CREATE TABLE product_event (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, name text NOT NULL, version int NOT NULL DEFAULT 1,
 actor text REFERENCES account ON DELETE CASCADE, workspace_id text REFERENCES workspace ON DELETE CASCADE,
 activity_id text,source_id text NOT NULL,created timestamptz NOT NULL DEFAULT now(), UNIQUE(name,source_id)
);
CREATE INDEX product_event_time ON product_event(name,created);
CREATE FUNCTION business_project_event() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF TG_TABLE_NAME='account' THEN
 INSERT INTO product_event(name,actor,source_id,created) VALUES('account.registered',NEW.id,NEW.id,NEW.created);
 ELSIF TG_TABLE_NAME='workspace' THEN
 INSERT INTO product_event(name,actor,workspace_id,source_id) VALUES('workspace.created',NEW.owner_id,NEW.id,NEW.id);
 ELSIF NEW.type='activity.created' THEN
 INSERT INTO product_event(name,actor,workspace_id,activity_id,source_id,created)
 VALUES('activity.created',NEW.actor_id,NEW.workspace_id,NEW.activity_id,NEW.activity_id,NEW.created) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER business_account AFTER INSERT ON account FOR EACH ROW EXECUTE FUNCTION business_project_event();
CREATE TRIGGER business_workspace AFTER INSERT ON workspace FOR EACH ROW EXECUTE FUNCTION business_project_event();
CREATE TRIGGER business_activity AFTER INSERT ON activity_event FOR EACH ROW EXECUTE FUNCTION business_project_event();
INSERT INTO product_event(name,actor,source_id,created) SELECT 'account.registered',id,id,created FROM account;
INSERT INTO product_event(name,actor,workspace_id,activity_id,source_id,created)
 SELECT 'activity.created',actor_id,workspace_id,activity_id,activity_id,created FROM activity_event WHERE type='activity.created' ON CONFLICT DO NOTHING;
CREATE TABLE business_flag (
 key text PRIMARY KEY, enabled boolean NOT NULL, rollout int NOT NULL CHECK(rollout BETWEEN 0 AND 100)
);
INSERT INTO business_flag VALUES('advanced_reports',true,100);
CREATE TABLE account_restriction(account_id text PRIMARY KEY REFERENCES account ON DELETE CASCADE, expires timestamptz NOT NULL);
CREATE INDEX session_record_expiration ON session_record(expires);
CREATE INDEX rate_window_expiration ON rate_window(expires);
CREATE INDEX consent_choice_owner ON consent_choice(account_id,purpose,id DESC);
-- Older workspaces have a timestamp only when their original domain record survived.
INSERT INTO product_event(name,actor,workspace_id,source_id,created)
 SELECT 'workspace.created',w.owner_id,w.id,w.id,min(e.created)
 FROM workspace w JOIN behavioral_event e ON e.workspace_id=w.id AND e.action='createWorkspace'
 GROUP BY w.id,w.owner_id ON CONFLICT DO NOTHING;
ALTER TABLE business_plan ADD COLUMN monthly_activity_limit int CHECK(monthly_activity_limit>=0);
ALTER TABLE business_plan ADD COLUMN team_limit int CHECK(team_limit>=1);
-- Pilot defaults can be adjusted by the operator before enrollment.
UPDATE business_plan SET monthly_activity_limit=100,team_limit=5 WHERE code='Free';
UPDATE business_plan SET monthly_activity_limit=1000,team_limit=15 WHERE code='Pro';
UPDATE business_plan SET monthly_activity_limit=10000,team_limit=100 WHERE code='Studio';
CREATE INDEX product_event_usage ON product_event(workspace_id,name,created);
CREATE TABLE worker_run (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),job text NOT NULL,started timestamptz NOT NULL DEFAULT now(),
 finished timestamptz,status text NOT NULL CHECK(status IN ('running','completed','failed'))
);
CREATE INDEX worker_run_started ON worker_run(started DESC);
CREATE TABLE acquisition (
 account_id text PRIMARY KEY REFERENCES account ON DELETE CASCADE,
 source text NOT NULL,workspace_id text REFERENCES workspace ON DELETE SET NULL,activity_id text,
 created timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION business_project_participation() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE act text; person text; space text; eligible boolean;
BEGIN
 IF TG_TABLE_NAME='entry' THEN
  act=NEW.reward_id; person=NEW.account_id; eligible=true;
  SELECT workspace_id INTO space FROM reward WHERE id=act;
 ELSIF TG_TABLE_NAME='live_entry' THEN
  act=NEW.session_id; person=NEW.account_id; eligible=NEW.status='admitted';
  SELECT workspace_id INTO space FROM live_session WHERE id=act AND settings->>'source' IS DISTINCT FROM 'manual';
 ELSE
  act=NEW.session_id; person=NEW.account_id; eligible=NEW.status IN ('confirmed','in_progress','completed','voted');
  SELECT workspace_id INTO space FROM activity_session WHERE id=act;
 END IF;
 IF eligible AND person IS NOT NULL AND space IS NOT NULL AND EXISTS(SELECT 1 FROM workspace WHERE id=space AND owner_id<>person) THEN
 INSERT INTO product_event(name,actor,workspace_id,activity_id,source_id) VALUES('participation.confirmed',person,space,act,act||':'||person) ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER business_campaign_entry AFTER INSERT ON entry FOR EACH ROW EXECUTE FUNCTION business_project_participation();
CREATE TRIGGER business_live_entry AFTER INSERT OR UPDATE OF status,account_id ON live_entry FOR EACH ROW EXECUTE FUNCTION business_project_participation();
CREATE TRIGGER business_activity_entry AFTER INSERT OR UPDATE OF status ON activity_entry FOR EACH ROW EXECUTE FUNCTION business_project_participation();
-- Existing records retain known entry times. New confirmations use the server decision time.
CREATE VIEW business_confirmed AS
 SELECT i.viewer,i.creator,i.workspace_id,i.activity_id,coalesce(e.created,i.created) AS created,i.kind
 FROM business_interaction i LEFT JOIN product_event e
 ON e.name='participation.confirmed' AND e.source_id=i.activity_id||':'||i.viewer;
CREATE TABLE acquisition_touch (
 account_id text PRIMARY KEY REFERENCES account ON DELETE CASCADE, first_touch jsonb NOT NULL,
 last_touch jsonb NOT NULL,consent_version int NOT NULL DEFAULT 1
);
ALTER TABLE referral_link ADD COLUMN visits int NOT NULL DEFAULT 0;
ALTER TABLE sandbox_subscription ADD COLUMN monthly_cents int NOT NULL CHECK(monthly_cents>0),ADD COLUMN currency text NOT NULL,ADD COLUMN plan_version int NOT NULL;
CREATE TABLE sandbox_invoice (
 event_id uuid PRIMARY KEY REFERENCES sandbox_payment_event ON DELETE CASCADE,
 monthly_cents int NOT NULL CHECK(monthly_cents>0),currency text NOT NULL,period_start timestamptz NOT NULL,period_end timestamptz NOT NULL
);
ALTER TABLE support_ticket ADD COLUMN priority text NOT NULL DEFAULT 'normal' CHECK(priority IN ('low','normal','high'));
ALTER TABLE support_reply ADD COLUMN from_user boolean NOT NULL DEFAULT false;
