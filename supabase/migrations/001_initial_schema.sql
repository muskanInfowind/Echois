-- ============================================================
-- Echois — Initial Schema
-- ============================================================

-- ── Profiles ────────────────────────────────────────────────
CREATE TABLE profiles (
  id                  uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name        text NOT NULL,
  bio                 text,
  motivation          text,
  capture_style       text CHECK (capture_style IN ('photos', 'writing', 'voice', 'mix')),
  reminder_freq       text CHECK (reminder_freq IN ('daily', 'weekly', 'prompted')),
  journal_seed        text,
  avatar_url          text,
  expo_push_token     text,
  onboarding_complete boolean DEFAULT false,
  created_at          timestamptz DEFAULT now(),
  updated_at          timestamptz DEFAULT now()
);

-- ── Journals ────────────────────────────────────────────────
CREATE TABLE journals (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id   uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name       text NOT NULL DEFAULT 'My Journal',
  created_at timestamptz DEFAULT now()
);

-- ── Journal Members ─────────────────────────────────────────
CREATE TABLE journal_members (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  user_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role       text NOT NULL CHECK (role IN ('owner', 'co_author', 'contributor')),
  invited_by uuid REFERENCES profiles(id),
  accepted_at timestamptz,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (journal_id, user_id)
);

-- ── Entries ─────────────────────────────────────────────────
CREATE TABLE entries (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id          uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  author_id           uuid NOT NULL REFERENCES profiles(id),
  title               text,
  body                text,
  is_shared           boolean DEFAULT false,
  selected_for_print  boolean DEFAULT false,
  prompt_id           uuid,
  location_name       text,
  location_lat        numeric,
  location_lng        numeric,
  recorded_at         timestamptz DEFAULT now(),
  created_at          timestamptz DEFAULT now(),
  updated_at          timestamptz DEFAULT now()
);

-- ── Entry Media ─────────────────────────────────────────────
CREATE TABLE entry_media (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id     uuid NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  type         text NOT NULL CHECK (type IN ('photo', 'video', 'audio')),
  storage_path text NOT NULL,
  duration_s   integer,
  transcript   text,
  sort_order   smallint DEFAULT 0,
  created_at   timestamptz DEFAULT now()
);

-- Enforce photo/video limits per entry based on subscription tier:
-- Free: max 1 photo/video per entry
-- Plus/Family: max 5 photos/videos per entry
CREATE OR REPLACE FUNCTION check_media_limit()
RETURNS TRIGGER AS $$
DECLARE
  current_count integer;
  author_tier   text;
  max_allowed   integer;
BEGIN
  IF NEW.type IN ('photo', 'video') THEN
    -- Get the author's subscription tier via the entry's journal
    SELECT s.tier INTO author_tier
    FROM entries e
    JOIN subscriptions s ON s.user_id = e.author_id
    WHERE e.id = NEW.entry_id;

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

CREATE TRIGGER enforce_media_limit
  BEFORE INSERT ON entry_media
  FOR EACH ROW EXECUTE FUNCTION check_media_limit();

-- Enforce 10 entries/month limit for free-tier users
CREATE OR REPLACE FUNCTION check_entry_limit()
RETURNS TRIGGER AS $$
DECLARE
  author_tier    text;
  monthly_count  integer;
BEGIN
  SELECT s.tier INTO author_tier
  FROM subscriptions s
  WHERE s.user_id = NEW.author_id;

  IF author_tier = 'free' THEN
    SELECT COUNT(*) INTO monthly_count
    FROM entries
    WHERE author_id = NEW.author_id
      AND date_trunc('month', created_at) = date_trunc('month', now());

    IF monthly_count >= 10 THEN
      RAISE EXCEPTION 'Free plan limit reached: maximum 10 entries per month';
    END IF;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER enforce_entry_limit
  BEFORE INSERT ON entries
  FOR EACH ROW EXECUTE FUNCTION check_entry_limit();

-- ── Entry Tags ──────────────────────────────────────────────
CREATE TABLE entry_tags (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id uuid NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag      text NOT NULL
);

-- ── Comments ─────────────────────────────────────────────────
CREATE TABLE comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id   uuid NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  author_id  uuid NOT NULL REFERENCES profiles(id),
  body       text,
  audio_path text,
  transcript text,
  created_at timestamptz DEFAULT now()
);

-- ── Quarters ─────────────────────────────────────────────────
CREATE TABLE quarters (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  year       smallint NOT NULL,
  quarter    smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  name       text,
  UNIQUE (journal_id, year, quarter)
);

-- ── Prompts ──────────────────────────────────────────────────
CREATE TABLE prompts (
  id       uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body     text NOT NULL,
  category text,
  tier     text DEFAULT 'free' CHECK (tier IN ('free', 'plus'))
);

-- ── Invitations ──────────────────────────────────────────────
CREATE TABLE invitations (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  invited_by uuid NOT NULL REFERENCES profiles(id),
  email      text NOT NULL,
  role       text NOT NULL CHECK (role IN ('co_author', 'contributor')),
  token      uuid DEFAULT gen_random_uuid(),
  accepted_at timestamptz,
  expires_at  timestamptz DEFAULT now() + interval '7 days',
  created_at  timestamptz DEFAULT now()
);

-- ── Subscriptions ─────────────────────────────────────────────
CREATE TABLE subscriptions (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id                uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  stripe_customer_id     text UNIQUE,
  stripe_subscription_id text UNIQUE,
  tier                   text DEFAULT 'free' CHECK (tier IN ('free', 'plus', 'family')),
  status                 text,
  current_period_end     timestamptz,
  created_at             timestamptz DEFAULT now(),
  updated_at             timestamptz DEFAULT now()
);

-- ============================================================
-- Triggers: auto-provision on signup
-- ============================================================

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
DECLARE
  new_journal_id uuid;
BEGIN
  -- Create profile
  INSERT INTO profiles (id, display_name)
  VALUES (NEW.id, COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)));

  -- Create default journal
  INSERT INTO journals (owner_id, name)
  VALUES (NEW.id, 'My Journal')
  RETURNING id INTO new_journal_id;

  -- Add owner membership
  INSERT INTO journal_members (journal_id, user_id, role)
  VALUES (new_journal_id, NEW.id, 'owner');

  -- Create free subscription
  INSERT INTO subscriptions (user_id, tier, status)
  VALUES (NEW.id, 'free', 'active');

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ============================================================
-- Row Level Security
-- ============================================================

ALTER TABLE profiles        ENABLE ROW LEVEL SECURITY;
ALTER TABLE journals        ENABLE ROW LEVEL SECURITY;
ALTER TABLE journal_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE entries         ENABLE ROW LEVEL SECURITY;
ALTER TABLE entry_media     ENABLE ROW LEVEL SECURITY;
ALTER TABLE entry_tags      ENABLE ROW LEVEL SECURITY;
ALTER TABLE comments        ENABLE ROW LEVEL SECURITY;
ALTER TABLE quarters        ENABLE ROW LEVEL SECURITY;
ALTER TABLE invitations     ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscriptions   ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "Users can view own profile"   ON profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "Users can update own profile" ON profiles FOR UPDATE USING (auth.uid() = id);

-- Journals: owner can read their own journal (avoids cross-policy recursion with journal_members)
CREATE POLICY "Journal members can read"  ON journals FOR SELECT
  USING (owner_id = auth.uid());

CREATE POLICY "Owner can update journal"  ON journals FOR UPDATE USING (owner_id = auth.uid());

-- Journal members: users can see their own membership rows
CREATE POLICY "Members can view membership" ON journal_members FOR SELECT
  USING (user_id = auth.uid());

CREATE POLICY "Owners and co-authors can insert members" ON journal_members FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM journal_members jm
    WHERE jm.journal_id = journal_members.journal_id
      AND jm.user_id = auth.uid()
      AND jm.role IN ('owner', 'co_author')
  ));

-- Entries: private by default, shared entries visible to members
CREATE POLICY "Authors and co-authors can manage entries" ON entries FOR ALL
  USING (EXISTS (
    SELECT 1 FROM journal_members
    WHERE journal_id = entries.journal_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'co_author')
  ));

CREATE POLICY "Contributors can view shared entries" ON entries FOR SELECT
  USING (is_shared = true AND EXISTS (
    SELECT 1 FROM journal_members
    WHERE journal_id = entries.journal_id AND user_id = auth.uid()
  ));

-- Entry media inherits entry access
CREATE POLICY "Entry media follows entry access" ON entry_media FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM entries e
    JOIN journal_members jm ON jm.journal_id = e.journal_id
    WHERE e.id = entry_media.entry_id
      AND jm.user_id = auth.uid()
      AND (jm.role IN ('owner', 'co_author') OR e.is_shared = true)
  ));

CREATE POLICY "Authors can insert entry media" ON entry_media FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM entries e
    JOIN journal_members jm ON jm.journal_id = e.journal_id
    WHERE e.id = entry_media.entry_id
      AND jm.user_id = auth.uid()
      AND jm.role IN ('owner', 'co_author')
  ));

CREATE POLICY "Authors can delete entry media" ON entry_media FOR DELETE
  USING (EXISTS (
    SELECT 1 FROM entries e
    JOIN journal_members jm ON jm.journal_id = e.journal_id
    WHERE e.id = entry_media.entry_id
      AND jm.user_id = auth.uid()
      AND jm.role IN ('owner', 'co_author')
  ));

-- Entry tags follow entry access
CREATE POLICY "Entry tags follow entry access" ON entry_tags FOR ALL
  USING (EXISTS (
    SELECT 1 FROM entries e
    JOIN journal_members jm ON jm.journal_id = e.journal_id
    WHERE e.id = entry_tags.entry_id
      AND jm.user_id = auth.uid()
      AND jm.role IN ('owner', 'co_author')
  ));

-- Comments: readable by journal members on shared entries, writable by all members
CREATE POLICY "Members can view comments on shared entries" ON comments FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM entries e
    JOIN journal_members jm ON jm.journal_id = e.journal_id
    WHERE e.id = comments.entry_id
      AND e.is_shared = true
      AND jm.user_id = auth.uid()
  ));

CREATE POLICY "Members can insert comments" ON comments FOR INSERT
  WITH CHECK (EXISTS (
    SELECT 1 FROM entries e
    JOIN journal_members jm ON jm.journal_id = e.journal_id
    WHERE e.id = comments.entry_id
      AND jm.user_id = auth.uid()
  ) AND author_id = auth.uid());

-- Quarters
CREATE POLICY "Journal members can view quarters" ON quarters FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM journal_members
    WHERE journal_id = quarters.journal_id AND user_id = auth.uid()
  ));

CREATE POLICY "Owners and co-authors can manage quarters" ON quarters FOR ALL
  USING (EXISTS (
    SELECT 1 FROM journal_members
    WHERE journal_id = quarters.journal_id
      AND user_id = auth.uid()
      AND role IN ('owner', 'co_author')
  ));

-- Subscriptions: user reads own, Edge Functions write
CREATE POLICY "Users can read own subscription" ON subscriptions FOR SELECT
  USING (user_id = auth.uid());

-- Invitations: inviter can view their sent invites
CREATE POLICY "Inviters can view their invitations" ON invitations FOR SELECT
  USING (invited_by = auth.uid());

-- ============================================================
-- Seed prompts
-- ============================================================

INSERT INTO prompts (body, category, tier) VALUES
  ('What made you smile today?', 'reflection', 'free'),
  ('Describe a moment you want to remember forever.', 'reflection', 'free'),
  ('What did your child do today that surprised you?', 'family', 'free'),
  ('What''s the best thing about this season of life?', 'reflection', 'free'),
  ('Capture something ordinary that feels extraordinary.', 'reflection', 'free'),
  ('What would you tell yourself in 10 years about today?', 'reflection', 'plus'),
  ('Describe the sounds and smells of right now.', 'reflection', 'plus'),
  ('What milestone happened this week, big or small?', 'family', 'plus');
