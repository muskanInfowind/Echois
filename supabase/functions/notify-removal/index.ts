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

    const { journal_id, user_id, role } = await req.json()

    if (!journal_id || !user_id || !role) {
      return new Response(JSON.stringify({ error: 'journal_id, user_id, and role are required' }), { status: 400 })
    }

    if (!['co_author', 'connection'].includes(role)) {
      return new Response(JSON.stringify({ error: 'Invalid role' }), { status: 400 })
    }

    // Verify caller is owner or co-author of the journal
    const { data: membership } = await adminSupabase
      .from('journal_members')
      .select('role')
      .eq('journal_id', journal_id)
      .eq('user_id', user.id)
      .single()

    if (!membership || !['owner', 'co_author'].includes(membership.role)) {
      return new Response('Forbidden', { status: 403 })
    }

    // Look up removed user's email from auth
    const { data: { user: removedUser }, error: userErr } = await adminSupabase.auth.admin.getUserById(user_id)
    if (userErr || !removedUser?.email) {
      return new Response(JSON.stringify({ error: 'Could not find user' }), { status: 404 })
    }

    // Look up journal name and remover's display name in parallel
    const [journalRes, profileRes] = await Promise.all([
      adminSupabase.from('journals').select('name').eq('id', journal_id).single(),
      adminSupabase.from('profiles').select('display_name').eq('id', user.id).single(),
    ])

    const journalName = journalRes.data?.name ?? 'a journal'
    const senderName = profileRes.data?.display_name ?? 'Someone'
    const loopsKey = Deno.env.get('LOOPS_API_KEY')

    if (loopsKey) {
      const transactionalId = role === 'co_author'
        ? Deno.env.get('LOOPS_REMOVAL_CO_AUTHOR_ID') ?? ''
        : Deno.env.get('LOOPS_REMOVAL_CONNECTION_ID') ?? ''

      if (transactionalId) {
        try {
          await fetch('https://app.loops.so/api/v1/transactional', {
            method: 'POST',
            headers: {
              'Authorization': `Bearer ${loopsKey}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              transactionalId,
              email: removedUser.email,
              dataVariables: { journalName, senderName },
            }),
          })
        } catch (emailErr) {
          console.error('[notify-removal] Failed to send email:', emailErr)
        }
      } else {
        console.log(`[notify-removal] No template ID for role "${role}" — set LOOPS_REMOVAL_CO_AUTHOR_ID or LOOPS_REMOVAL_CONNECTION_ID`)
      }
    } else {
      console.log(`[notify-removal] No LOOPS_API_KEY — would notify ${removedUser.email} of removal from "${journalName}" as ${role}`)
    }

    return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } })
  } catch (err: any) {
    console.error('[notify-removal] Unhandled error:', err)
    return new Response(
      JSON.stringify({ error: err?.message ?? 'Internal server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})
