# Echois — Developer Guide

A complete reference for engineers joining the project. Read this before touching the codebase.

---

## 1. What Is Echois

Echois is a private memory archive — a place for people to document life through photo, video, writing, and voice, and revisit those memories without the noise of social media.

**The problem it solves:** Memory capture is fragmented. Photos live in the camera roll, notes in a notes app, voice memos somewhere else, videos in iCloud. Camera rolls have become overwhelming repositories rather than meaningful archives. Most journaling apps try to motivate with guilt ("don't forget these precious years"), which creates pressure instead of reducing friction.

**The solution:** One place to capture in whatever format is easiest in the moment. A quiet, editorial experience designed for revisiting — not broadcasting.

**Who it's for:**
- Primary: parents documenting family life
- Secondary: travelers, couples, students documenting personal chapters

**Design ethos:** Private first. Entries are private by default. Social interaction is invitation-only — no public discovery, no follower counts, no likes. The social layer exists to let a grandparent add a voice memory to a photo, not to build an audience.

---

## 2. Brand Voice

The tone is warm, unhurried, and intimate. Never clinical, never pushy, never breathless.

Write like a trusted friend who happens to have great taste — observant, thoughtful, specific. The product should feel like it respects the user's time and emotional space.

**Rules:**
- Verbs over nouns. "Document", "capture", "revisit" — not "management", "solution", "platform".
- Short sentences. White space in prose mirrors white space in the UI.
- Never guilt-driven. No "don't forget", no "you haven't journaled in X days."
- Entries are **memories**, not posts. The feed is a **story**. Comments are **Reflections**. The archive is **The Shelf**. Co-contributors are **connections** or **co-authors** — never followers or friends.
- Prompts invite, never demand. "What happened today that surprised you?" — not "Log today's events."
- Error messages: calm and specific. "We couldn't save that entry — try again." Not "Error 500."
- Empty states: one Fraunces serif line that opens a door + one Inter line of context + one action button. Example: *"Your story starts here."* / "Create your first memory." / [button]
- Paywall copy: lead with what unlocks, not what's missing. Never list restrictions — list possibilities.

---

## 3. Design System

**Aesthetic references:** NYT app (feed layout, auth screen), VSCO (spacing, restraint), Day One (settings structure). Never playful, colorful, illustrated, or cartoon.

### Colors

| Token | Hex | Use |
|---|---|---|
| `bg` | `#F5F0E8` | All screen backgrounds (warm parchment) |
| `surface` | `#FFFFFF` | Cards, modals, input fields |
| `ink` | `#141414` | Primary text, primary buttons |
| `inkSecondary` | `#6B6660` | Dates, metadata, captions |
| `inkTertiary` | `#ABABAB` | Placeholders, disabled state |
| `border` | `#E2DDD6` | Dividers, input borders |
| `taupe` | `#B8AFA0` | Tags, pills, secondary badges |
| `terracotta` | `#6B1414` | **Premium badge + unread dot ONLY** — nowhere else |

No yellow, blue, or green anywhere in the UI.

### Typography

| Token | Face | Weight | Use |
|---|---|---|---|
| `display` | Fraunces 700 Italic | Entry titles, drop caps |
| `heading` | Fraunces 700 Italic | Screen headers, section titles |
| `subheading` | Fraunces 600 Roman | Section labels, card headers |
| `body` | Inter 400 | Body text, paragraph content |
| `ui` | Inter 500 | Buttons, labels, nav |
| `uiBold` | Inter 700 | Bold UI labels |
| `meta` | Inter 400 + tracking + UPPERCASE | Dates, tags |
| `serif` | Fraunces 400 Roman | Secondary serif use |

### Wordmark
`EchOis.` — Fraunces bold italic, capital O (not zero), with period. Used on splash, auth screens, feed header. Never alter the casing or remove the period.

### Feed Card Grid
NYT-style mixed layout:
- Row 1: Full-width hero (4:3)
- Row 2: Two half-width cards
- Row 3: Full-width portrait (3:4)
- Row 4: Two half-width cards
- Repeat

Fraunces bold italic title below image. Meta-style date above title. No card borders — whitespace separates.

### Navigation
4 tabs: Feed, Shelf, Create (+), Profile. Icons only — no labels. Thin stroke (not filled). Active: `#141414` / Inactive: `#ABABAB`. Tab bar separated by hairline only, no shadow.

### Spacing
- Horizontal screen margin: 20px
- Card padding: 16px
- Section gap: 32px
- Generous vertical breathing room — never feel dense

---

## 4. Subscription Tiers

All tier gating goes through `useSubscription()` at `src/hooks/useSubscription.ts`. Never hardcode tier strings in components.

### Free
- 10 entries/month, 1 photo/entry, written entries only
- No voice, video, tags, or archive access
- **Can be invited as a co-author to someone else's shared journal** — they can write entries and see the shared feed, but cannot create their own shared journal or invite others
- The Plus requirement is on the journal *owner*, not the invitee

### Plus — $7.99/mo or $74.99/yr
- Unlimited entries
- Up to 5 photos per entry
- Up to 2 videos per entry
- Voice memos + auto-transcription
- Tags
- The Shelf (archive)
- 25GB storage
- Can create shared journals, invite co-authors and connections

### Beta Plus — $59.99/yr (lifetime locked-in)
- Same features as Plus, permanently locked-in price for two groups:
  - **Active beta testers**: redeem `BETA365` → 1 year of Plus free, then $59.99/yr forever
  - **Pre-launch subscribers** (waitlist): redeem `FOUNDING` → 30 days of Plus free, then $59.99/yr forever
- Both codes are whitelisted — only emails in the `beta_testers` table can redeem them
- Redeeming either code sets `is_beta_tester = true` on the profile, which makes the paywall show the `beta_plus` RevenueCat offering
- Requires manual setup before it works: App Store Connect product + Google Play product + RevenueCat `beta_plus` offering pointing to those products

### Promotional Plus
- Tracked as `promo_ends_at` (timestamptz) on the `subscriptions` table
- Active independently of billing — a user can have both active RC entitlement and an active promo
- Earned via referral program (referrer gets +30 days per new subscriber they brought in) or promo codes
- App checks RC entitlements first, then falls back to promo: `isPlus = rcIsPlus || hasPromo`

### RevenueCat
RevenueCat is the source of truth for entitlements. The DB `tier` field is a fallback updated by webhook. On mount, the app syncs RC entitlements into the store to handle webhook delays. Do not rely on DB `tier` alone.

### Family Tier
The original product spec described a Family tier. This has been collapsed into Plus in the current implementation — RevenueCat has Free and Plus only.

---

## 5. User Roles

Roles are enforced at the database level via Supabase RLS policies. App-level checks are secondary.

| Role | Who | Permissions |
|---|---|---|
| `owner` | Journal creator | Full permissions — create, edit, delete entries, manage members |
| `co_author` | Invited collaborator (Plus only to invite) | Create, edit, delete own entries in shared journal |
| `connection` | Invited viewer | View shared entries, add Reflections (comments) |

**Important RLS rule:** Shared journal members are stored in `journal_members` with a reference to the *shared* journal. They are never members of the personal journal. RLS policies for shared content must check both `entries.journal_id` (home journal) AND the `journal_entries` junction table (cross-posted). Getting this wrong is the most common source of permission bugs — see `LEARNINGS.md`.

---

## 6. All Shipped Features

*As of iOS build #17, May 2026.*

### Entries & Media
- Create entries with any combination of: text, photos (up to 5, Plus), videos (up to 2, Plus), voice memo
- Camera returns video duration in **seconds**; gallery returns it in **milliseconds** — these are not interchangeable
- Voice memo auto-transcription: audio uploaded to Supabase Storage → `transcribe` Edge Function → Claude API → transcript written back to `entry_media.transcript` → Realtime updates UI
- Draft mode: entries created as drafts, published via `DraftPublishBar` component
- Prompts: three tabs — For You (AI-generated, Plus only), Saved (bookmarked), Custom (user-written)
- Location tagging: optional, reverse-geocoded, US state/country suffix stripped in display
- Tags (Plus only)
- Edit and delete: author only — being a co-author on the journal is not sufficient
- Every entry has a `selected_for_print` boolean column — required, never omit from schema

### Feed
- Personal feed (My Journal) and shared feed (Our Journal) with toggle
- Mixed NYT-style card grid layout
- Entries grouped by date
- Filter by author in shared feed
- Author names and comment author names are tappable → opens member info sheet
- Raised first letter on body text: Fraunces 29px, inline in the body `Text` (not a drop cap layout)
- Tapping the people icon opens a members sheet showing journal members; tapping a member shows their detail inline without closing the modal

### Social / Connections
- Connection invites: bidirectional — both users added to each other's personal journal as `connection`
- Co-author invites: invitee added to the shared journal as `co_author`
- Invite links include `?role=co_author` or `?role=connection` for role-specific error messages
- Reflections (comments) on shared entries, with swipe-to-delete on your own
- Members screen (`app/(app)/profile/settings/members.tsx`): manage co-authors, connections, pending outgoing invites, received invitations, swipe-to-remove rows
- "Add Connection" shortcut from co-author rows (sends connection invite without leaving the screen)
- "Invite Connection from Co-Authors" suggestion list in the connection invite form
- After invite sent: button becomes "Pending", member disappears from suggestions
- Separate "Pending Invites" section in Connections tab

### Notifications
- In-app bell icon on Feed and Social headers with unread dot (terracotta)
- Push notification types: Shared Journal Updates, Reflections (comments on your entries), On This Day
- On This Day: Edge Function + `pg_cron` job runs at 9am daily, queries entries from prior years on the same calendar date
- Notification preferences are type-aware — disabling Shared Journal Updates doesn't affect Reflection pushes
- Local reminder notifications (daily/weekly): must use `Notifications.SchedulableTriggerInputTypes` enum — using `as any` cast silently fails on device

### Archive — The Shelf
- Plus only
- Quarterly view: year → quarter → entries
- Includes entries from both personal journal and co-authored shared journals
- Filters: all, photos, video, audio, written
- Journal filter (pill selector)

### Profile & Settings
- Display name, avatar, bio, journaling motivation
- Notification preferences per type
- Subscription screen: upgrade flow (RevenueCat), "Manage on App Store" / "Manage on Google Play"
- Members management (full co-author and connection management)
- Email & Password settings (labelled "Email & Password" — not "Reset Password")

### Referral Program
- `profiles.referred_by` is set the first time a new user accepts any invitation — first inviter wins, never overwritten
- When a referred user subscribes to Plus (`INITIAL_PURCHASE` RC webhook), the referrer's `promo_ends_at` extends +30 days
- Stacks: each new referral extends from the current `promo_ends_at`, not from today

### Beta & Founding Promo Codes
- Two whitelisted codes, both gated to emails in the `beta_testers` table:
  - `BETA365` — 365 days free Plus (for active beta testers)
  - `FOUNDING` — 30 days free Plus (for pre-launch subscribers / waitlist)
- `redeem-promo` Edge Function: validates code → checks whitelist if `is_whitelisted` → prevents double redemption → extends `promo_ends_at` → sets `is_beta_tester = true` for any whitelisted code → increments `uses_count`
- Setting `is_beta_tester = true` is what unlocks the `beta_plus` RevenueCat offering ($59.99/yr) in the paywall
- "Have a promo code?" link on paywall opens inline input
- To add a beta tester or pre-launch subscriber: `INSERT INTO beta_testers (email) VALUES ('...');`
- Non-whitelisted codes (e.g. influencer codes) can be created without whitelist: `INSERT INTO promo_codes (code, days_granted) VALUES ('INFLUENCER30', 30);`

### Auth
- Email/password and Google OAuth
- 8-question onboarding questionnaire sets profile and seeds AI prompt context
- `clearStaleSession`: signs out on 4xx auth errors or `{user: null, error: null}` — never on network errors
- Pending invite token is preserved through the auth flow and processed after login completes

---

## 7. Technical Architecture

### Stack
| Layer | Technology |
|---|---|
| Mobile | React Native (Expo SDK 54), Expo Router (file-based routing) |
| State | Zustand (`auth.store.ts`, `journal.store.ts`) |
| Backend | Supabase — Postgres, Storage, Realtime, Edge Functions (Deno) |
| Payments | RevenueCat (IAP) |
| AI | Anthropic Claude API (transcription, prompt generation) |
| Crash reporting | Sentry (source maps on production builds) |
| Push | Expo Push Notifications (APNs / FCM) |
| Transactional email | Loops |

### Data Flow — Non-Negotiable
```
Screen → Hook (src/hooks/) → Service (src/services/) → Supabase client (src/lib/supabase.ts)
```
Never call Supabase directly from a screen component. Every data operation goes through a service. Hooks compose services with Zustand state and expose clean interfaces to screens.

### Auth Guard
Three-state routing lives exclusively in `app/_layout.tsx`:
- No session → `/(auth)/login`
- Session + onboarding incomplete → `/(auth)/onboarding/questions`
- Session + onboarding complete → `/(app)/feed`

Do not add auth checks anywhere else.

### Privacy — RLS First
Never add `where author_id = auth.uid()` filters in service files. Supabase RLS enforces privacy at the database level automatically. If data is leaking, fix the RLS policy in a migration — not the query.

### Secrets
All secrets (`ANTHROPIC_API_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `STRIPE_SECRET_KEY`, RC keys) live in Edge Functions and EAS secrets only. Never in `src/` or `app/`.

### No Server
There is no Express or Node server. All business logic runs in Supabase Edge Functions. Do not suggest adding one.

---

## 8. File Structure

| Path | Purpose |
|---|---|
| `app/` | Expo Router screens (file = route) |
| `app/(auth)/` | Unauthenticated flow: login, signup, onboarding |
| `app/(app)/` | Authenticated tabs: feed, shelf, create, profile |
| `app/invite/[token].tsx` | Deep link invite handler |
| `src/lib/` | Supabase client, RevenueCat init |
| `src/types/database.ts` | DB types + custom aliases — see warning below |
| `src/store/` | Zustand stores |
| `src/services/` | All data access — one file per concern |
| `src/hooks/` | React hooks composing services + stores |
| `src/components/` | Shared UI components |
| `supabase/migrations/` | SQL schema migrations (numbered sequentially) |
| `supabase/functions/` | Edge Functions (Deno/TypeScript) |
| `docs/` | This guide, handoff notes, known issues, build status |

---

## 9. Database Tables

| Table | Purpose |
|---|---|
| `profiles` | User display name, avatar, bio, motivation, `referred_by` (uuid), `is_beta_tester` (bool) |
| `journals` | Personal (one per user, type='personal') and shared journals, `owner_id` |
| `journal_members` | Role membership: `owner` / `co_author` / `connection`, `accepted_at` |
| `journal_entries` | Junction table: entry cross-posted to a shared journal |
| `entries` | All entries — `author_id`, `journal_id`, `sharing_scope`, `is_draft`, `is_shared`, `selected_for_print` |
| `entry_media` | Photos / videos / audio — `type`, `storage_path`, `transcript`, `duration_s`, `thumbnail_path` |
| `entry_tags` | Tags per entry (Plus only) |
| `comments` | Reflections — `author_id`, `entry_id`, `body`, `transcript`, `audio_path` |
| `invitations` | `token`, `role`, `email`, `invited_by`, `accepted_at`, `expires_at` |
| `subscriptions` | `tier`, `status`, `promo_ends_at`, `rc_app_user_id`, `trial_ends_at`, `current_period_end` |
| `notifications` | In-app notification log per user, `notification_type`, `read_at` |
| `prompts` | Built-in and user-saved prompts |
| `promo_codes` | `code`, `days_granted`, `is_whitelisted`, `max_uses`, `uses_count` |
| `promo_redemptions` | `user_id + code` UNIQUE — prevents double redemption |
| `beta_testers` | Email whitelist for `BETA365`, `FOUNDING`, and any future whitelisted codes (service role only). Used for both active beta testers and pre-launch subscribers. |

---

## 10. Edge Functions

All located in `supabase/functions/`. Deployed with `supabase functions deploy <name>`.

| Function | What it does |
|---|---|
| `send-invitation` | Creates invite row, sends email via Loops, returns invite URL with `?role=` |
| `accept-invitation` | Validates token, inserts `journal_members` rows, sets `referred_by` on profile |
| `revenuecat-webhook` | Handles RC events: `INITIAL_PURCHASE` extends referrer promo, `RENEWAL`/`CANCELLATION` updates DB tier |
| `transcribe` | Receives audio path, calls Claude API, writes transcript to `entry_media.transcript` |
| `send-push` | Sends FCM/APNs push via Expo, checks per-user `notification_type` preferences |
| `on-this-day` | Triggered by `pg_cron` at 9am daily — finds entries from prior years on same date, sends push |
| `redeem-promo` | Validates and redeems promo codes, extends `promo_ends_at`, sets `is_beta_tester` |
| `notify-removal` | Sends push notification when a member is removed from a journal |
| `generate-prompts` | Claude-powered AI prompt generation for Plus users |

---

## 11. Critical Rules for Development

These are the things that have burned us. Read `LEARNINGS.md` for full context on each.

**Schema & Types**
- `src/types/database.ts` contains both auto-generated types AND hand-crafted aliases (`EntryWithMedia`, `Subscription`, `Profile`, etc.). Running `supabase gen types` overwrites the entire file and loses the custom aliases. **Always restore from git first, then hand-edit to add new columns. Never generate fresh.**
- `selected_for_print` must exist on every `entries` row — never omit from schema or INSERT statements.
- Always add `DROP POLICY IF EXISTS` before `CREATE POLICY` in migrations — Postgres has no `CREATE POLICY IF NOT EXISTS`.

**RLS & Shared Journals**
- Shared journal members are stored in `journal_members` against the *shared* journal ID. They are never members of the personal journal.
- When writing RLS policies for shared content, always check both `entries.journal_id` (home journal) AND the `journal_entries` junction table. Missing the junction check is the most common RLS bug.
- Entry limits (`countThisMonth`, `countTotal`) must filter by `author_id` — relying on RLS visibility inflates counts for shared journal members who can see others' entries.

**React Native Gotchas**
- `flex: 1` on a `Text` component collapses to zero height unless the parent has `flexDirection: 'row'`.
- Never nest `TouchableOpacity` inside `TouchableOpacity` for semantically different actions. Use a `View` row with sibling touchables — the responder system misroutes touches in nested touchables.
- Two `Modal` components cannot reliably stack on iOS. If navigation between two sheets is needed, implement it as inline page state within a single modal.

**Expo & Supabase**
- Expo notifications: use `Notifications.SchedulableTriggerInputTypes.DAILY` / `.WEEKLY` enum values. An `as any` cast silently fails on device — the scheduler won't recognize the trigger type.
- Supabase JS v2 admin API: `getUserByEmail` does not exist. Only `getUserById`, `listUsers`, `createUser`, `deleteUser`. To look up by email, use a `SECURITY DEFINER` SQL function.
- `supabase gen types` sometimes appends a CLI update notice to stdout. Always check the last 10 lines of the generated file before using it.

**Auth**
- `clearStaleSession` must only sign out on 4xx auth errors or `{user: null, error: null}` — never on network errors. Supabase returns `{user: null, error: AuthError(401)}` for deleted user JWTs, not null/null.
- `TOKEN_REFRESHED` auth events should not trigger `loadUserData` — it can clear profile mid-flow.

---

## 12. Known Bugs — Do Not Retry

These have been fully investigated and are accepted as-is.

### Feed layout hop + empty state flash
**Symptom:** Switching between My Journal and Our Journal causes a visible layout jump. The empty state ("Your story begins here") briefly flashes before entries load.

**Root cause:** JS→native bridge latency. Even with atomic Zustand state updates and Reanimated UI-thread opacity, the native layer may paint in separate frames. This cannot be fully eliminated from JavaScript.

**Approaches tried (all failed):** FlashList key remount, setIsTransitioning during render, absolute-positioned skeleton overlay, atomic feedLoading in Zustand, scrollToOffset(0), inline View opacity, Reanimated useSharedValue with onBeforeModeChange callback.

**Status:** Accepted. Do not retry without a native module approach (moving the list outside the React tree entirely).

---

## 13. Pending Work

### Blocked on manual steps (user action required)
- **Android build**: Firebase project + `google-services.json` + SHA-256 fingerprint + Play Console app entry. See `docs/android-setup.md`.
- **Universal Links**: Cloudflare Worker needs to be deployed to `echois.app`. See `docs/universal-links.md`.
- **Beta pricing**: $59.99/yr product needs to be created in App Store Connect + Google Play + RevenueCat `beta_plus` offering.
- **Beta testers**: Approved testers added to DB via `INSERT INTO beta_testers (email) VALUES ('...')`.

### Needs verification on real device
- Voice memo transcription end-to-end: create voice entry → wait 15s → open detail → transcript should appear below audio player.
- On This Day push notifications (requires entries from prior years on same date).

### App Store
- Screenshots, app description, keywords, and privacy nutrition labels not yet submitted for App Review.

---

## 14. Future Roadmap

### Printed Quarterly Magazine (next major feature)
The print feature is the primary revenue opportunity beyond subscriptions. Every entry has `selected_for_print` (bool) on the row — the schema is already prepared. The Shelf already groups by year → quarter. The next step is:
1. A "Print" UI in The Shelf where users curate entries for a quarter
2. A layout editor (or auto-layout via template) producing a magazine-style PDF
3. A Stripe-powered print order flow (physical magazine shipped per quarter)
4. Priority print export as a Plus perk

### Handwriting Transcription
Premium feature: user uploads a handwriting sample → Claude generates journal entries styled in their handwriting.

### Email Digests to Connections
Periodic "moments you missed" summaries sent to connections/co-authors.

### Web Version
Journal editing, archive browsing, and magazine layout editing on web.

---

## 15. Common Commands

```bash
# Start dev server
npx expo start

# Type-check
npx tsc --noEmit

# Regenerate DB types (read warning in Section 11 first)
supabase gen types typescript --local > src/types/database.ts

# Apply migrations locally
supabase db push

# Deploy a single Edge Function
supabase functions deploy <function-name>

# Set Edge Function secrets
supabase secrets set ANTHROPIC_API_KEY=sk-...

# Build for TestFlight
eas build --platform ios --profile preview

# Build for App Store
eas build --platform ios --profile production

# Submit to App Store Connect
eas submit --platform ios --latest
```

---

## 16. Key Files to Read First

Before making changes, read these:

| File | Why |
|---|---|
| `LEARNINGS.md` | Every bug we've hit, its root cause, and the fix. Read before attempting anything. |
| `CLAUDE.md` | Patterns, constraints, and hard rules for this codebase. |
| `docs/handoff.md` | Full history of what's been built, session by session. |
| `src/hooks/useSubscription.ts` | All tier gating — the single source of truth for feature flags. |
| `src/types/database.ts` | DB types + custom aliases — handle with care (see Section 11). |
| `supabase/migrations/` | Full schema history in order. |
