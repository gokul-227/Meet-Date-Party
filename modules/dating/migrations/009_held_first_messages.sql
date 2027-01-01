-- First messages held by the word filter until staff release or discard them (the row is deleted on decision).
-- New table only: no lock on existing tables, and older code ignores it. Reverse: DROP TABLE held_messages;
CREATE TABLE IF NOT EXISTS held_messages(
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id uuid NOT NULL REFERENCES conversations ON DELETE CASCADE,
  sender_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  body text NOT NULL CHECK(length(body) BETWEEN 1 AND 2000),
  client_id uuid NOT NULL,
  terms text[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(sender_id, client_id)
);
CREATE INDEX IF NOT EXISTS held_messages_created ON held_messages(created_at);
