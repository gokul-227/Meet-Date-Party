-- Phase 9: relationship intentions, inclusive identity, prompts, message-first,
-- lazy 72h match expiry, prompt/photo likes, report categories, photo verification.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS intention text CHECK (intention IS NULL OR intention IN ('long_term','long_term_open_short','short_term_fun','new_friends','figuring_it_out','event_companion')),
  ADD COLUMN IF NOT EXISTS gender_identity text CHECK (gender_identity IS NULL OR length(gender_identity) <= 40),
  ADD COLUMN IF NOT EXISTS pronouns text CHECK (pronouns IS NULL OR length(pronouns) <= 30),
  ADD COLUMN IF NOT EXISTS orientation text CHECK (orientation IS NULL OR length(orientation) <= 40),
  ADD COLUMN IF NOT EXISTS orientation_visible boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS prompts jsonb NOT NULL DEFAULT '[]',
  ADD COLUMN IF NOT EXISTS message_first boolean NOT NULL DEFAULT false;
ALTER TABLE discovery_preferences
  ADD COLUMN IF NOT EXISTS intentions text[] NOT NULL DEFAULT '{}',
  ADD COLUMN IF NOT EXISTS only_matching_intentions boolean NOT NULL DEFAULT false;
-- Existing matches keep expires_at NULL (never expire); new matches get 72h.
ALTER TABLE matches
  ADD COLUMN IF NOT EXISTS expires_at timestamptz,
  ADD COLUMN IF NOT EXISTS extended boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS first_liker uuid REFERENCES users ON DELETE SET NULL;
ALTER TABLE matches ALTER COLUMN expires_at SET DEFAULT now() + interval '72 hours';
ALTER TABLE likes
  ADD COLUMN IF NOT EXISTS target_kind text CHECK (target_kind IS NULL OR target_kind IN ('prompt','photo')),
  ADD COLUMN IF NOT EXISTS target_ref text CHECK (target_ref IS NULL OR length(target_ref) <= 60),
  ADD COLUMN IF NOT EXISTS comment text CHECK (comment IS NULL OR length(comment) BETWEEN 1 AND 300);
ALTER TABLE reports ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'other';
ALTER TABLE verification_records
  ADD COLUMN IF NOT EXISTS photo_id uuid REFERENCES profile_photos ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_by uuid REFERENCES users ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS reviewed_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS verification_one_pending ON verification_records(user_id,kind) WHERE status='pending';
