CREATE TABLE activity_announcement (
 workspace_id text PRIMARY KEY REFERENCES workspace ON DELETE CASCADE,id text NOT NULL UNIQUE,
 body text NOT NULL CHECK(char_length(body) BETWEEN 1 AND 280),ends timestamptz
);
