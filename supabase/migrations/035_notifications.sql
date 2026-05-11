-- Notifications: in-app log of comments on the user's entries

CREATE TABLE notifications (
  id           uuid        PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid        NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  actor_id     uuid        REFERENCES profiles(id) ON DELETE SET NULL,
  type         text        NOT NULL DEFAULT 'comment',
  entry_id     uuid        REFERENCES entries(id) ON DELETE CASCADE,
  comment_id   uuid        REFERENCES comments(id) ON DELETE CASCADE,
  journal_type text        NOT NULL DEFAULT 'personal',
  is_read      boolean     NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own notifications" ON notifications;
CREATE POLICY "Users can view own notifications"
  ON notifications FOR SELECT
  USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can mark own notifications read" ON notifications;
CREATE POLICY "Users can mark own notifications read"
  ON notifications FOR UPDATE
  USING (user_id = auth.uid())
  WITH CHECK (user_id = auth.uid());

-- preference column (default on)
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS notify_comments boolean NOT NULL DEFAULT true;

-- trigger function: insert notification row when a comment is created
CREATE OR REPLACE FUNCTION create_comment_notification()
RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER AS $$
DECLARE
  v_entry_author uuid;
  v_jtype        text;
BEGIN
  -- find the entry's author and whether it lives in a personal or shared journal
  SELECT e.author_id,
         CASE WHEN e.is_shared THEN 'shared' ELSE 'personal' END
    INTO v_entry_author, v_jtype
    FROM entries e
   WHERE e.id = NEW.entry_id;

  -- no notification if commenter is the entry author
  IF NEW.author_id = v_entry_author THEN RETURN NEW; END IF;

  -- no notification if author has opted out
  IF EXISTS (
    SELECT 1 FROM profiles WHERE id = v_entry_author AND notify_comments = false
  ) THEN RETURN NEW; END IF;

  INSERT INTO notifications (user_id, actor_id, type, entry_id, comment_id, journal_type)
  VALUES (v_entry_author, NEW.author_id, 'comment', NEW.entry_id, NEW.id, v_jtype);

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_comment_insert ON comments;
CREATE TRIGGER on_comment_insert
  AFTER INSERT ON comments
  FOR EACH ROW EXECUTE FUNCTION create_comment_notification();
