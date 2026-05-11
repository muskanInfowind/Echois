-- Saved built-in prompts (bookmark a system prompt)
CREATE TABLE saved_prompts (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  prompt_id  uuid REFERENCES prompts(id) ON DELETE CASCADE NOT NULL,
  created_at timestamptz DEFAULT now(),
  UNIQUE (user_id, prompt_id)
);
ALTER TABLE saved_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "saved_prompts: owner" ON saved_prompts
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- Custom user-authored prompts with optional reminders
CREATE TABLE user_prompts (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id         uuid REFERENCES profiles(id) ON DELETE CASCADE NOT NULL,
  body            text NOT NULL,
  category        text,
  reminder_type   text CHECK (reminder_type IN ('date', 'frequency')),
  reminder_date   timestamptz,
  reminder_freq   text CHECK (reminder_freq IN ('daily', 'weekly', 'monthly')),
  reminder_active boolean DEFAULT true,
  notification_id text,
  created_at      timestamptz DEFAULT now()
);
ALTER TABLE user_prompts ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_prompts: owner" ON user_prompts
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
