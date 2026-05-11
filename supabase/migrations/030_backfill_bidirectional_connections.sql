-- Backfill bidirectional connections for already-accepted connection invitations.
--
-- Before this fix, accepting a connection invite only added the accepter to the
-- inviter's journal. The inviter was never added to the accepter's journal, so
-- sharing was one-directional. This backfill creates the missing inverse rows.

INSERT INTO journal_members (journal_id, user_id, role, invited_by, accepted_at, created_at)
SELECT
  j.id          AS journal_id,   -- accepter's personal journal
  jm.invited_by AS user_id,      -- the original inviter
  'connection'  AS role,
  jm.user_id    AS invited_by,   -- accepter is now the one "inviting" them back
  jm.accepted_at,
  now()
FROM journal_members jm
-- Find the accepter's personal journal
JOIN journals j ON j.owner_id = jm.user_id AND j.type = 'personal'
WHERE jm.role = 'connection'
  AND jm.accepted_at IS NOT NULL
  AND jm.invited_by IS NOT NULL
  -- Only insert if the inverse row doesn't already exist
  AND NOT EXISTS (
    SELECT 1 FROM journal_members existing
    WHERE existing.journal_id = j.id
      AND existing.user_id = jm.invited_by
  );
