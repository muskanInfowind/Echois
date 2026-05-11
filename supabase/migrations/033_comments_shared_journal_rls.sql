-- Extend comment visibility and posting to shared journal members.
-- The original policies only check membership in the entry's home journal
-- (the author's personal journal). Co-authors live in a separate shared
-- journal that cross-posts entries via journal_entries — they were never
-- members of the personal journal, so the original policies blocked them.
-- Drop before create to make this migration idempotent.

DROP POLICY IF EXISTS "Shared journal members can view comments" ON comments;
DROP POLICY IF EXISTS "Shared journal members can insert comments" ON comments;

CREATE POLICY "Shared journal members can view comments"
  ON comments FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM entries e
      JOIN journal_entries je ON je.entry_id = e.id
      JOIN journal_members jm ON jm.journal_id = je.journal_id
      WHERE e.id = comments.entry_id
        AND e.is_shared = true
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );

CREATE POLICY "Shared journal members can insert comments"
  ON comments FOR INSERT
  WITH CHECK (
    author_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM entries e
      JOIN journal_entries je ON je.entry_id = e.id
      JOIN journal_members jm ON jm.journal_id = je.journal_id
      WHERE e.id = comments.entry_id
        AND e.is_shared = true
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );
