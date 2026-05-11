import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

serve(async (req) => {
  // Only callable with the service role key (used by pg_cron via pg_net)
  const authHeader = req.headers.get('Authorization') ?? ''
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  if (authHeader !== `Bearer ${serviceRoleKey}`) {
    return new Response(JSON.stringify({ ok: false, reason: 'Unauthorized' }), { status: 401 })
  }

  const now = new Date()
  const month = now.getUTCMonth() + 1  // 1-based
  const day = now.getUTCDate()
  const thisYear = now.getUTCFullYear()

  // Find all entries whose recorded_at matches today's month+day but from a prior year,
  // joining to the author's profile to check the preference and push token.
  const { data: entries, error } = await adminSupabase
    .from('entries')
    .select('id, title, author_id, recorded_at, profiles!author_id(expo_push_token, notify_on_this_day)')
    .eq('is_draft', false)
    .filter('recorded_at', 'not.is', null)

  if (error) {
    return new Response(JSON.stringify({ ok: false, error: error.message }), { status: 500 })
  }

  // Filter in JS: same month+day, earlier year, user opted in, has push token
  const toNotify = new Map<string, { token: string; title: string | null; year: number }>()
  for (const entry of entries ?? []) {
    const d = new Date(entry.recorded_at)
    if (d.getUTCMonth() + 1 !== month || d.getUTCDate() !== day) continue
    if (d.getUTCFullYear() >= thisYear) continue

    const profile = (entry as any).profiles
    if (!profile?.expo_push_token || profile.notify_on_this_day === false) continue

    // One push per user — prefer the earliest memory if multiple match
    const existing = toNotify.get(entry.author_id)
    if (!existing || d.getUTCFullYear() < existing.year) {
      toNotify.set(entry.author_id, {
        token: profile.expo_push_token,
        title: entry.title,
        year: d.getUTCFullYear(),
      })
    }
  }

  const messages = Array.from(toNotify.values()).map(({ token, title, year }) => {
    const yearsAgo = thisYear - year
    const body = title
      ? `"${title}" — ${yearsAgo} year${yearsAgo === 1 ? '' : 's'} ago today.`
      : `You have a memory from ${yearsAgo} year${yearsAgo === 1 ? '' : 's'} ago today.`
    return { to: token, sound: 'default', title: 'On This Day', body }
  })

  if (messages.length === 0) {
    return new Response(JSON.stringify({ ok: true, sent: 0 }), { headers: { 'Content-Type': 'application/json' } })
  }

  // Expo accepts batches of up to 100
  const chunks: typeof messages[] = []
  for (let i = 0; i < messages.length; i += 100) chunks.push(messages.slice(i, i + 100))

  let sent = 0
  for (const chunk of chunks) {
    await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: { 'Accept': 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify(chunk),
    })
    sent += chunk.length
  }

  return new Response(JSON.stringify({ ok: true, sent }), { headers: { 'Content-Type': 'application/json' } })
})
