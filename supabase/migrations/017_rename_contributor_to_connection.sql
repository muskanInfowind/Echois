-- Rename the 'contributor' role value to 'connection' throughout the DB.
-- IMPORTANT: Drop constraints BEFORE updating rows, then recreate with new value.

-- 1. Drop existing CHECK constraints first (so the UPDATE is not rejected)
ALTER TABLE journal_members DROP CONSTRAINT IF EXISTS journal_members_role_check;
ALTER TABLE invitations DROP CONSTRAINT IF EXISTS invitations_role_check;

-- 2. Update existing rows
UPDATE journal_members SET role = 'connection' WHERE role = 'contributor';
UPDATE invitations SET role = 'connection' WHERE role = 'contributor';

-- 3. Recreate CHECK constraints with new value
ALTER TABLE journal_members
  ADD CONSTRAINT journal_members_role_check
    CHECK (role IN ('owner', 'co_author', 'connection'));

ALTER TABLE invitations
  ADD CONSTRAINT invitations_role_check
    CHECK (role IN ('co_author', 'connection'));

-- 4. Rename RLS policy that referenced the old term
DROP POLICY IF EXISTS "Contributors can view shared entries" ON entries;
CREATE POLICY "Connections can view shared entries" ON entries
  FOR SELECT USING (
    is_shared = true AND EXISTS (
      SELECT 1 FROM journal_members
      WHERE journal_id = entries.journal_id
        AND user_id = auth.uid()
    )
  );
