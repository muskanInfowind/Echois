-- 014_shelf_rls_plus_only.sql
-- Restrict Shelf (quarters) reads to Plus/Family subscribers.
-- Previously any journal member could query quarters directly via the API,
-- bypassing the frontend tier gate. This replaces that policy with one
-- that enforces the subscription check at the database level.

-- Drop the permissive SELECT policy
DROP POLICY IF EXISTS "Journal members can view quarters" ON quarters;

-- Replace with Plus/Family-gated policy
CREATE POLICY "Plus members can view quarters" ON quarters FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM journal_members jm
      JOIN subscriptions s ON s.user_id = jm.user_id
      WHERE jm.journal_id = quarters.journal_id
        AND jm.user_id = auth.uid()
        AND s.tier IN ('plus', 'family')
        AND s.status = 'active'
    )
  );
