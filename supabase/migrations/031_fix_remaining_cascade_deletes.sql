-- Fix the two remaining foreign keys that block user deletion from the dashboard.
--
-- comments.author_id and invitations.invited_by both reference profiles(id)
-- without an ON DELETE action, causing "Database error deleting user".
-- 015_fix_cascade_deletes.sql fixed entries.author_id and journal_members.invited_by
-- but missed these two.

-- comments.author_id → cascade: delete the comment when its author is deleted
ALTER TABLE comments
  DROP CONSTRAINT IF EXISTS comments_author_id_fkey,
  ADD CONSTRAINT comments_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- invitations.invited_by → cascade: delete outstanding invitations when inviter is deleted
ALTER TABLE invitations
  DROP CONSTRAINT IF EXISTS invitations_invited_by_fkey,
  ADD CONSTRAINT invitations_invited_by_fkey
    FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE CASCADE;
