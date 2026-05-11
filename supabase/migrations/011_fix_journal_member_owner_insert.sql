-- ============================================================
-- Fix: allow journal owner to insert themselves as the first member
--
-- The existing "Owners and co-authors can insert members" policy requires
-- the inserting user to already be a member of the journal. This works for
-- personal journals (owner added via trigger at signup), but breaks for
-- new shared journals where the owner row is inserted after journal creation.
--
-- This policy allows a user to insert themselves as owner of a journal
-- they own, bypassing the chicken-and-egg recursion.
-- ============================================================

CREATE POLICY "Journal owner can add themselves as first member"
  ON journal_members FOR INSERT
  WITH CHECK (
    user_id = auth.uid()
    AND role = 'owner'
    AND EXISTS (
      SELECT 1 FROM journals j
      WHERE j.id = journal_members.journal_id
        AND j.owner_id = auth.uid()
    )
  );
