-- ============================================================
-- Echois Demo Seed — run this in the Supabase SQL Editor
-- Replace YOUR_EMAIL_HERE with the email you signed up with
-- ============================================================

DO $$
DECLARE
  v_email        text    := 'YOUR_EMAIL_HERE';
  v_user_id      uuid;
  v_journal_id   uuid;
  v_entry_id     uuid;
BEGIN

  -- ── 1. Resolve user ──────────────────────────────────────
  SELECT id INTO v_user_id
  FROM auth.users
  WHERE email = v_email
  LIMIT 1;

  IF v_user_id IS NULL THEN
    RAISE EXCEPTION 'No user found with email: %', v_email;
  END IF;

  -- ── 2. Resolve journal ───────────────────────────────────
  SELECT id INTO v_journal_id
  FROM public.journals
  WHERE owner_id = v_user_id
  LIMIT 1;

  IF v_journal_id IS NULL THEN
    -- Create journal if it doesn't exist yet
    INSERT INTO public.journals (owner_id, name)
    VALUES (v_user_id, 'My Journal')
    RETURNING id INTO v_journal_id;
  END IF;

  -- ── 3. Upgrade subscription to family ────────────────────
  UPDATE public.subscriptions
  SET tier = 'family', status = 'active', current_period_end = now() + interval '1 year', updated_at = now()
  WHERE user_id = v_user_id;

  IF NOT FOUND THEN
    INSERT INTO public.subscriptions (user_id, tier, status, current_period_end)
    VALUES (v_user_id, 'family', 'active', now() + interval '1 year');
  END IF;

  -- ── 4. Seed entries ──────────────────────────────────────

  -- Entry 1 — text only, recent
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'First proper morning in the new house.',
    'She woke up before anyone else and stood at the kitchen window in her socks. The light was different — softer than I expected. I made coffee and didn''t say anything. Some moments are better without words.',
    now() - interval '2 days',
    'private', false
  );

  -- Entry 2 — titled, shared with family
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'The tooth.',
    'It finally came out at dinner. She held it up like a trophy and demanded we all look. Her gap-toothed smile for the next six months starts now. Already my favourite.',
    now() - interval '5 days',
    'family', true
  );

  -- Entry 3 — body only, no title
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'He asked me today if dogs dream. I said probably yes. He said he hoped his dreams were about chasing things, because that''s what he would want if he were a dog.',
    now() - interval '9 days',
    'private', false
  );

  -- Entry 4 — family shared, titled
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'Sunday, Grandma''s kitchen.',
    'The smell of her cooking is impossible to describe except that it means safety. She let the kids help with the pastry this time. Flour on everyone. The dog got involved. Nobody minded.',
    now() - interval '14 days',
    'family', true
  );

  -- Entry 5 — no title, private
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'Couldn''t sleep. Lay there listening to the house settle. Thought about how fast this year has moved. Not in a sad way — just noticing.',
    now() - interval '18 days',
    'private', false
  );

  -- Entry 6 — titled, extended sharing
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'The beach, late October.',
    'Nobody else was there. The kids ran straight at the water in their clothes and I didn''t stop them. It was cold and they didn''t care. Sometimes that''s all parenting is — letting them get cold and wet and completely free.',
    now() - interval '25 days',
    'extended', false
  );

  -- Entry 7 — titled, family
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'His first day at the new school.',
    'He picked out his own outfit. Checked it three times in the mirror. I wanted to say something reassuring but he didn''t need it — he was more ready than I was.',
    now() - interval '32 days',
    'family', true
  );

  -- Entry 8 — body only
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'She said "I love you more than the whole sky" at bedtime. I wrote it down before I forgot.',
    now() - interval '40 days',
    'private', true
  );

  -- Entry 9 — older, titled
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'Camping, second night.',
    'The fire died and we didn''t rebuild it. Just sat in the dark for a while. The kids were asleep. We talked about nothing in particular and everything important.',
    now() - interval '55 days',
    'family', false
  );

  -- Entry 10 — older still, private
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    'Six years ago today.',
    'I looked at old photos this morning. The versions of us in them seem both completely familiar and entirely strange. We were so tired. We were so happy. Both at the same time.',
    now() - interval '75 days',
    'private', false
  );

  -- ── 5. Voice memo entries ────────────────────────────────

  -- Voice memo 1 — bedtime ramble, private
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'Just got the kids down. It''s 9:18. I wanted to record this because I keep forgetting to write it — Mia has started doing this thing where she narrates what she''s doing as she falls asleep. Like a running commentary. Tonight it was "and now I''m closing my eyes… and my arm is warm… and the pillow smells nice." I could have listened for hours.',
    now() - interval '3 days',
    'private', false
  )
  RETURNING id INTO v_entry_id;

  INSERT INTO public.entry_media (entry_id, type, storage_path, duration_s, transcript, sort_order)
  VALUES (
    v_entry_id, 'audio', 'demo/voice/bedtime-ramble.m4a', 87,
    'Just got the kids down. It''s 9:18. I wanted to record this because I keep forgetting to write it — Mia has started doing this thing where she narrates what she''s doing as she falls asleep. Like a running commentary. Tonight it was "and now I''m closing my eyes… and my arm is warm… and the pillow smells nice." I could have listened for hours.',
    0
  );

  -- Voice memo 2 — car park epiphany, family shared
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'Recording this from the supermarket car park because I''ll forget. Tom just told me, completely unprompted, that I''m his best grown-up. Not best parent, best grown-up. I don''t know why that distinction matters to him but it absolutely destroyed me. Still sitting here. Can''t go in yet.',
    now() - interval '11 days',
    'family', true
  )
  RETURNING id INTO v_entry_id;

  INSERT INTO public.entry_media (entry_id, type, storage_path, duration_s, transcript, sort_order)
  VALUES (
    v_entry_id, 'audio', 'demo/voice/carpark.m4a', 52,
    'Recording this from the supermarket car park because I''ll forget. Tom just told me, completely unprompted, that I''m his best grown-up. Not best parent, best grown-up. I don''t know why that distinction matters to him but it absolutely destroyed me. Still sitting here. Can''t go in yet.',
    0
  );

  -- Voice memo 3 — morning walk, private
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'Walking to the station. It''s early and nobody''s out yet. I just want to remember how quiet the street sounds at 7am in autumn. The leaves are doing that thing. You know the thing. Thought about calling mum. Didn''t. Will do it tonight.',
    now() - interval '22 days',
    'private', false
  )
  RETURNING id INTO v_entry_id;

  INSERT INTO public.entry_media (entry_id, type, storage_path, duration_s, transcript, sort_order)
  VALUES (
    v_entry_id, 'audio', 'demo/voice/morning-walk.m4a', 38,
    'Walking to the station. It''s early and nobody''s out yet. I just want to remember how quiet the street sounds at 7am in autumn. The leaves are doing that thing. You know the thing. Thought about calling mum. Didn''t. Will do it tonight.',
    0
  );

  -- Voice memo 4 — older memory
  INSERT INTO public.entries (author_id, journal_id, title, body, recorded_at, sharing_scope, selected_for_print)
  VALUES (
    v_user_id, v_journal_id,
    NULL,
    'It occurred to me today that I have no recording of my dad''s voice. Not one. I keep thinking I''ll remember exactly how it sounded and I can feel it getting less precise every year. Recording my own voice more often feels like the right response to that. Even if it''s just this — me, in the kitchen, saying nothing in particular.',
    now() - interval '48 days',
    'private', false
  )
  RETURNING id INTO v_entry_id;

  INSERT INTO public.entry_media (entry_id, type, storage_path, duration_s, transcript, sort_order)
  VALUES (
    v_entry_id, 'audio', 'demo/voice/voice-memory.m4a', 63,
    'It occurred to me today that I have no recording of my dad''s voice. Not one. I keep thinking I''ll remember exactly how it sounded and I can feel it getting less precise every year. Recording my own voice more often feels like the right response to that. Even if it''s just this — me, in the kitchen, saying nothing in particular.',
    0
  );

  -- ── 6. Add tags to a few entries ─────────────────────────
  INSERT INTO public.entry_tags (entry_id, tag)
  SELECT e.id, unnest(ARRAY['family', 'milestones'])
  FROM public.entries e
  WHERE e.author_id = v_user_id AND e.title = 'The tooth.'
  LIMIT 1;

  INSERT INTO public.entry_tags (entry_id, tag)
  SELECT e.id, unnest(ARRAY['travel', 'kids'])
  FROM public.entries e
  WHERE e.author_id = v_user_id AND e.title = 'The beach, late October.'
  LIMIT 1;

  INSERT INTO public.entry_tags (entry_id, tag)
  SELECT e.id, 'milestones'
  FROM public.entries e
  WHERE e.author_id = v_user_id AND e.title = 'His first day at the new school.'
  LIMIT 1;

  RAISE NOTICE 'Done. User % seeded with family tier + 14 entries (4 voice memos).', v_email;

END $$;
