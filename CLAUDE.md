# Echois

Personal memory archive. React Native (Expo) + Supabase + Stripe + Claude.
Full product spec: `PRODUCT_SPEC.md`. Full architecture: `ARCHITECTURE.md`.

---
## Project Context

**CRITICAL WORKFLOW:**
1.  Before suggesting any approach, read LEARNINGS.md to see what we've already tried that didn't work.
2. After any failed attempt, dead end, or error, immediately update LEARNINGS.md with:
    - What approach was tried
    - Why it failed (specific error/reason)
    - What to do instead

## Project Layout

| Path | Purpose |
|---|---|
| `app/` | Expo Router screens (file = route) |
| `app/(auth)/` | Unauthenticated flow: login, signup, onboarding |
| `app/(app)/` | Authenticated tabs: feed, shelf, create, profile |
| `app/invite/[token].tsx` | Deep link invite handler |
| `src/lib/` | Supabase client, Stripe init |
| `src/types/database.ts` | Generated DB types — do not hand-edit |
| `src/store/` | Zustand stores (auth, journal) |
| `src/services/` | All data access — one file per concern |
| `src/hooks/` | React hooks composing services + stores |
| `src/components/` | Shared UI components |
| `supabase/migrations/` | SQL schema migrations |
| `supabase/functions/` | Edge Functions (Deno/TypeScript) |

---

## Patterns — Always Follow These

### Data Flow
Every screen must follow this chain. Never call Supabase directly from a screen.
```
Screen → Hook (src/hooks/) → Service (src/services/) → supabase client (src/lib/supabase.ts)
```

### Auth Guard
Three-state routing lives in `app/_layout.tsx` only. Do not add auth checks elsewhere.
- No session → `/(auth)/login`
- Session + onboarding incomplete → `/(auth)/onboarding/questions`
- Session + onboarding complete → `/(app)/feed`

### Privacy via RLS
Never add `where user_id = X` filters in service files. Supabase RLS enforces privacy at the DB level automatically. If data is leaking, fix the RLS policy in `supabase/migrations/`, not the query.

### Tier Gating
Always use `useSubscription()` from `src/hooks/useSubscription.ts` for feature flags:
```typescript
const { isPlus, isFamily, canUploadVideo, canUseVoice, canUseTags, canViewArchive, maxPhotosPerEntry } = useSubscription()
```
Never hardcode tier strings in components. Tiers are: `free` / `plus` / `family`.

### Media Upload
```
expo-image-picker / camera → mediaService.uploadFile() → Supabase Storage
→ mediaService.attachMedia() → entry_media row
→ [audio only] transcriptionService.transcribeMedia() → Edge Function → Claude
→ Realtime on entry_media.transcript → update UI
```

---

## Common Commands

```bash
# Start dev server
npx expo start

# Type-check
npx tsc --noEmit

# Regenerate DB types after any schema change
supabase gen types typescript --local > src/types/database.ts

# Apply migrations locally
supabase db push

# Deploy a single Edge Function
supabase functions deploy transcribe

# Set Edge Function secrets
supabase secrets set ANTHROPIC_API_KEY=sk-...
supabase secrets set STRIPE_SECRET_KEY=sk_...
supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...
```

---

## Design & Build Workflow

When building or modifying any non-trivial code (scripts, features, refactors), follow this loop:

1. **Write/edit the code** — Make your changes.
2. **Code Review** — Spawn code-reviewer subagent with the changed file(s). It reports issues back — it does NOT fix anything itself.
3. **Fix** — The parent agent (you) reads the review and applies all fixes.
4. **Ship** — Only after review passes.

---

## Dev Workflow

Follow this order every time a new feature is built:

1. **Get data model approval first.** Before writing any UI, confirm the schema and data flow are correct.
2. **Build UI statically.** Wire up screens with hardcoded/mock data before connecting to Supabase.
3. **Wire data after UI is approved.** Connect services and hooks only once the static UI looks right.
4. **One feature at a time.** Complete and test a feature fully before starting the next.
5. **Commit after every completed feature.** Never commit broken or half-finished code.

---

## Operating Principles

1. **Reuse before creating.** Check `src/services/` and `src/hooks/` for existing implementations before writing new ones.
2. **Secrets belong in Edge Functions only.** Never access `ANTHROPIC_API_KEY`, `STRIPE_SECRET_KEY`, or `SUPABASE_SERVICE_ROLE_KEY` from `src/`. Those live in `supabase/functions/` only.
3. **Regen types after schema changes.** Any edit to `supabase/migrations/` must be followed by running the type generation command above.
4. **Self-anneal.** When something breaks: fix it, test it, then update this file with what you learned.
5. **Edge Functions are the only backend.** There is no Express/Node server. All business logic runs in `supabase/functions/`. Do not suggest adding one.

---

## Hard Constraints

- Never bypass RLS with `service_role` key from app code
- Never add `author_id = auth.uid()` application-level filters — RLS handles this
- Never store any secret key in `src/` or `app/` — Edge Functions only
- Never skip `supabase gen types` after a migration
- `selected_for_print` must exist on every entry row — never omit from schema
- Free tier: max 1 photo/entry, max 10 entries/month — enforced by DB trigger
- Plus tier: max 5 photos/entry
- Voice transcription is Plus+ only — always gate with `useSubscription().canUseVoice`
- Tags and archive (The Shelf) are Plus+ only — gate with `canUseTags` and `canViewArchive`
