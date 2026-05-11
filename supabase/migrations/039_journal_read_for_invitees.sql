-- Allow pending invitees to read the journal they've been invited to.
-- Without this, the journals join on invitations/notifications returns null
-- because the invitee is not yet a journal_member and existing SELECT policies
-- only allow members to read.
CREATE POLICY "Invitees can read journal they are invited to"
ON journals FOR SELECT
USING (
  EXISTS (
    SELECT 1 FROM invitations
    WHERE invitations.journal_id = journals.id
      AND invitations.email = auth.email()
      AND invitations.accepted_at IS NULL
      AND invitations.expires_at > now()
  )
);
