-- Add AI-generated photo description column to entry_media.
-- Populated asynchronously by the tag-photo Edge Function after photo upload.
-- NULL until the function runs; never sent to client unless photo_analysis_enabled.

ALTER TABLE entry_media
  ADD COLUMN IF NOT EXISTS ai_description text;

-- Add opt-in flag to profiles so users control whether their photos are analyzed.
-- Defaults to false — must be explicitly enabled by the user.
ALTER TABLE profiles
  ADD COLUMN IF NOT EXISTS photo_analysis_enabled boolean NOT NULL DEFAULT false;
