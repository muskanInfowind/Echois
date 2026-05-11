# Echois — Technical Architecture

## Table of Contents

1. [Tech Stack](#1-tech-stack)
2. [System Architecture](#2-system-architecture)
3. [Database Schema](#3-database-schema)
4. [Backend Services](#4-backend-services)
5. [Frontend Screens](#5-frontend-screens)
6. [Authentication System](#6-authentication-system)
7. [API Design](#7-api-design)
8. [MVP Development Plan](#8-mvp-development-plan)

---

## 1. Tech Stack

| Layer | Technology | Why |
|---|---|---|
| Mobile | React Native + Expo | Cross-platform iOS/Android, fast iteration |
| Backend | Supabase | Auth + Postgres + Storage + Realtime in one |
| Database | Postgres (via Supabase) | Relational, RLS for row-level privacy |
| File Storage | Supabase Storage | S3-compatible, integrates with RLS |
| Payments | Stripe | Industry standard, strong mobile SDK |
| AI / Transcription | Anthropic Claude | Voice transcription + future AI features |
| Notifications | Expo Push Notifications | Unified push for iOS + Android |
| State Management | Zustand | Lightweight, minimal boilerplate |
| Navigation | Expo Router | File-based routing, native feel |
| Forms | React Hook Form + Zod | Validation without overhead |

---

## 2. System Architecture

```
┌─────────────────────────────────────────────────────┐
│                  React Native App                    │
│              (Expo — iOS + Android)                  │
│                                                     │
│  ┌──────────┐  ┌──────────┐  ┌────────────────────┐ │
│  │   Auth   │  │   Feed   │  │   Entry Creation   │ │
│  │  Screen  │  │  Screen  │  │      Screen        │ │
│  └────┬─────┘  └────┬─────┘  └────────┬───────────┘ │
└───────┼─────────────┼─────────────────┼─────────────┘
        │             │                 │
        ▼             ▼                 ▼
┌─────────────────────────────────────────────────────┐
│                    Supabase                         │
│                                                     │
│  ┌─────────┐  ┌──────────┐  ┌────────────────────┐  │
│  │  Auth   │  │ Postgres │  │  Storage Buckets   │  │
│  │ (JWT)   │  │   + RLS  │  │  photos/videos/    │  │
│  └─────────┘  └──────────┘  │  audio             │  │
│                              └────────────────────┘  │
└──────────────────────────┬──────────────────────────┘
                           │
              ┌────────────┴────────────┐
              │                         │
              ▼                         ▼
┌─────────────────────┐    ┌────────────────────────┐
│       Stripe        │    │    Anthropic Claude     │
│  (Subscriptions +   │    │  (Voice Transcription  │
│   Webhooks)         │    │   + AI Summaries)      │
└─────────────────────┘    └────────────────────────┘
              │
              ▼
┌─────────────────────┐
│   Supabase Edge     │
│   Functions         │
│  (Stripe webhooks,  │
│   Claude API calls, │
│   push triggers)    │
└─────────────────────┘
```

### How the systems connect

**App → Supabase:**
The app communicates directly with Supabase using the `supabase-js` client. Auth tokens (JWTs) are attached to every request automatically. Row Level Security (RLS) policies on the database enforce privacy rules server-side — no entry can be read or written without the correct permissions, regardless of the client.

**App → Supabase Storage:**
Media files (photos, videos, audio) are uploaded directly from the device to Supabase Storage buckets. Signed URLs are used for private access. RLS policies on buckets mirror the database policies.

**App → Stripe:**
The app uses the Stripe React Native SDK for the payment sheet UI. Stripe's customer and subscription data is synced back to Supabase via webhooks handled by an Edge Function.

**Supabase Edge Functions → Claude:**
Voice transcription and AI features are triggered server-side via Supabase Edge Functions. The client uploads audio to Storage, then calls an Edge Function that sends the file to Claude and writes the transcript back to the database. This keeps the Claude API key server-side only.

**Push Notifications:**
Expo Push Notification tokens are stored in the `profiles` table. Supabase Edge Functions (or database triggers) fire push events for reminders and contributor activity.

---

## 3. Database Schema

### `profiles`
Extends Supabase Auth users. Created automatically on signup via trigger.

```sql
CREATE TABLE profiles (
  id            uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  display_name  text NOT NULL,
  bio           text,
  motivation    text,
  capture_style text,           -- 'photos' | 'writing' | 'voice' | 'mix'
  reminder_freq text,           -- 'daily' | 'weekly' | 'prompted'
  journal_seed  text,           -- onboarding reflection
  avatar_url    text,
  expo_push_token text,
  onboarding_complete boolean DEFAULT false,
  created_at    timestamptz DEFAULT now(),
  updated_at    timestamptz DEFAULT now()
);
```

### `journals`
Each user has one journal (MVP). Structured to support family journals in future.

```sql
CREATE TABLE journals (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id    uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  name        text NOT NULL DEFAULT 'My Journal',
  created_at  timestamptz DEFAULT now()
);
```

### `journal_members`
Manages co-authors and contributors for a journal.

```sql
CREATE TABLE journal_members (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id  uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  role        text NOT NULL CHECK (role IN ('owner', 'co_author', 'contributor')),
  invited_by  uuid REFERENCES profiles(id),
  accepted_at timestamptz,
  created_at  timestamptz DEFAULT now(),
  UNIQUE (journal_id, user_id)
);
```

### `entries`
Core content table. Each entry belongs to a journal.

```sql
CREATE TABLE entries (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id      uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  author_id       uuid NOT NULL REFERENCES profiles(id),
  title           text,
  body            text,
  is_shared       boolean DEFAULT false,     -- visible to contributors?
  prompt_id       uuid REFERENCES prompts(id),
  location_name   text,
  location_lat    numeric,
  location_lng    numeric,
  recorded_at     timestamptz DEFAULT now(), -- when the memory happened
  created_at      timestamptz DEFAULT now(),
  updated_at      timestamptz DEFAULT now()
);
```

### `entry_media`
Stores all media attached to an entry. Max 5 photos/videos enforced at app level and by a DB constraint/trigger.

```sql
CREATE TABLE entry_media (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id    uuid NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  type        text NOT NULL CHECK (type IN ('photo', 'video', 'audio')),
  storage_path text NOT NULL,              -- path in Supabase Storage
  duration_s  integer,                     -- for audio/video
  transcript  text,                        -- populated by Claude for audio
  sort_order  smallint DEFAULT 0,
  created_at  timestamptz DEFAULT now()
);
```

### `entry_tags`
Family and custom tags on entries.

```sql
CREATE TABLE entry_tags (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id  uuid NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  tag       text NOT NULL
);
```

### `comments`
Contributors can add text or voice comments to shared entries.

```sql
CREATE TABLE comments (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entry_id      uuid NOT NULL REFERENCES entries(id) ON DELETE CASCADE,
  author_id     uuid NOT NULL REFERENCES profiles(id),
  body          text,
  audio_path    text,     -- optional voice comment stored in Storage
  transcript    text,     -- populated by Claude
  created_at    timestamptz DEFAULT now()
);
```

### `quarters`
Optional named quarters for The Shelf, keyed to journal + year + quarter number.

```sql
CREATE TABLE quarters (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id  uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  year        smallint NOT NULL,
  quarter     smallint NOT NULL CHECK (quarter BETWEEN 1 AND 4),
  name        text,       -- optional custom name, e.g. "Summer in Italy"
  UNIQUE (journal_id, year, quarter)
);
```

### `prompts`
Seed prompts for guided entry creation.

```sql
CREATE TABLE prompts (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  body      text NOT NULL,
  category  text,         -- 'family' | 'travel' | 'reflection' | 'milestone'
  tier      text DEFAULT 'free' -- 'free' | 'premium'
);
```

### `invitations`
Tracks pending invites before a user accepts.

```sql
CREATE TABLE invitations (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  journal_id  uuid NOT NULL REFERENCES journals(id) ON DELETE CASCADE,
  invited_by  uuid NOT NULL REFERENCES profiles(id),
  email       text NOT NULL,
  role        text NOT NULL CHECK (role IN ('co_author', 'contributor')),
  token       uuid DEFAULT gen_random_uuid(),
  accepted_at timestamptz,
  expires_at  timestamptz DEFAULT now() + interval '7 days',
  created_at  timestamptz DEFAULT now()
);
```

### `subscriptions`
Mirrors Stripe subscription state. Populated and updated by webhooks.

```sql
CREATE TABLE subscriptions (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id              uuid NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
  stripe_customer_id   text UNIQUE,
  stripe_subscription_id text UNIQUE,
  tier                 text DEFAULT 'free' CHECK (tier IN ('free', 'premium', 'family')),
  status               text,          -- 'active' | 'canceled' | 'past_due'
  current_period_end   timestamptz,
  created_at           timestamptz DEFAULT now(),
  updated_at           timestamptz DEFAULT now()
);
```

### Row Level Security (RLS) Summary

| Table | Policy |
|---|---|
| `profiles` | Users can read/write their own row only |
| `journals` | Owner + members can read; owner can write |
| `journal_members` | Members can read their own membership |
| `entries` | Author + co-authors can read/write; contributors can read `is_shared = true` only |
| `entry_media` | Inherits entry access |
| `comments` | Readable by entry-visible users; writable by contributors+ |
| `subscriptions` | User can read their own row only; written by Edge Functions only |

---

## 4. Backend Services

All backend logic runs as **Supabase Edge Functions** (Deno / TypeScript). There is no separate Node server — Supabase handles auth, database, storage, and serverless functions in one platform.

### Edge Functions

#### `POST /functions/transcribe`
Triggered after audio upload. Fetches audio from Storage, sends to Claude, writes transcript to `entry_media.transcript` or `comments.transcript`.

```
Input:  { media_id: uuid }
Output: { transcript: string }
```

#### `POST /functions/stripe-webhook`
Receives Stripe events (subscription created, updated, canceled, payment failed). Updates `subscriptions` table accordingly. Validates Stripe webhook signature before processing.

```
Events handled:
- customer.subscription.created
- customer.subscription.updated
- customer.subscription.deleted
- invoice.payment_failed
```

#### `POST /functions/create-checkout`
Creates a Stripe Checkout session or PaymentSheet intent for the mobile app.

```
Input:  { tier: 'premium' | 'family', user_id: uuid }
Output: { client_secret: string, customer_id: string }
```

#### `POST /functions/send-invitation`
Generates an invite token, inserts into `invitations`, and sends an email (via Resend or Supabase SMTP).

```
Input:  { journal_id, email, role }
Output: { invitation_id: uuid }
```

#### `POST /functions/accept-invitation`
Validates the invite token, inserts into `journal_members`, and marks the invitation accepted.

```
Input:  { token: uuid }
Output: { journal_id: uuid, role: string }
```

#### `POST /functions/send-push`
Sends Expo push notifications. Called by database triggers or other functions.

```
Input:  { user_id, title, body, data }
Output: { ok: boolean }
```

### Supabase Storage Buckets

| Bucket | Access | Contents |
|---|---|---|
| `media` | Private (signed URLs) | Photos, videos, voice memos |
| `avatars` | Public | Profile pictures |

Storage paths follow the pattern:
```
media/{journal_id}/{entry_id}/{filename}
```

This makes RLS policies straightforward: a user's JWT must correspond to a journal member to access any file under that journal's path.

---

## 5. Frontend Screens

### Navigation Structure

```
(auth)
  ├── /login
  ├── /signup
  └── /onboarding
        ├── /questions   (8-step questionnaire)
        ├── /permissions
        ├── /first-entry
        └── /paywall

(app) — tab navigator
  ├── /feed             ← Personal Story + Shared Stories toggle
  ├── /shelf            ← The Shelf archive (year → quarter → entries)
  ├── /create           ← Entry creation sheet (modal)
  └── /profile          ← Author page + settings
        └── /settings
              ├── /subscription
              ├── /members      ← Manage co-authors + contributors
              └── /notifications
```

### Screen Descriptions

#### Feed (`/feed`)
- FlashList of entry cards sorted by `recorded_at` descending
- Toggle bar: Personal Story | Shared Stories
- Each card shows: primary media, title/body preview, date, tags
- Tap → Entry Detail screen
- FAB → Create entry sheet

#### Entry Detail
- Full media viewer (swipeable if multiple)
- Body text
- Tags
- Comments section (visible if shared)
- Edit / Share / Delete actions (role-gated)

#### Create Entry (`/create`) — modal sheet
- Step 1: Choose start format (camera, library, text, voice)
- Step 2: Add content
- Step 3: Optionally add more media, body text, tags, location
- Step 4: Set sharing (private / shared)
- Voice recording → transcription toggle
- Prompt suggestions surfaced contextually

#### The Shelf (`/shelf`)
- Year list → expand to quarters
- Quarter header shows optional name + entry count
- Entry grid within each quarter
- Filter bar: All | Photo | Video | Audio | Written
- Long press quarter → rename

#### Profile (`/profile`)
- Avatar, display name, bio, motivation
- Family tags list
- Edit profile button
- Subscription status badge
- Invite co-author / contributor button

#### Onboarding (`/onboarding/questions`)
- Progress indicator (1 of 8)
- One question per screen
- Answers stored locally, flushed to `profiles` on completion
- Skip available on optional questions

#### Paywall (`/onboarding/paywall`)
- Three tier cards: Free / Premium / Family
- Stripe PaymentSheet for purchase
- Restore purchase option
- "Start for free" skip option

---

## 6. Authentication System

Supabase Auth handles all authentication. No custom auth server required.

### Sign-up Flow

```
1. User enters email + password (or taps Google)
2. Supabase creates auth.users record
3. DB trigger fires → creates profiles row with id = auth.users.id
4. DB trigger fires → creates journals row for this user (owner)
5. DB trigger fires → creates subscriptions row with tier = 'free'
6. App receives JWT → stored in SecureStore (Expo)
7. App navigates to /onboarding
```

### Session Management

- JWT stored in `expo-secure-store` (encrypted on-device)
- Supabase client auto-refreshes tokens
- On app launch: check for existing session → skip auth screens if valid
- On token expiry: auto-refresh using refresh token; if refresh fails → redirect to /login

### Google OAuth

- Uses `expo-auth-session` + Supabase's OAuth provider
- Deep link callback: `echois://auth/callback`
- Configured in Supabase dashboard + Google Cloud Console

### Role Enforcement

- User role is determined by `journal_members.role` for a given journal
- RLS policies check role on every database query — no client-side trust
- Edge Functions validate the calling user's JWT and check membership before performing privileged actions

### Tier Gating

- `subscriptions.tier` is checked client-side to show/hide premium UI
- Server-side: Edge Functions and RLS policies enforce tier limits (e.g., max storage, video upload allowed)
- Stripe webhook keeps `subscriptions` table up to date in real time

---

## 7. API Design

Echois uses Supabase's auto-generated PostgREST API for standard CRUD, supplemented by Edge Functions for business logic. There is no hand-written REST API layer.

### Client Pattern

```typescript
// All data access goes through the typed Supabase client
import { supabase } from '@/lib/supabase'

// Fetch feed entries
const { data, error } = await supabase
  .from('entries')
  .select(`
    *,
    entry_media(*),
    entry_tags(*),
    profiles!author_id(display_name, avatar_url)
  `)
  .eq('journal_id', journalId)
  .order('recorded_at', { ascending: false })
  .range(0, 19)
```

RLS policies ensure this query automatically filters to entries the calling user is allowed to see — no extra filtering needed in app code.

### Key Query Patterns

**Feed — personal entries:**
```sql
SELECT * FROM entries
WHERE journal_id = $journal_id
  AND author_id = auth.uid()
ORDER BY recorded_at DESC;
-- RLS: auth.uid() must be a journal member
```

**Feed — shared entries:**
```sql
SELECT * FROM entries
WHERE journal_id = $journal_id
  AND is_shared = true
ORDER BY recorded_at DESC;
-- RLS: auth.uid() must be a journal member
```

**The Shelf — grouped by quarter:**
```typescript
const { data } = await supabase
  .from('entries')
  .select('id, title, recorded_at, entry_media(type, storage_path, sort_order)')
  .eq('journal_id', journalId)
  .order('recorded_at', { ascending: false })
// Group client-side by year/quarter for accordion UI
```

**Upload media file:**
```typescript
const { data, error } = await supabase.storage
  .from('media')
  .upload(`${journalId}/${entryId}/${filename}`, file)

// Then insert entry_media row
await supabase.from('entry_media').insert({
  entry_id: entryId,
  type: 'photo',
  storage_path: data.path,
  sort_order: nextOrder
})
```

**Trigger transcription:**
```typescript
await supabase.functions.invoke('transcribe', {
  body: { media_id: mediaId }
})
```

**Create Stripe checkout:**
```typescript
const { data } = await supabase.functions.invoke('create-checkout', {
  body: { tier: 'premium' }
})
// Present Stripe PaymentSheet with data.client_secret
```

### Realtime

Supabase Realtime is used selectively:

| Use case | Channel |
|---|---|
| New comment on a shared entry | `comments:entry_id=eq.{id}` |
| Transcript ready | `entry_media:id=eq.{id}` |

This gives live updates without polling, while keeping Realtime subscriptions minimal.

---

## 8. MVP Development Plan

### Principles
- Ship the smallest working version of each feature
- Use Supabase's built-in features before writing custom code
- Defer AI features until core journaling loop is solid
- One platform focus first (iOS), then Android parity

---

### Phase 1 — Foundation (Weeks 1–2)

**Goal:** Running app with auth and navigation skeleton.

- [ ] Expo project setup with Expo Router
- [ ] Supabase project created, env vars configured
- [ ] Supabase client initialized with TypeScript types generated
- [ ] Auth screens: signup, login, Google OAuth
- [ ] DB trigger: auto-create `profiles`, `journals`, `subscriptions` on signup
- [ ] SecureStore session persistence
- [ ] Tab navigator shell: Feed, Shelf, Create, Profile
- [ ] Basic RLS policies on all tables

**Deliverable:** A user can sign up, log in, and see the empty app shell.

---

### Phase 2 — Core Entry Creation (Weeks 3–4)

**Goal:** Users can create and view entries with media.

- [ ] Create entry modal: text-only entry
- [ ] Photo picker (expo-image-picker) → upload to Supabase Storage
- [ ] Camera capture → upload
- [ ] `entry_media` insert after upload
- [ ] Max 5 media items enforcement
- [ ] Feed screen with FlashList
- [ ] Entry card component (photo + text preview)
- [ ] Entry detail screen
- [ ] Private/shared toggle on entry

**Deliverable:** A user can create a memory entry with photos and text and see it in their feed.

---

### Phase 3 — The Shelf + Profile (Week 5)

**Goal:** Archive navigation and profile editing.

- [ ] Shelf screen: fetch all entries, group by year/quarter client-side
- [ ] Accordion expand/collapse for year → quarter → entries
- [ ] Quarter naming (upsert `quarters` table)
- [ ] Media type filters
- [ ] Profile screen: display name, bio, motivation, avatar
- [ ] Edit profile form
- [ ] Avatar upload to `avatars` bucket
- [ ] Family tags UI

**Deliverable:** Users can browse their entire archive and edit their profile.

---

### Phase 4 — Collaboration (Week 6)

**Goal:** Invite co-authors and contributors.

- [ ] `send-invitation` Edge Function + email
- [ ] `accept-invitation` Edge Function + deep link (`echois://invite/{token}`)
- [ ] Members list in Settings
- [ ] Role-based UI gating (hide edit/delete for contributors)
- [ ] Shared Stories feed toggle
- [ ] Comments on shared entries (text only)
- [ ] RLS policies for shared entries verified

**Deliverable:** An owner can invite a contributor who can view shared entries and leave comments.

---

### Phase 5 — Voice + Transcription (Week 7)

**Goal:** Voice recording with Claude transcription.

- [ ] Audio recording UI (expo-av)
- [ ] Upload audio to Storage
- [ ] `transcribe` Edge Function using Claude API
- [ ] Transcript displayed on entry and in comments
- [ ] Voice comment on shared entries

**Deliverable:** Users can record voice memos that are automatically transcribed.

---

### Phase 6 — Payments (Week 8)

**Goal:** Subscription tiers enforced end-to-end.

- [ ] Stripe products + prices configured (Premium, Family)
- [ ] `create-checkout` Edge Function
- [ ] Stripe React Native SDK PaymentSheet
- [ ] `stripe-webhook` Edge Function
- [ ] Subscription status displayed in Profile
- [ ] Feature gating: video upload (Premium+), multiple co-authors (Family)
- [ ] Storage quota enforcement

**Deliverable:** Users can subscribe and unlock premium features.

---

### Phase 7 — Onboarding + Notifications (Week 9)

**Goal:** Polished first-run experience and reminders.

- [ ] Onboarding question flow (8 screens)
- [ ] Onboarding answers written to `profiles`
- [ ] Permissions prompts (camera, mic, notifications)
- [ ] First entry tutorial overlay
- [ ] Paywall screen after first entry
- [ ] Expo push token saved to profile
- [ ] `send-push` Edge Function
- [ ] Reminder notifications based on `reminder_freq`
- [ ] Push for: new comment on shared entry, transcript ready

**Deliverable:** New users have a guided first-run experience and receive notifications.

---

### Phase 8 — QA + Launch Prep (Week 10)

- [ ] End-to-end testing on iOS + Android physical devices
- [ ] RLS policy audit — verify no data leaks between users
- [ ] Stripe webhook reliability testing
- [ ] Storage quota checks verified
- [ ] App Store + Google Play submission assets
- [ ] Privacy policy + terms pages (in-app WebView)
- [ ] Crash reporting (Sentry)
- [ ] Performance: FlashList tuning, image compression before upload

**Deliverable:** App submitted to App Store and Google Play.

---

### Dependency Map

```
Phase 1 (Foundation)
    └── Phase 2 (Entry Creation)
            ├── Phase 3 (Shelf + Profile)
            ├── Phase 4 (Collaboration)  ← requires Phase 2
            └── Phase 5 (Voice)          ← requires Phase 2
                    └── Phase 6 (Payments) ← requires Phase 2 + 5
                            └── Phase 7 (Onboarding) ← requires all above
                                    └── Phase 8 (Launch)
```

Phases 3, 4, and 5 can be developed in parallel after Phase 2 completes.

---

### Key Technical Risks + Mitigations

| Risk | Mitigation |
|---|---|
| Supabase Storage RLS misconfiguration exposing media | Audit signed URL policies; write integration tests for cross-user access |
| Claude transcription latency on long recordings | Process async via Edge Function; show "Transcribing…" state in UI |
| Stripe webhook delivery failures | Idempotency keys on all webhook handlers; log all events |
| Large video uploads failing on slow connections | Chunked upload with resumable upload support (Supabase Storage TUS protocol) |
| App Store rejection for paywall placement | Ensure free tier is genuinely usable; paywall after first entry not before |
| iOS + Android push notification differences | Use Expo's unified push service; test on physical devices early |
