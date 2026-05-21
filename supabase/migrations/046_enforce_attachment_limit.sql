-- Enforce 4-attachment overall limit and allow up to 2 videos for Plus tier

CREATE OR REPLACE FUNCTION check_media_limit()
RETURNS TRIGGER AS $$
DECLARE
  author_tier    text;
  photo_count    integer;
  video_count    integer;
  total_count    integer;
  max_photos     integer;
BEGIN
  SELECT s.tier INTO author_tier
  FROM entries e
  JOIN subscriptions s ON s.user_id = e.author_id
  WHERE e.id = NEW.entry_id;

  -- Block video/audio for free users
  IF NEW.type = 'video' AND author_tier = 'free' THEN
    RAISE EXCEPTION 'Video uploads require a Plus subscription';
  END IF;

  IF NEW.type = 'audio' AND author_tier = 'free' THEN
    RAISE EXCEPTION 'Voice recordings require a Plus subscription';
  END IF;

  -- Enforce overall cap of 4 attachments (photos, videos, audios) per entry
  SELECT COUNT(*) INTO total_count
  FROM entry_media
  WHERE entry_id = NEW.entry_id;

  IF total_count >= 4 THEN
    RAISE EXCEPTION 'Attachment limit reached: you can upload up to 4 attachments per entry';
  END IF;

  -- Per-entry photo limit
  IF NEW.type = 'photo' THEN
    max_photos := CASE WHEN author_tier = 'plus' THEN 4 ELSE 1 END;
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
