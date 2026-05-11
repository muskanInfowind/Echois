import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send'

interface PushPayload {
  user_id: string
  title: string
  body: string
  notification_type?: 'journal_update' | 'comment'
  data?: Record<string, unknown>
}

serve(async (req) => {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response(JSON.stringify({ ok: false, reason: 'Unauthorized' }), { status: 401 })
  const userSupabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  )
  const { data: { user }, error: authError } = await userSupabase.auth.getUser()
  if (authError || !user) return new Response(JSON.stringify({ ok: false, reason: 'Unauthorized' }), { status: 401 })

  const payload: PushPayload = await req.json()
  const { user_id, title, body, notification_type, data } = payload

  // Security: verify the caller shares a journal with the target user
  const { data: sharedJournals } = await adminSupabase
    .from('journal_members')
    .select('journal_id')
    .eq('user_id', user.id)
    .not('accepted_at', 'is', null)

  const callerJournalIds = (sharedJournals ?? []).map((r: { journal_id: string }) => r.journal_id)

  if (callerJournalIds.length > 0) {
    const { data: targetMembership } = await adminSupabase
      .from('journal_members')
      .select('id')
      .eq('user_id', user_id)
      .in('journal_id', callerJournalIds)
      .limit(1)
      .maybeSingle()

    if (!targetMembership) {
      return new Response(JSON.stringify({ ok: false, reason: 'Forbidden' }), { status: 403 })
    }
  } else {
    return new Response(JSON.stringify({ ok: false, reason: 'Forbidden' }), { status: 403 })
  }

  // Get Expo push token and notification preferences
  const { data: profile } = await adminSupabase
    .from('profiles')
    .select('expo_push_token, notify_sharing_updates, notify_comments')
    .eq('id', user_id)
    .single()

  if (!profile?.expo_push_token) {
    return new Response(JSON.stringify({ ok: false, reason: 'No push token' }), { status: 200 })
  }

  if (notification_type === 'journal_update' && profile.notify_sharing_updates === false) {
    return new Response(JSON.stringify({ ok: false, reason: 'User opted out' }), { status: 200 })
  }
  if (notification_type === 'comment' && profile.notify_comments === false) {
    return new Response(JSON.stringify({ ok: false, reason: 'User opted out' }), { status: 200 })
  }

  const message = {
    to: profile.expo_push_token,
    sound: 'default',
    title,
    body,
    data: data ?? {},
  }

  const response = await fetch(EXPO_PUSH_URL, {
    method: 'POST',
    headers: {
      'Accept': 'application/json',
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(message),
  })

  const result = await response.json()
  return new Response(JSON.stringify({ ok: true, result }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
