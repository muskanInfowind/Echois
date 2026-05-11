# Echois — Project Structure

## Quick Start

```bash
# 1. Install dependencies
npm install

# 2. Copy env file and fill in your keys
cp .env.example .env

# 3. Start Supabase locally (requires Supabase CLI)
supabase start
supabase db push

# 4. Start the Expo dev server
npx expo start
```

---

## Full File Tree

```
echois/
│
├── app.json                          # Expo config (permissions, scheme, plugins)
├── package.json                      # Dependencies
├── tsconfig.json                     # TypeScript config with @/ path alias
├── babel.config.js                   # Babel + module-resolver for @/ alias
├── .env.example                      # Required environment variables
│
├── app/                              # Expo Router — file-based navigation
│   ├── _layout.tsx                   # ROOT: auth guard, Stripe provider, session listener
│   │
│   ├── (auth)/                       # Unauthenticated screens
│   │   ├── _layout.tsx               # Stack navigator for auth flow
│   │   ├── login.tsx                 # Email/password sign in
│   │   ├── signup.tsx                # Account creation
│   │   └── onboarding/
│   │       ├── questions.tsx         # 5-step onboarding questionnaire
│   │       ├── permissions.tsx       # Camera, mic, notifications, location
│   │       ├── first-entry.tsx       # First entry prompt screen
│   │       └── paywall.tsx           # Subscription tier selection
│   │
│   ├── (app)/                        # Authenticated tab screens
│   │   ├── _layout.tsx               # Tab navigator (Feed, Shelf, +, Profile)
│   │   ├── feed/
│   │   │   ├── index.tsx             # Personal/Shared story feed (FlashList)
│   │   │   └── [id].tsx              # Entry detail with comments
│   │   ├── shelf/
│   │   │   └── index.tsx             # The Shelf — year/quarter accordion archive
│   │   ├── create.tsx                # Create entry modal (media, text, sharing)
│   │   └── profile/
│   │       ├── index.tsx             # Author profile + settings menu
│   │       └── settings/
│   │           ├── index.tsx         # Edit profile form
│   │           ├── subscription.tsx  # Manage plan + upgrade
│   │           ├── members.tsx       # Manage co-authors + contributors
│   │           └── notifications.tsx # Reminder frequency settings
│   │
│   └── invite/
│       └── [token].tsx               # Deep link handler for invitations
│
├── src/
│   ├── lib/
│   │   ├── supabase.ts               # Supabase client with SecureStore session adapter
│   │   └── stripe.ts                 # Stripe initialization
│   │
│   ├── types/
│   │   └── database.ts               # Full typed DB schema + convenience row types
│   │                                 # (run `supabase gen types` to regenerate)
│   │
│   ├── store/                        # Zustand global state
│   │   ├── auth.store.ts             # session, user, profile, subscription + derived selectors
│   │   └── journal.store.ts          # journal, role, feed entries + upsert/remove helpers
│   │
│   ├── services/                     # All data access — one concern per file
│   │   ├── auth.service.ts           # signUp, signIn, getProfile, updateProfile, completeOnboarding
│   │   ├── entries.service.ts        # fetchFeed, createEntry, updateEntry, fetchComments, addComment
│   │   ├── media.service.ts          # uploadFile, attachMedia, deleteMedia, getSignedUrl, uploadAvatar
│   │   ├── invitations.service.ts    # sendInvitation, acceptInvitation, getMembers, removeMember
│   │   ├── transcription.service.ts  # transcribeMedia, waitForTranscript (Realtime + polling)
│   │   └── payments.service.ts       # subscribe (Stripe PaymentSheet), getSubscription
│   │
│   ├── hooks/                        # React hooks composing services + stores
│   │   ├── useAuth.ts                # useAuthListener (call at root), useAuthActions
│   │   ├── useEntries.ts             # useFeed (pagination + refresh), useEntry
│   │   ├── useShelf.ts               # useShelf (grouping, filtering, accordion data)
│   │   └── useSubscription.ts        # tier, isPremium, isFamily, subscribe, feature flags
│   │
│   └── components/
│       ├── ui/
│       │   ├── Button.tsx            # Primary / secondary / ghost / destructive variants
│       │   └── Input.tsx             # Labelled text input with error state
│       ├── EntryCard.tsx             # Feed card: media thumbnail, title, excerpt, badges
│       ├── MediaViewer.tsx           # Swipeable photo/video/audio viewer with dot indicator
│       └── FeedToggle.tsx            # Mine / Shared pill toggle
│
└── supabase/
    ├── migrations/
    │   └── 001_initial_schema.sql    # Full schema: all tables, RLS policies, triggers, seed prompts
    │
    └── functions/                    # Supabase Edge Functions (Deno/TypeScript)
        ├── transcribe/
        │   └── index.ts              # Audio → Claude → writes transcript to entry_media
        ├── stripe-webhook/
        │   └── index.ts              # Handles subscription lifecycle events → updates subscriptions table
        ├── create-checkout/
        │   └── index.ts              # Creates Stripe PaymentSheet intent for mobile
        ├── send-invitation/
        │   └── index.ts              # Creates invite token + sends email, validates caller role
        ├── accept-invitation/
        │   └── index.ts              # Validates token + adds user to journal_members
        └── send-push/
            └── index.ts              # Sends Expo push notifications via push token
```

---

## Key Patterns

### Auth Guard
The root [app/_layout.tsx](app/_layout.tsx) listens to `supabase.auth.onAuthStateChange` and redirects based on three states:
- No session → `/(auth)/login`
- Session + incomplete onboarding → `/(auth)/onboarding/questions`
- Session + complete onboarding → `/(app)/feed`

### Data Flow
```
Screen
  └── Hook (useEntries, useShelf, etc.)
        └── Service (entries.service.ts, etc.)
              └── Supabase client (lib/supabase.ts)
                    └── Postgres + RLS (enforces privacy automatically)
```

### Privacy Model
RLS policies run on every query. The app never needs to manually filter by user — Supabase does it at the database level. Private entries are invisible to contributors without any application-level checks.

### Tier Gating
```
useSubscription() → { isPremium, isFamily, canUploadVideo, canUseVoice, ... }
```
Use these flags to conditionally render UI. Server-side enforcement is in Edge Functions and (future) storage quota checks.

### Media Upload Flow
```
1. User picks file via expo-image-picker or camera
2. app/create.tsx reads local URI
3. mediaService.uploadFile() → Supabase Storage (private bucket)
4. mediaService.attachMedia() → inserts entry_media row
5. [Audio only] transcriptionService.transcribeMedia() → fires Edge Function
6. Realtime subscription on entry_media → updates UI when transcript ready
```

### Invitation Deep Link Flow
```
Owner sends invite → send-invitation Edge Function → email with echois://invite/{token}
User taps link → app opens at app/invite/[token].tsx
  → if not logged in: redirect to login, then back to invite screen
  → if logged in: accept-invitation Edge Function → journal_members insert
```

---

## Environment Variables

| Variable | Where used |
|---|---|
| `EXPO_PUBLIC_SUPABASE_URL` | Supabase client |
| `EXPO_PUBLIC_SUPABASE_ANON_KEY` | Supabase client (safe to expose) |
| `EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY` | Stripe React Native SDK |
| `SUPABASE_SERVICE_ROLE_KEY` | Edge Functions only (never in app) |
| `STRIPE_SECRET_KEY` | Edge Functions only |
| `STRIPE_WEBHOOK_SECRET` | stripe-webhook Edge Function |
| `STRIPE_PREMIUM_PRICE_ID` | Edge Functions |
| `STRIPE_FAMILY_PRICE_ID` | Edge Functions |
| `ANTHROPIC_API_KEY` | transcribe Edge Function |
| `APP_URL` | send-invitation Edge Function (for deep link) |

---

## Next Steps After Setup

1. **Generate Supabase types** after schema is applied:
   ```bash
   supabase gen types typescript --local > src/types/database.ts
   ```

2. **Configure Supabase Storage buckets** in the dashboard:
   - `media` — private
   - `avatars` — public

3. **Create Stripe products** in Stripe dashboard and copy Price IDs to env

4. **Set Edge Function secrets** via Supabase CLI:
   ```bash
   supabase secrets set ANTHROPIC_API_KEY=sk-...
   supabase secrets set STRIPE_SECRET_KEY=sk_...
   supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
   ```

5. **Configure Google OAuth** in Supabase Auth dashboard + Google Cloud Console

6. **Add app assets** (`assets/icon.png`, `assets/splash.png`, `assets/adaptive-icon.png`)
