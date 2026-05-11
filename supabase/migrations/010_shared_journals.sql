-- ============================================================
-- Echois — Shared Journals
-- Adds first-class named shared journals (Family tier).
--
-- Model:
--   journals.type = 'personal'  — auto-created at signup, one per user
--   journals.type = 'shared'    — named group journals (Family only, max 3 owned)
--
--   entries.journal_id          — always the author's personal journal
--   journal_entries             — junction: entry cross-posted to a shared journal
--
-- sharing_scope is unchanged and still drives the social/extended feed.
-- "My journal" feed = my entries NOT in any journal_entries row.
-- "Our journal" feed = entries in journal_entries for a given shared journal.
--
-- Member cap: max 5 members per shared journal (includes the owner).
-- ============================================================


-- ── 1. Add type to journals ──────────────────────────────────────────────────
ALTER TABLE journals
  ADD COLUMN IF NOT EXISTS type text NOT NULL DEFAULT 'personal'
  CHECK (type IN ('personal', 'shared'));


-- ── 2. journal_entries junction table ───────────────────────────────────────
CREATE TABLE journal_entries (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  entry_id   uuid NOT NULL REFERENCES entries(id)  ON DELETE CASCADE,
  added_at   timestamptz DEFAULT now(),
  UNIQUE (journal_id, entry_id)
);

ALTER TABLE journal_entries ENABLE ROW LEVEL SECURITY;

-- Accepted members of the shared journal can see which entries are in it
CREATE POLICY "Journal members can view journal_entries"
  ON journal_entries FOR SELECT
  USING (
    EXISTS (
      SELECT 1 FROM journal_members jm
      WHERE jm.journal_id = journal_entries.journal_id
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );

-- Accepted owners and co-authors can add entries
CREATE POLICY "Owners and co-authors can insert journal_entries"
  ON journal_entries FOR INSERT
  WITH CHECK (
    EXISTS (
      SELECT 1 FROM journal_members jm
      WHERE jm.journal_id = journal_entries.journal_id
        AND jm.user_id = auth.uid()
        AND jm.role IN ('owner', 'co_author')
        AND jm.accepted_at IS NOT NULL
    )
  );

-- Accepted owners and co-authors can remove entries
CREATE POLICY "Owners and co-authors can delete journal_entries"
  ON journal_entries FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM journal_members jm
      WHERE jm.journal_id = journal_entries.journal_id
        AND jm.user_id = auth.uid()
        AND jm.role IN ('owner', 'co_author')
        AND jm.accepted_at IS NOT NULL
    )
  );


-- ── 3. Trigger: max 3 owned shared journals per active Family user ────────────
-- Uses FOR UPDATE on the subscription row to serialize concurrent inserts.
CREATE OR REPLACE FUNCTION check_shared_journal_limit()
RETURNS TRIGGER AS $$
DECLARE
  owner_tier    text;
  owner_status  text;
  journal_count integer;
BEGIN
  IF NEW.type != 'shared' THEN
    RETURN NEW;
  END IF;

  -- Lock subscription row to prevent race conditions on concurrent inserts
  SELECT s.tier, s.status INTO owner_tier, owner_status
  FROM subscriptions s
  WHERE s.user_id = NEW.owner_id
  FOR UPDATE;

  IF owner_tier != 'family' OR owner_status != 'active' THEN
    RAISE EXCEPTION 'Shared journals require an active Family subscription';
  END IF;

  SELECT COUNT(*) INTO journal_count
  FROM journals
  WHERE owner_id = NEW.owner_id AND type = 'shared';

  IF journal_count >= 3 THEN
    RAISE EXCEPTION 'Family plan allows a maximum of 3 shared journals';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_shared_journal_limit
  BEFORE INSERT OR UPDATE ON journals
  FOR EACH ROW EXECUTE FUNCTION check_shared_journal_limit();


-- ── 4. Trigger: max 5 members per shared journal ─────────────────────────────
-- Uses FOR UPDATE on the journal row to serialize concurrent member inserts.
CREATE OR REPLACE FUNCTION check_journal_member_limit()
RETURNS TRIGGER AS $$
DECLARE
  journal_type text;
  member_count integer;
BEGIN
  -- Lock journal row to prevent race conditions on concurrent inserts
  SELECT j.type INTO journal_type
  FROM journals j
  WHERE j.id = NEW.journal_id
  FOR UPDATE;

  IF journal_type != 'shared' THEN
    RETURN NEW;
  END IF;

  SELECT COUNT(*) INTO member_count
  FROM journal_members
  WHERE journal_id = NEW.journal_id;

  -- Cap is 5 total members (owner + up to 4 others)
  IF member_count >= 5 THEN
    RAISE EXCEPTION 'Shared journals allow a maximum of 5 members (including the owner)';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_journal_member_limit
  BEFORE INSERT ON journal_members
  FOR EACH ROW EXECUTE FUNCTION check_journal_member_limit();


-- ── 5. Fix journals RLS ───────────────────────────────────────────────────────

-- SELECT: owner + accepted members of shared journals
DROP POLICY IF EXISTS "Journal members can read" ON journals;

CREATE POLICY "Journal members can read"
  ON journals FOR SELECT
  USING (
    owner_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM journal_members jm
      WHERE jm.journal_id = journals.id
        AND jm.user_id = auth.uid()
        AND jm.accepted_at IS NOT NULL
    )
  );

-- INSERT: users can always create their personal journal;
--         shared journals require active Family subscription
CREATE POLICY "Users can create journals"
  ON journals FOR INSERT
  WITH CHECK (
    owner_id = auth.uid()
    AND (
      type = 'personal'
      OR EXISTS (
        SELECT 1 FROM subscriptions s
        WHERE s.user_id = auth.uid()
          AND s.tier = 'family'
          AND s.status = 'active'
      )
    )
  );

-- DELETE: owners can delete their own shared journals (not personal)
CREATE POLICY "Owners can delete shared journals"
  ON journals FOR DELETE
  USING (owner_id = auth.uid() AND type = 'shared');
