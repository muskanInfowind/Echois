-- Allow journal owners and co-authors to cancel (delete) invitations they sent
CREATE POLICY "Journal members can cancel invitations" ON invitations FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM journal_members
      WHERE journal_members.journal_id = invitations.journal_id
        AND journal_members.user_id = auth.uid()
        AND journal_members.role IN ('owner', 'co_author')
    )
  );
