-- Enforce subscription tier restrictions at the DB level.
-- This prevents bypassing app-side gates by calling Supabase directly.
--
-- Rules enforced:
--   entry_media:  free users cannot insert type='video' or type='audio'
--   entry_tags:   free users cannot insert any tag

-- ── entry_media trigger ──────────────────────────────────────────────────────
-- Replaces the existing check_media_limit() in-place (trigger stays intact).
-- Added checks: video blocked for free tier, audio blocked for free tier.
CREATE OR REPLACE FUNCTION check_media_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count integer;
  author_tier   text;
  max_allowed   integer;
BEGIN
  -- Get the author's subscription tier via the entry
  SELECT s.tier INTO author_tier
  FROM entries e
  JOIN subscriptions s ON s.user_id = e.author_id
  WHERE e.id = NEW.entry_id;

  -- Block video for free users
  IF NEW.type = 'video' AND author_tier = 'free' THEN
    RAISE EXCEPTION 'Video uploads require a Plus or Family subscription';
  END IF;

  -- Block audio/voice for free users
  IF NEW.type = 'audio' AND author_tier = 'free' THEN
    RAISE EXCEPTION 'Voice recordings require a Plus or Family subscription';
  END IF;

  -- Enforce per-entry photo/video count limit
  IF NEW.type IN ('photo', 'video') THEN
    max_allowed := CASE WHEN author_tier IN ('plus', 'family') THEN 5 ELSE 1 END;

    SELECT COUNT(*) INTO current_count
    FROM entry_media
    WHERE entry_id = NEW.entry_id AND type IN ('photo', 'video');

    IF current_count >= max_allowed THEN
      RAISE EXCEPTION 'Media limit reached: your plan allows % photo/video per entry', max_allowed;
    END IF;
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- ── entry_tags trigger ───────────────────────────────────────────────────────
CREATE OR REPLACE FUNCTION check_tag_permission()
RETURNS TRIGGER AS $$
DECLARE
  author_tier text;
BEGIN
  SELECT s.tier INTO author_tier
  FROM entries e
  JOIN subscriptions s ON s.user_id = e.author_id
  WHERE e.id = NEW.entry_id;

  IF author_tier = 'free' THEN
    RAISE EXCEPTION 'Tags require a Plus or Family subscription';
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_tag_permission
  BEFORE INSERT ON entry_tags
  FOR EACH ROW EXECUTE FUNCTION check_tag_permission();
