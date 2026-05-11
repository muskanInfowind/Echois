-- Allow owners and co-authors to see all member rows for their journal.
--
-- The existing "Members can view membership" policy only lets a user see
-- their own row (user_id = auth.uid()). This means journal owners cannot
-- read their connections or co-authors from the app — the profile and
-- members screens show an empty list.
--
-- This policy adds a second SELECT rule so that anyone who is an owner
-- or co-author of a journal can see every member row for that journal.
CREATE POLICY "Owners and co-authors can view all journal members"
  ON journal_members FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM journal_members jm
      WHERE jm.journal_id = journal_members.journal_id
        AND jm.user_id = auth.uid()
        AND jm.role IN ('owner', 'co_author')
    )
  );
