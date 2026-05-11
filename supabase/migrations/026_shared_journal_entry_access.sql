-- Allow shared journal members to read entries cross-posted to that journal.
--
-- The existing "Authors and co-authors can manage entries" policy checks
-- journal_members against entries.journal_id (the author's personal journal).
-- That means members of a shared journal cannot read entries written by other
-- members, because those entries belong to a different personal journal.
--
-- These three policies grant read access via the journal_entries junction table:
-- if the entry was cross-posted to a shared journal you belong to, you can read it.

-- entries
CREATE POLICY "Shared journal members can view cross-posted entries"
  ON entries FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM journal_entries je
      JOIN journal_members jm ON jm.journal_id = je.journal_id
      WHERE je.entry_id = entries.id
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );

-- entry_media
CREATE POLICY "Shared journal members can view cross-posted entry media"
  ON entry_media FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM journal_entries je
      JOIN journal_members jm ON jm.journal_id = je.journal_id
      WHERE je.entry_id = entry_media.entry_id
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );

-- entry_tags
CREATE POLICY "Shared journal members can view cross-posted entry tags"
  ON entry_tags FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM journal_entries je
      JOIN journal_members jm ON jm.journal_id = je.journal_id
      WHERE je.entry_id = entry_tags.entry_id
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );
