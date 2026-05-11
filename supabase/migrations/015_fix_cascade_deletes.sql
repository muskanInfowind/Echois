-- Fix missing ON DELETE CASCADE on entries.author_id and journal_members.invited_by.
-- Without this, deleting a user from the Supabase dashboard (or via auth admin API)
-- fails with "Database error deleting user" because entries still reference the profile.

-- entries.author_id → profiles(id): add CASCADE so user entries are deleted with the account
ALTER TABLE entries
  DROP CONSTRAINT IF EXISTS entries_author_id_fkey,
  ADD CONSTRAINT entries_author_id_fkey
    FOREIGN KEY (author_id) REFERENCES profiles(id) ON DELETE CASCADE;

-- journal_members.invited_by → profiles(id): set null when the inviting user is deleted
ALTER TABLE journal_members
  DROP CONSTRAINT IF EXISTS journal_members_invited_by_fkey,
  ADD CONSTRAINT journal_members_invited_by_fkey
    FOREIGN KEY (invited_by) REFERENCES profiles(id) ON DELETE SET NULL;
