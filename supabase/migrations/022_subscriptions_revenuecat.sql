-- Add RevenueCat columns to subscriptions table and update media trigger
-- to enforce separate photo (max 5) and video (max 2) limits for Plus users.

-- ── subscriptions table ──────────────────────────────────────────────────────
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS rc_app_user_id text UNIQUE;
ALTER TABLE subscriptions ADD COLUMN IF NOT EXISTS trial_ends_at  timestamptz;

-- ── check_media_limit: separate photo and video counts ───────────────────────
-- Replaces migrations 020's combined photo+video check.
-- Free:  max 1 photo, 0 videos
-- Plus:  max 5 photos, max 2 videos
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
    max_photos := CASE WHEN author_tier IN ('plus', 'family') THEN 5 ELSE 1 END;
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
