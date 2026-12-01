CREATE TABLE live_session (
 id text PRIMARY KEY, workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,
 title text NOT NULL, status text NOT NULL CHECK(status IN ('open','closed','drawing','ended','cancelled')),
 settings jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now(), ends timestamptz
);
CREATE INDEX live_session_workspace ON live_session(workspace_id,created DESC);
CREATE UNIQUE INDEX live_chat_open_keyword ON live_session(workspace_id, lower(settings->>'keyword')) WHERE status='open' AND settings->>'source'='chat';
CREATE TABLE live_entry (
 id text PRIMARY KEY,session_id text NOT NULL REFERENCES live_session ON DELETE CASCADE, identity_key text NOT NULL,
 account_id text REFERENCES account ON DELETE SET NULL,name text NOT NULL,status text NOT NULL CHECK(status IN ('admitted','review','rejected')),
 reason text NOT NULL DEFAULT '',created timestamptz NOT NULL DEFAULT now(), UNIQUE(session_id,identity_key)
);
CREATE INDEX live_entry_recent ON live_entry(identity_key,created DESC);
CREATE TABLE live_result (
 id text PRIMARY KEY,session_id text NOT NULL REFERENCES live_session ON DELETE CASCADE,entry_id text NOT NULL REFERENCES live_entry ON DELETE CASCADE,
 slot integer NOT NULL CHECK(slot>0),created timestamptz NOT NULL DEFAULT now(), reveal_at timestamptz NOT NULL,expires timestamptz,
 status text NOT NULL CHECK(status IN ('pending','confirmed','replaced')),UNIQUE(session_id,entry_id)
);
CREATE UNIQUE INDEX live_current_slot ON live_result(session_id,slot) WHERE status<>'replaced';
CREATE TABLE live_preset (
 id text PRIMARY KEY,workspace_id text NOT NULL REFERENCES workspace ON DELETE CASCADE,name text NOT NULL,settings jsonb NOT NULL,UNIQUE(workspace_id,name)
);
CREATE TABLE live_request (
 account_id text REFERENCES account ON DELETE CASCADE, operation text NOT NULL, request_id text NOT NULL, response_id text NOT NULL,
 PRIMARY KEY(account_id,operation,request_id)
);
CREATE TABLE live_chat_receipt (
 workspace_id text REFERENCES workspace ON DELETE CASCADE,event_id text NOT NULL,created timestamptz NOT NULL DEFAULT now(),PRIMARY KEY(workspace_id,event_id)
);
