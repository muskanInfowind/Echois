-- Allow users on a 'trialing' Plus subscription to create shared journals
-- This updates both the RLS policy and the trigger constraint that enforce the limits.

-- 1. Update the RLS policy on journals
DROP POLICY IF EXISTS "Users can create journals" ON journals;
CREATE POLICY "Users can create journals"
  ON journals FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND (
      type = 'personal'
      OR EXISTS (
        SELECT 1 FROM subscriptions s
        WHERE s.user_id = auth.uid()
          AND s.tier = 'plus'
          AND s.status IN ('active', 'trialing')
      )
    )
  );

-- 2. Update the trigger check check_shared_journal_limit
CREATE OR REPLACE FUNCTION check_shared_journal_limit()
RETURNS TRIGGER AS $$
DECLARE
  owner_tier   text;
  owner_status text;
BEGIN
  IF NEW.type != 'shared' THEN RETURN NEW; END IF;

  SELECT s.tier, s.status INTO owner_tier, owner_status
  FROM subscriptions s
  WHERE s.user_id = NEW.owner_id
  FOR UPDATE;

  IF owner_tier != 'plus' OR owner_status NOT IN ('active', 'trialing') THEN
    RAISE EXCEPTION 'Shared journals require an active or trialing Plus subscription';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- 3. Update the shelf quarters RLS policy
DROP POLICY IF EXISTS "Plus members can view quarters" ON quarters;
CREATE POLICY "Plus members can view quarters" ON quarters FOR SELECT
  USING (
    EXISTS (
      SELECT 1
      FROM journal_members jm
      JOIN subscriptions s ON s.user_id = jm.user_id
      WHERE jm.journal_id = quarters.journal_id
        AND jm.user_id = auth.uid()
        AND s.tier = 'plus'
        AND s.status IN ('active', 'trialing')
    )
  );
