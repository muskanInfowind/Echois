# Echois — Technical Reference

**Audience:** Business operations, marketing integrations, analytics setup, customer support, external tool connections.

---

## 1. App Architecture Overview

### Tech Stack

| Layer | Technology | Notes |
|---|---|---|
| Mobile framework | React Native + Expo (SDK 52) | iOS + Android from one codebase |
| Navigation | Expo Router (file-based) | Screen = file; tabs + modals |
| State management | Zustand | Lightweight stores; no Redux |
| Backend / Database | Supabase (Postgres + PostgREST) | Auth, DB, Storage, Realtime |
| File storage | Supabase Storage (S3-compatible) | Photos, videos, audio |
| Authentication | Supabase Auth | Email/password + Google OAuth |
| In-app purchases | RevenueCat (`react-native-purchases`) | App Store + Play Store billing |
| Voice transcription | OpenAI Whisper (`whisper-1`) | Via Supabase Edge Function |
| AI features | Anthropic Claude | Prompt generation, photo tagging |
| Transactional email | Loops.so | Invites, trial reminders |
| Push notifications | Expo Push Notifications | Unified iOS + Android |
| Crash reporting | Sentry | `@sentry/react-native` |
| Backend functions | Supabase Edge Functions (Deno/TS) | No separate Node server |

### Project Structure

```
app/
  (auth)/           — Login, signup, onboarding screens
  (app)/            — Authenticated tab screens: feed, shelf, create, profile
  invite/[token]    — Universal link deep handler
src/
  services/         — All Supabase + API calls (one file per concern)
  hooks/            — React hooks composing services + stores
  store/            — Zustand stores (auth.store, journal.store)
  components/       — Shared UI components
  lib/              — Supabase client, theme constants
  types/database.ts — Generated Supabase types (do not edit manually)
supabase/
  migrations/       — SQL schema history
  functions/        — Edge Functions (Deno)
docs/               — Project documentation
```

### Key Architectural Patterns

- **Data flow:** Screen → Hook → Service → Supabase client. Screens never call Supabase directly.
- **Privacy via RLS:** Supabase Row Level Security enforces all data access at the DB level. Users can only ever read/write their own data — no application-layer filtering required.
- **No backend server:** All business logic runs in Supabase Edge Functions. There is no Express/Node server.
- **Session storage:** Auth JWTs are stored in `expo-secure-store` (encrypted on-device). Auto-refreshed by the Supabase client.

---

## 2. Onboarding Flow

### Step-by-Step Journey

| Step | Screen | What Happens |
|---|---|---|
| 1 | Signup / Login | User creates account with email+password or Google OAuth. Supabase creates `auth.users` row; DB trigger auto-creates `profiles`, `journals` (personal), and `subscriptions` (free) rows. |
| 2 | Onboarding questions | 8-question flow stored locally and flushed to `profiles` on completion. |
| 3 | Permissions | Camera, photo library, microphone, location (optional), push notifications. |
| 4 | Paywall | Subscription tier selection shown after onboarding. User can skip and continue free. |
| 5 | Feed | User lands on their personal journal feed. |

### Onboarding Questions (in order)

1. Display name ("What should we call you, our author?")
2. What they most want to document — `motivation` field, options: growing family / travel / personal life
3. Who they're creating the journal for — stored as `motivation`
4. Capture style — `capture_style` field: `photos` / `writing` / `voice` / `mix`
5. Co-author invite (optional — partner/spouse)
6. Contributor invite (optional — grandparents/friends)
7. Reminder frequency — `reminder_freq` field: `daily` / `weekly` / `none`
8. Journal seed — `journal_seed` field: short free-text reflection that seeds AI prompt suggestions

### Data Collected During Onboarding

All stored in the `profiles` table:

| Field | Type | Source |
|---|---|---|
| `display_name` | text | Question 1 |
| `motivation` | text | Questions 2–3 |
| `capture_style` | text | Question 4 |
| `reminder_freq` | text | Question 7 |
| `journal_seed` | text | Question 8 |
| `subjects` | text[] | Family tags (people the journal is about) |
| `birthday` | date | Optional profile field |
| `expo_push_token` | text | Saved when push permissions granted |
| `onboarding_complete` | boolean | Set to `true` when flow completes |

### Permissions Requested

| Permission | When | Required? |
|---|---|---|
| Camera | Permissions screen + first camera use | Optional |
| Photo library | Permissions screen + first photo pick | Optional |
| Microphone | Permissions screen + first voice memo | Optional |
| Location | Permissions screen | Optional |
| Push notifications | Permissions screen | Optional |

### Default Settings

- Tier: `free`
- `notify_comments`: `true` (in-app notifications for reflections on entries)
- `notify_sharing_updates`: `false`
- `notify_on_this_day`: `false`
- `reminder_freq`: `null` (no reminders until set)
- Entries are **private** by default (`sharing_scope: 'private'`)

---

## 3. Core Features & User Flows

### Entry Creation

Users can start an entry from:
- **Camera** — takes photo or video (one-tap, mode toggled in native camera)
- **Gallery** — picks photos and/or one video from library
- **Voice memo** — records audio; transcription is triggered automatically (Plus only)
- **Text** — writes directly without media

After starting, users can add:
- Additional photos (up to tier limit)
- Body text / written context
- Tags (Plus only)
- Location (auto-detected or manual)
- Date override (defaults to now)
- Sharing scope: private (My journal) or shared (Our journal)

**Media limits enforced:**

| Tier | Photos per entry | Videos per entry | Voice memos |
|---|---|---|---|
| Free | 1 | 0 | No |
| Plus | 5 | 2 | Yes |

**Free tier entry cap:** 10 entries per month, enforced by DB trigger.

### Feed

Two toggle modes on the Feed tab:
- **My journal** — user's personal private entries
- **Our journal** — shared journal entries visible to all members

Users can switch between shared journals if they're members of multiple. The feed is sorted by `recorded_at` (when the memory happened), not creation date.

### The Shelf (Archive)

Accessible to Plus users only. Displays all entries organized by year → quarter. Users can optionally name each quarter (e.g., "Summer in Italy"). Filters: All / Photo / Video / Audio / Written.

### Voice Transcription

1. User records voice memo in create screen
2. Audio uploaded to Supabase Storage (`media` bucket)
3. App calls the `transcribe` Edge Function with the `media_id`
4. Edge Function downloads audio, sends to OpenAI Whisper (`whisper-1`)
5. Transcript written back to `entry_media.transcript`
6. App listens via Supabase Realtime on `entry_media:id=eq.{id}` and displays transcript when ready

Gated server-side: Edge Function checks `subscriptions.tier` and rejects `free` users with 403.

### AI Prompt Generation

Available to Plus users. The `generate-prompts` Edge Function calls Anthropic Claude with the user's `journal_seed` and recent entry history to generate personalized writing prompts. Prompts are shown in the create screen and saved to `user_prompts`.

### Photo AI Tagging

The `tag-photo` Edge Function sends uploaded photos to Claude for description/tagging, populating `entry_media.ai_description`. This enriches search and future features.

### Reflections (Comments)

Journal members can add text or voice reflections to shared entries. Voice reflections follow the same transcription flow as voice memos. Reflections are stored in the `comments` table and visible to all journal members.

### In-App Notification Bell

A bell icon in the Feed and Social headers shows an unread dot when there are unread notifications. Tapping opens a sheet listing recent reflections on entries. Tapping a notification navigates to that entry. Marking all read is done on open.

Notification preferences (stored in `profiles`):
- `notify_comments` — in-app notification when someone reflects on an entry (default: on)
- `notify_sharing_updates` — when a journal member posts a new entry (default: off)
- `notify_on_this_day` — a memory from this date last year (default: off)

### Settings & Preferences

Location: Profile tab → Settings

| Setting | Description |
|---|---|
| Subscription | View tier, manage via App Store/Play Store |
| Members | Manage co-authors and contributors for shared journals |
| Notifications | Reminder frequency + toggle preferences |
| Profile | Display name, bio, avatar, birthday, subjects |
| Account | Sign out, delete account |

---

## 4. Subscription System

### Implementation

Subscriptions are handled entirely through **RevenueCat** (`react-native-purchases`). RevenueCat manages App Store and Play Store billing. The `subscriptions` table in the database is kept in sync via the `revenuecat-webhook` Edge Function.

**Important:** Stripe is present in the codebase as a legacy integration and for potential future web use, but **in-app purchases on iOS and Android go exclusively through RevenueCat.**

### Tier Structure

| Feature | Free | Plus |
|---|---|---|
| Entries per month | 10 | Unlimited |
| Photos per entry | 1 | 5 |
| Videos per entry | 0 | 2 |
| Voice memos + transcription | No | Yes |
| Tags | No | Yes |
| Archive (The Shelf) | No | Yes |
| Shared journals (Our Journal) | View only if invited | Create + manage |
| Co-authors | No | Yes |
| AI prompts | No | Yes |
| Storage | Limited | 25 GB |

### Pricing

| Plan | Monthly | Annual |
|---|---|---|
| Free | $0 | — |
| Plus | $7.99/month | $74.99/year |

### Trial Period

14-day free trial available on Plus. During trial:
- `subscriptions.status` = `trialing`
- `subscriptions.tier` = `plus`
- User has full Plus access
- 72 hours before trial ends, a reminder email is sent via Loops.so (`TRIAL_WILL_END` webhook event)

### RevenueCat Entitlement

The single entitlement that controls Plus access is named **`plus`**. All feature gates check `customerInfo.entitlements.active['plus']`.

### Webhook Events Handled

The `revenuecat-webhook` Edge Function processes these RevenueCat event types and updates `subscriptions` accordingly:

| Event | Result |
|---|---|
| `INITIAL_PURCHASE` | `tier: 'plus', status: 'active'` |
| `RENEWAL` | `tier: 'plus', status: 'active'` |
| `TRIAL_STARTED` | `tier: 'plus', status: 'trialing'` |
| `TRIAL_CONVERTED` | `tier: 'plus', status: 'active'` |
| `TRIAL_CANCELLED` | `tier: 'free', status: 'canceled'` |
| `CANCELLATION` | `tier: 'free', status: 'canceled'` |
| `EXPIRATION` | `tier: 'free', status: 'canceled'` |
| `BILLING_ISSUE` | `status: 'past_due'` (tier unchanged) |
| `TRIAL_WILL_END` | Sends trial reminder email via Loops.so |

### Feature Gating

Client-side gating uses `useSubscription()` hook which reads `subscriptions.tier` from the auth store. Server-side gating is enforced in Edge Functions (transcription, etc.) by querying `subscriptions.tier` directly. The client-side state is immediately updated on purchase without waiting for the webhook (which can take 30+ seconds).

---

## 5. External Services & Dependencies

### Supabase

**Role:** Primary backend — authentication, database, file storage, Edge Functions, Realtime.

**Project URL:** Set via `EXPO_PUBLIC_SUPABASE_URL` environment variable.

**What's stored:**
- All user data (profiles, entries, media metadata, journals, members, invitations, notifications)
- Subscription state (synced from RevenueCat via webhook)
- AI-generated content (transcripts, prompts, photo descriptions)

**Authentication:** Supabase Auth with JWT. Tokens stored in `expo-secure-store`. Google OAuth configured in Supabase dashboard + Google Cloud Console.

**Storage buckets:**

| Bucket | Access | Contents | Path pattern |
|---|---|---|---|
| `media` | Private (signed URLs) | Photos, videos, audio files | `{journal_id}/{entry_id}/{filename}` |
| `avatars` | Public | Profile pictures | `{user_id}/{filename}` |

**Edge Functions deployed:**

| Function | Trigger | Purpose |
|---|---|---|
| `transcribe` | App call | Voice transcription via OpenAI Whisper |
| `generate-prompts` | App call | AI writing prompts via Anthropic Claude |
| `tag-photo` | App call | AI photo description via Anthropic Claude |
| `revenuecat-webhook` | RevenueCat webhook | Sync subscription state to DB |
| `stripe-webhook` | Stripe webhook (legacy) | Legacy Stripe sync |
| `create-checkout` | App call | Create Stripe checkout (legacy/web) |
| `send-invitation` | App call | Send co-author/contributor invite email |
| `accept-invitation` | App call | Validate invite token, add journal member |
| `send-push` | DB trigger / functions | Send Expo push notifications |
| `notify-removal` | App call | Notify user when removed from journal |
| `delete-account` | App call | Full account + data deletion |

### RevenueCat

**Role:** In-app purchase management for iOS (App Store) and Android (Play Store).

**SDK:** `react-native-purchases`

**App user ID:** Supabase `auth.uid()` — passed to RevenueCat on login so purchase history is tied to the user account, not the device.

**iOS key:** `EXPO_PUBLIC_RC_IOS_KEY` (prefix `appl_`)
**Android key:** `EXPO_PUBLIC_RC_ANDROID_KEY` (prefix `goog_`) — not yet set up

**Entitlement:** `plus` — the single gate for all premium features.

**Webhook:** RevenueCat → Supabase Edge Function `revenuecat-webhook`. Secured with `REVENUECAT_WEBHOOK_AUTH_TOKEN`.

**Products to configure in RevenueCat dashboard:**
- Monthly Plus subscription
- Annual Plus subscription
- Both must be configured as offerings in the RevenueCat dashboard and linked to App Store Connect / Play Store products

### OpenAI

**Role:** Voice transcription via Whisper API.

**Secret:** `OPENAI_API_KEY` — set as a Supabase Edge Function secret (never in app code).

**Endpoint used:** `POST https://api.openai.com/v1/audio/transcriptions` with model `whisper-1`, language `en`.

### Anthropic Claude

**Role:** AI writing prompt generation and photo description/tagging.

**Secret:** `ANTHROPIC_API_KEY` — set as a Supabase Edge Function secret.

**Used in:** `generate-prompts` and `tag-photo` Edge Functions.

### Loops.so

**Role:** Transactional email delivery.

**Emails sent:**

| Trigger | Loops Template ID | When |
|---|---|---|
| Co-author invite | (configured in Loops) | When owner invites a co-author |
| Contributor invite | (configured in Loops) | When owner invites a contributor |
| Trial ending reminder | `cmnw5c7te001a0i1ib6ncffs` | 72h before trial ends (RevenueCat `TRIAL_WILL_END`) |

**Secret:** `LOOPS_API_KEY` — set as a Supabase Edge Function secret.

### Sentry

**Role:** Crash reporting and error tracking.

**Organization:** `paola-beth`
**Project:** `echois`
**DSN:** Configured via `@sentry/react-native/expo` plugin in `app.json`.

### Expo

**Role:** Build tooling, OTA updates, push notifications.

**EAS Project ID:** `0ddb80d4-b418-453a-aef2-94e354dc34ed`
**OTA Updates URL:** `https://u.expo.dev/0ddb80d4-b418-453a-aef2-94e354dc34ed`
**Runtime version policy:** `appVersion` (OTA updates only within same app version)

### Deep Links

| Scheme | Platform | Use |
|---|---|---|
| `echois://` | iOS + Android | Auth callback, internal navigation |
| `https://echois.app/invite/*` | iOS (Universal Links) | Invite links that open app from email |
| `https://echois.app/invite/*` | Android (App Links) | Same, Android variant |

---

## 6. Data Models

### Core Tables

#### `profiles`
One row per user. Created automatically on signup.

| Column | Type | Description |
|---|---|---|
| `id` | uuid | Same as `auth.users.id` |
| `display_name` | text | User's name |
| `bio` | text | Short bio |
| `motivation` | text | Why they're journaling |
| `capture_style` | text | `photos` / `writing` / `voice` / `mix` |
| `reminder_freq` | text | `daily` / `weekly` / null |
| `journal_seed` | text | Onboarding reflection for AI prompts |
| `subjects` | text[] | People the journal is about (family tags) |
| `avatar_url` | text | URL to `avatars` bucket |
| `birthday` | date | User's birthday |
| `expo_push_token` | text | For push notifications |
| `notify_comments` | boolean | Default: true |
| `notify_sharing_updates` | boolean | Default: false |
| `notify_on_this_day` | boolean | Default: false |
| `photo_analysis_enabled` | boolean | AI photo tagging opt-in |
| `onboarding_complete` | boolean | Routing gate |

#### `journals`
Each user has one personal journal (`type: 'personal'`). Shared journals (`type: 'shared'`) are created explicitly by Plus users.

| Column | Type | Description |
|---|---|---|
| `id` | uuid | Journal ID |
| `owner_id` | uuid | References `profiles.id` |
| `name` | text | Journal name |
| `type` | text | `personal` / `shared` |

#### `journal_members`
Membership record linking users to journals with a role.

| Column | Type | Description |
|---|---|---|
| `journal_id` | uuid | |
| `user_id` | uuid | |
| `role` | text | `owner` / `co_author` / `contributor` |
| `invited_by` | uuid | Who sent the invite |
| `accepted_at` | timestamptz | Null until invite is accepted |

#### `entries`
Core content. One entry = one memory.

| Column | Type | Description |
|---|---|---|
| `id` | uuid | |
| `journal_id` | uuid | Which journal this belongs to |
| `author_id` | uuid | Who wrote it |
| `title` | text | Optional title |
| `body` | text | Written content |
| `sharing_scope` | text | `private` / `shared` |
| `is_shared` | boolean | Legacy field (same as `sharing_scope = 'shared'`) |
| `location_name` | text | Resolved place name |
| `location_lat/lng` | numeric | Coordinates |
| `recorded_at` | timestamptz | When the memory happened |
| `prompt_id` | uuid | If created from a prompt |
| `selected_for_print` | boolean | Future print feature flag |

#### `entry_media`
Media files attached to entries. Multiple per entry.

| Column | Type | Description |
|---|---|---|
| `entry_id` | uuid | |
| `type` | text | `photo` / `video` / `audio` |
| `storage_path` | text | Path in Supabase `media` bucket |
| `thumbnail_path` | text | For video thumbnails |
| `transcript` | text | Populated by Whisper for audio |
| `ai_description` | text | Populated by Claude for photos |
| `duration_s` | number | For audio/video |
| `aspect_ratio` | number | For layout |
| `sort_order` | number | Display order |

#### `comments`
Reflections on shared entries.

| Column | Type | Description |
|---|---|---|
| `entry_id` | uuid | |
| `author_id` | uuid | Who left the reflection |
| `body` | text | Text content |
| `audio_path` | text | If a voice reflection |
| `transcript` | text | Transcribed voice reflection |

#### `subscriptions`
One row per user. Synced from RevenueCat via webhook.

| Column | Type | Description |
|---|---|---|
| `user_id` | uuid | |
| `tier` | text | `free` / `plus` |
| `status` | text | `active` / `trialing` / `canceled` / `past_due` |
| `rc_app_user_id` | text | RevenueCat user ID |
| `trial_ends_at` | timestamptz | When trial expires |
| `current_period_end` | timestamptz | When subscription renews/expires |
| `stripe_customer_id` | text | Legacy Stripe field |
| `stripe_subscription_id` | text | Legacy Stripe field |

#### `invitations`
Pending invites (before user accepts).

| Column | Type | Description |
|---|---|---|
| `journal_id` | uuid | |
| `invited_by` | uuid | |
| `email` | text | Invitee's email |
| `role` | text | `co_author` / `contributor` |
| `token` | uuid | Unique token embedded in invite link |
| `accepted_at` | timestamptz | Null until accepted |
| `expires_at` | timestamptz | 7 days from creation |

#### `notifications`
In-app notification records.

| Column | Type | Description |
|---|---|---|
| `user_id` | uuid | Recipient |
| `actor_id` | uuid | Who triggered it |
| `type` | text | `comment` (only type currently) |
| `entry_id` | uuid | Which entry |
| `comment_id` | uuid | Which comment |
| `journal_type` | text | `personal` / `shared` (for navigation) |
| `is_read` | boolean | Default: false |

#### `quarters`
Named time periods for The Shelf archive.

| Column | Type | Description |
|---|---|---|
| `journal_id` | uuid | |
| `year` | smallint | e.g. 2025 |
| `quarter` | smallint | 1–4 |
| `name` | text | Optional user-set name |

#### `prompts`
Shared writing prompts (seeded by admin).

| Column | Type | Description |
|---|---|---|
| `body` | text | The prompt text |
| `category` | text | `family` / `travel` / `reflection` / `milestone` |
| `tier` | text | `free` / `premium` |

#### `user_prompts`
AI-generated personalized prompts per user.

| Column | Type | Description |
|---|---|---|
| `user_id` | uuid | |
| `body` | text | Generated prompt text |
| `category` | text | |
| `reminder_active` | boolean | |
| `reminder_date` | timestamptz | |

### Data Flow Summary

```
User signs up
  → auth.users created
  → DB trigger: profiles row created
  → DB trigger: journals row created (personal, type='personal')
  → DB trigger: subscriptions row created (tier='free')

User creates entry
  → entries row inserted
  → Media files → Supabase Storage (media bucket)
  → entry_media rows inserted with storage_path

Voice memo recorded
  → Audio → Storage
  → entry_media row inserted (type='audio')
  → App calls transcribe Edge Function
  → Edge Function → OpenAI Whisper → transcript
  → entry_media.transcript updated
  → Supabase Realtime notifies app

User subscribes
  → RevenueCat handles App Store billing
  → RevenueCat fires webhook → revenuecat-webhook Edge Function
  → subscriptions row updated (tier='plus', status='active')
  → App reads updated tier on next launch / refresh

Someone reflects on a shared entry
  → comments row inserted
  → DB trigger: notifications row created for entry author
  → (Optional) push notification sent
```

---

## 7. Build & Deployment

### App Identifiers

| Platform | Identifier |
|---|---|
| iOS Bundle ID | `com.echois.app` |
| Android Package | `com.echois.app` |
| Apple Merchant ID | `merchant.com.echois.app` |
| EAS Project ID | `0ddb80d4-b418-453a-aef2-94e354dc34ed` |
| EAS Slug | `echois` |
| App version | `1.0.0` |

### Environment Variables

Set in `.env.local` for local dev. Production values set in EAS environment and Supabase secrets.

**Client-side (prefixed `EXPO_PUBLIC_` — safe to include in app bundle):**

| Variable | Description |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase anonymous key (public, RLS-protected) |
| `EXPO_PUBLIC_RC_IOS_KEY` | RevenueCat iOS public key |
| `EXPO_PUBLIC_RC_ANDROID_KEY` | RevenueCat Android public key |
| `EXPO_PUBLIC_APP_URL` | Deep link base (`echois://`) |

**Server-side (Supabase Edge Function secrets — never in app code):**

| Secret | Description |
|---|---|
| `ANTHROPIC_API_KEY` | Anthropic Claude API key |
| `OPENAI_API_KEY` | OpenAI Whisper API key |
| `REVENUECAT_WEBHOOK_AUTH_TOKEN` | Bearer token to verify RevenueCat webhooks |
| `LOOPS_API_KEY` | Loops.so transactional email key |
| `STRIPE_SECRET_KEY` | Stripe secret (legacy) |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook verification (legacy) |

### Build Profiles (eas.json)

| Profile | Distribution | Use |
|---|---|---|
| `development` | Internal | Dev client builds for local development |
| `preview` | Internal | TestFlight / internal testing builds |
| `production` | Store | App Store + Google Play submission |

### Build Commands

```bash
# iOS TestFlight / internal preview
eas build --platform ios --profile preview

# iOS App Store production
eas build --platform ios --profile production
eas submit --platform ios --latest

# Android (once Firebase + Play Console setup is complete)
eas build --platform android --profile production
eas submit --platform android --profile production

# Both platforms at once
eas build --platform all --profile production
```

### iOS-Specific Configuration

- **Associated Domains:** `applinks:echois.app` (Universal Links for invite deep links)
- **Permissions used:** Camera, Photo Library, Microphone, Location when in use
- **Encryption:** `ITSAppUsesNonExemptEncryption: false` (no custom encryption)
- **Tablet support:** Disabled (`supportsTablet: false`)

### Android-Specific Configuration

- **Build type:** `app-bundle` (AAB format required for Play Store)
- **Deep links:** App Links configured for `https://echois.app/invite/*` with `autoVerify: true`
- **Google Services:** Requires `google-services.json` from Firebase in project root (gitignored)
- **Play Store submit:** Requires `google-play-service-account.json` in project root (gitignored)

### Post-Schema-Change Requirement

Any time a Supabase migration is applied, types must be regenerated:

```bash
supabase gen types typescript --local > src/types/database.ts
```

### OTA Updates

Expo EAS Update is configured. OTA updates are delivered for JS-only changes without a full App Store review. Updates are scoped to the same `appVersion` (version bump requires a new store build).
