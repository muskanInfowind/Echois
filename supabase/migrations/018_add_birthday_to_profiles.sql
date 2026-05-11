-- Add optional birthday field to profiles (used for reminders and milestone prompts)
ALTER TABLE profiles ADD COLUMN IF NOT EXISTS birthday date;
