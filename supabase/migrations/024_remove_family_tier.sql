-- Remove 'family' tier — consolidate into 'plus'.
-- All existing family subscribers become plus subscribers.

-- ── 1. Migrate existing family rows ──────────────────────────────────────────
UPDATE subscriptions SET tier = 'plus', updated_at = now() WHERE tier = 'family';

-- ── 2. Update CHECK constraint on subscriptions.tier ─────────────────────────
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_tier_check;
ALTER TABLE subscriptions ADD CONSTRAINT subscriptions_tier_check
  CHECK (tier IN ('free', 'plus'));

-- ── 3. check_shared_journal_limit ────────────────────────────────────────────
-- Was: tier IN ('plus', 'family'). Now: tier = 'plus'.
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

  IF owner_tier != 'plus' OR owner_status != 'active' THEN
    RAISE EXCEPTION 'Shared journals require an active Plus subscription';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 4. RLS policy: users can create journals ──────────────────────────────────
-- Was: tier IN ('plus', 'family'). Now: tier = 'plus'.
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
          AND s.status = 'active'
      )
    )
  );

-- ── 5. check_media_limit ──────────────────────────────────────────────────────
-- Was: author_tier IN ('plus', 'family'). Now: author_tier = 'plus'.
CREATE OR REPLACE FUNCTION check_media_limit()
RETURNS TRIGGER AS $$
DECLARE
  author_tier  text;
  photo_count  integer;
  video_count  integer;
  max_photos   integer;
BEGIN
  SELECT s.tier INTO author_tier
  FROM entries e
  JOIN subscriptions s ON s.user_id = e.author_id
  WHERE e.id = NEW.entry_id;

  -- Block video for free users
  IF NEW.type = 'video' AND author_tier = 'free' THEN
    RAISE EXCEPTION 'Video uploads require a Plus subscription';
  END IF;

  -- Block audio/voice for free users
  IF NEW.type = 'audio' AND author_tier = 'free' THEN
    RAISE EXCEPTION 'Voice recordings require a Plus subscription';
  END IF;

  -- Per-entry photo limit
  IF NEW.type = 'photo' THEN
    max_photos := CASE WHEN author_tier = 'plus' THEN 5 ELSE 1 END;
    SELECT COUNT(*) INTO photo_count
    FROM entry_media WHERE entry_id = NEW.entry_id AND type = 'photo';
    IF photo_count >= max_photos THEN
      RAISE EXCEPTION 'Photo limit reached: your plan allows % photos per entry', max_photos;
    END IF;
  END IF;

  -- Per-entry video limit (Plus: max 2)
  IF NEW.type = 'video' THEN
    SELECT COUNT(*) INTO video_count
    FROM entry_media WHERE entry_id = NEW.entry_id AND type = 'video';
    IF video_count >= 2 THEN
      RAISE EXCEPTION 'Video limit reached: your plan allows 2 videos per entry';
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── 6. Shelf (quarters) RLS policy ───────────────────────────────────────────
-- Was: tier IN ('plus', 'family'). Now: tier = 'plus'.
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
        AND s.status = 'active'
    )
  );
