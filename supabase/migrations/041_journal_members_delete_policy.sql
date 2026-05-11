-- Allow journal owners to remove non-owner members (co-authors, connections).
CREATE POLICY "Owners can remove members"
  ON journal_members FOR DELETE
  USING (
    auth.uid() IN (
      SELECT user_id FROM journal_members jm
      WHERE jm.journal_id = journal_members.journal_id
        AND jm.role = 'owner'
    )
    AND role <> 'owner'
  );

-- Allow members to remove themselves from a journal (needed for bidirectional
-- connection removal — Paola must be able to delete her own row from Beth's journal).
CREATE POLICY "Members can remove themselves"
  ON journal_members FOR DELETE
  USING (
    user_id = auth.uid()
    AND role <> 'owner'
  );
