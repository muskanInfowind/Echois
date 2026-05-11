-- Fix the shared journal comment policies from 033 to include the is_shared guard,
-- consistent with the original "Members can view comments on shared entries" policy.
-- Without this guard, co-authors could read/write comments on entries the owner
-- had not marked as shared.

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
