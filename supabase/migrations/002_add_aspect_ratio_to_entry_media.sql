-- Add aspect_ratio to entry_media so the feed can render each photo at its
-- natural orientation (landscape wide, portrait tall) without async detection.
-- Nullable: only populated for photo/video entries. Audio rows leave it null.
ALTER TABLE entry_media ADD COLUMN aspect_ratio float;
