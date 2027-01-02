-- A dating profile starts with the first name only. Profiles nobody has edited yet still hold the full account
-- name, so shorten those the same way. Names a member has already passed in the set-up are their own choice: kept.
-- Rollback: none needed (the member can type any name in the set-up).
SET LOCAL lock_timeout = '1s';
UPDATE profiles SET name = left(split_part(regexp_replace(btrim(name), '\s+', ' ', 'g'), ' ', 1), 60)
WHERE onboarding_step = 0 AND NOT complete AND btrim(name) ~ '\s';
