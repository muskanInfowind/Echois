-- Migration 028 caused infinite recursion: a SELECT policy on journal_members
-- that queries journal_members in its USING clause loops forever in Postgres.
--
-- Fix: drop the bad policy, then use a SECURITY DEFINER function which runs
-- as the DB owner (bypassing RLS), breaking the recursion.

DROP POLICY IF EXISTS "Owners and co-authors can view all journal members" ON journal_members;

CREATE OR REPLACE FUNCTION is_journal_owner_or_coauthor(p_journal_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM journal_members
    WHERE journal_id = p_journal_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'co_author')
  );
$$;

CREATE POLICY "Owners and co-authors can view all journal members"
  ON journal_members FOR SELECT
  USING (is_journal_owner_or_coauthor(journal_id));
