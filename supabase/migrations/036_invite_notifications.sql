-- 036_invite_notifications.sql
-- In-app notifications for connection and co-author invitations.
-- When an invitation is sent to an email that already has an account,
-- a notification row is created for the recipient. The recipient can
-- then accept or decline directly from the app.

-- ── 1. Add invitation_id to notifications ───────────────────────────────────
-- ON DELETE CASCADE: declining an invite (deleting the row) auto-removes the notification.
ALTER TABLE notifications
  ADD COLUMN IF NOT EXISTS invitation_id uuid REFERENCES invitations(id) ON DELETE CASCADE;

CREATE INDEX IF NOT EXISTS notifications_invitation_id_idx ON notifications (invitation_id);

-- ── 2. Recipients can read their own pending invitations ─────────────────────
DROP POLICY IF EXISTS "Invitees can view their invitations" ON invitations;
CREATE POLICY "Invitees can view their invitations" ON invitations FOR SELECT
  USING (email = auth.email() AND accepted_at IS NULL AND expires_at > now());

-- ── 3. Recipients can decline (delete) their invitations ─────────────────────
DROP POLICY IF EXISTS "Invitees can decline their invitations" ON invitations;
CREATE POLICY "Invitees can decline their invitations" ON invitations FOR DELETE
  USING (email = auth.email() AND accepted_at IS NULL);

-- ── 4. Trigger: notify existing users when they receive an invitation ─────────
CREATE OR REPLACE FUNCTION create_invitation_notification()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, auth AS $$
DECLARE
  v_recipient_id uuid;
BEGIN
  -- Skip link-only invites (no email)
  IF NEW.email IS NULL THEN RETURN NEW; END IF;

  -- Only notify if the recipient already has an account
  SELECT id INTO v_recipient_id FROM auth.users WHERE email = NEW.email;
  IF v_recipient_id IS NULL THEN RETURN NEW; END IF;

  -- Don't notify if inviting yourself
  IF v_recipient_id = NEW.invited_by THEN RETURN NEW; END IF;

  INSERT INTO notifications (user_id, actor_id, type, invitation_id, journal_type)
  VALUES (
    v_recipient_id,
    NEW.invited_by,
    CASE WHEN NEW.role = 'co_author' THEN 'invite_co_author' ELSE 'invite_connection' END,
    NEW.id,
    'personal'
  );

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_invitation_insert ON invitations;
CREATE TRIGGER on_invitation_insert
  AFTER INSERT ON invitations
  FOR EACH ROW EXECUTE FUNCTION create_invitation_notification();
