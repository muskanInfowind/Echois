-- Move shared journals from Family-only to Plus tier.
-- Removes the 3-journal cap, removes the 5-member cap,
-- adds a 1-shared-journal limit for free users,
-- and updates the RLS insert policy on journals.

-- ── 1. check_shared_journal_limit ────────────────────────────────────────────
-- Was: family only, max 3 journals.
-- Now: plus or family, unlimited journals.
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

  IF owner_tier NOT IN ('plus', 'family') OR owner_status != 'active' THEN
    RAISE EXCEPTION 'Shared journals require an active Plus subscription';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 2. check_journal_member_limit ────────────────────────────────────────────
-- Was: max 5 members per shared journal.
-- Now: no cap (unlimited co-authors on Plus).
CREATE OR REPLACE FUNCTION check_journal_member_limit()
RETURNS TRIGGER AS $$
BEGIN
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 3. check_free_journal_membership_limit ───────────────────────────────────
-- NEW: free users may only be a member of 1 shared journal at a time.
CREATE OR REPLACE FUNCTION check_free_journal_membership_limit()
RETURNS TRIGGER AS $$
DECLARE
  member_tier  text;
  journal_type text;
  joined_count integer;
BEGIN
  SELECT j.type INTO journal_type
  FROM journals j WHERE j.id = NEW.journal_id;

  IF journal_type != 'shared' THEN RETURN NEW; END IF;

  SELECT s.tier INTO member_tier
  FROM subscriptions s WHERE s.user_id = NEW.user_id;

  IF member_tier != 'free' THEN RETURN NEW; END IF;

  SELECT COUNT(*) INTO joined_count
  FROM journal_members jm
  JOIN journals j ON j.id = jm.journal_id
  WHERE jm.user_id = NEW.user_id AND j.type = 'shared';

  IF joined_count >= 1 THEN
    RAISE EXCEPTION 'Free plan allows joining 1 shared journal. Upgrade to Plus for unlimited.';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_free_journal_membership_limit
  BEFORE INSERT ON journal_members
  FOR EACH ROW EXECUTE FUNCTION check_free_journal_membership_limit();

-- ── 4. RLS policy: users can create journals ─────────────────────────────────
-- Was: tier = 'family'. Now: tier IN ('plus', 'family').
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
          AND s.tier IN ('plus', 'family')
          AND s.status = 'active'
      )
    )
  );
