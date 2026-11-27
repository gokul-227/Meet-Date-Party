-- Cross-domain identity links are explicit. Email equality never grants access.
CREATE TABLE IF NOT EXISTS identity_links (
  fo_user_id text PRIMARY KEY,
  dating_user_id uuid UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  legacy_linked boolean NOT NULL DEFAULT false,
  linked_at timestamptz NOT NULL DEFAULT now()
);
