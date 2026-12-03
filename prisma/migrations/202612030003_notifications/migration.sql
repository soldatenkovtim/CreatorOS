CREATE TABLE push_device (
 id text PRIMARY KEY, account_id text NOT NULL REFERENCES account ON DELETE CASCADE,
 secret text NOT NULL, lang text NOT NULL, reward boolean NOT NULL, queue boolean NOT NULL,
 expires timestamptz, created timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX push_device_owner ON push_device(account_id);
CREATE TABLE push_delivery (
 device text REFERENCES push_device ON DELETE CASCADE, event text NOT NULL, kind text NOT NULL,
 href text NOT NULL, attempts integer NOT NULL DEFAULT 0, ready timestamptz NOT NULL DEFAULT now(),
 expires timestamptz NOT NULL, state text NOT NULL DEFAULT 'pending', PRIMARY KEY(device,event)
);
CREATE INDEX push_due ON push_delivery(ready) WHERE state='pending';
CREATE FUNCTION push_prize() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.awarded IS NOT NULL AND NEW.account_id IS NOT NULL AND OLD.awarded IS NULL THEN
 INSERT INTO push_delivery(device,event,kind,href,expires) SELECT id,NEW.id,'reward','/viewer/inventory',now()+interval '1 day' FROM push_device WHERE account_id=NEW.account_id AND reward ON CONFLICT DO NOTHING;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER push_prize AFTER UPDATE OF awarded ON prize FOR EACH ROW EXECUTE FUNCTION push_prize();
CREATE FUNCTION push_queue_call() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='called' AND OLD.status<>'called' THEN
 INSERT INTO push_delivery(device,event,kind,href,expires) SELECT id,NEW.id||':'||NEW.deadline::text,'queue','/a/'||NEW.session_id,NEW.deadline FROM push_device WHERE account_id=NEW.account_id AND queue AND NEW.deadline IS NOT NULL ON CONFLICT DO NOTHING;
 END IF; RETURN NEW;
END $$;
CREATE TRIGGER push_queue_call AFTER UPDATE OF status ON activity_entry FOR EACH ROW EXECUTE FUNCTION push_queue_call();
CREATE TABLE email_delivery (
 id text PRIMARY KEY,account_id text REFERENCES account ON DELETE CASCADE,
 template text NOT NULL, version int NOT NULL DEFAULT 1,lang text NOT NULL,
 created timestamptz NOT NULL DEFAULT now(),state text NOT NULL DEFAULT 'pending',
 attempts int NOT NULL DEFAULT 0,ready timestamptz NOT NULL DEFAULT now(),provider_id text
);
CREATE INDEX email_delivery_due ON email_delivery(ready) WHERE state='pending';
