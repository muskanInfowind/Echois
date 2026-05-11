import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

serve(async (req) => {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response('Unauthorized', { status: 401 })

    const userSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()
    if (authError || !user) return new Response('Unauthorized', { status: 401 })

    const { target_user_id } = await req.json()
    if (!target_user_id) {
      return new Response(JSON.stringify({ error: 'target_user_id is required' }), { status: 400 })
    }

    // Verify caller shares at least one journal with the target user.
    // Use a regular select (not count/head) for reliability.
    const { data: targetJournals } = await adminSupabase
      .from('journal_members')
      .select('journal_id')
      .eq('user_id', target_user_id)

    const targetJournalIds = (targetJournals ?? []).map((r: any) => r.journal_id)

    if (targetJournalIds.length === 0) {
      return new Response('Forbidden', { status: 403 })
    }

    const { data: shared } = await adminSupabase
      .from('journal_members')
      .select('id')
      .eq('user_id', user.id)
      .in('journal_id', targetJournalIds)
      .limit(1)

    if (!shared?.length) {
      return new Response('Forbidden', { status: 403 })
    }

    const { data: { user: targetUser }, error: userErr } = await adminSupabase.auth.admin.getUserById(target_user_id)
    if (userErr || !targetUser) {
      return new Response(JSON.stringify({ error: 'User not found' }), { status: 404 })
    }

    return new Response(
      JSON.stringify({ email: targetUser.email ?? null }),
      { headers: { 'Content-Type': 'application/json' } }
    )
  } catch (err: any) {
    console.error('[get-user-email] Unhandled error:', err)
    return new Response(
      JSON.stringify({ error: err?.message ?? 'Internal server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})
