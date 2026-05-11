-- Distinguish AI-bookmarked prompts (shown in Saved tab) from user-created
-- prompts (shown in Custom tab). Existing rows default to 'user'.
ALTER TABLE user_prompts
  ADD COLUMN IF NOT EXISTS source text NOT NULL DEFAULT 'user';
