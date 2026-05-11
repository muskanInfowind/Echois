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

  const { journal_id, email, role } = await req.json()

  if (!journal_id) {
    return new Response(JSON.stringify({ error: 'journal_id is required' }), { status: 400 })
  }

  // Validate role before any DB work
  if (!['co_author', 'connection'].includes(role)) {
    return new Response(JSON.stringify({ error: 'Invalid role' }), { status: 400 })
  }

  // Verify caller is owner or co-author
  const { data: membership } = await adminSupabase
    .from('journal_members')
    .select('role')
    .eq('journal_id', journal_id)
    .eq('user_id', user.id)
    .single()

  if (!membership || !['owner', 'co_author'].includes(membership.role)) {
    return new Response('Forbidden', { status: 403 })
  }

  // Co-authors can only invite connections
  if (membership.role === 'co_author' && role !== 'connection') {
    return new Response('Co-authors can only invite connections', { status: 403 })
  }

  // Check for duplicate active invite (only when email provided)
  if (email) {
    const { data: existing } = await adminSupabase
      .from('invitations')
      .select('id')
      .eq('journal_id', journal_id)
      .eq('email', email)
      .is('accepted_at', null)
      .gte('expires_at', new Date().toISOString())
      .maybeSingle()

    if (existing) {
      return new Response(
        JSON.stringify({ error: 'Active invitation already exists for this email' }),
        { status: 409 }
      )
    }
  }

  // Create invitation
  const { data: invitation, error } = await adminSupabase
    .from('invitations')
    .insert({ journal_id, invited_by: user.id, email: email ?? null, role })
    .select()
    .single()

  if (error) {
    return new Response(JSON.stringify({ error: error.message }), { status: 500 })
  }

  const appUrl = Deno.env.get('APP_URL') ?? 'echois://'
  const inviteUrl = `${appUrl}invite/${invitation.token}?role=${invitation.role}`

  // Fetch sender's display name for email subject/body
  const { data: senderProfile } = await adminSupabase
    .from('profiles')
    .select('display_name')
    .eq('id', user.id)
    .single()
  const senderName = senderProfile?.display_name ?? 'Someone'

  // Send email via Loops when an email address was provided
  const loopsKey = Deno.env.get('LOOPS_API_KEY')
  if (email && loopsKey) {
    try {
      const transactionalId = role === 'co_author'
        ? 'cmnw3slns05w50i1i1iw8djyu'
        : 'cmobsqrj703fy0i1gp4whqzbn'

      console.log('[INVITE EMAIL] Sending to Loops:', JSON.stringify({ transactionalId, email, dataVariables: { inviteURL: inviteUrl, senderName } }))
      const loopsRes = await fetch('https://app.loops.so/api/v1/transactional', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${loopsKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transactionalId,
          email,
          dataVariables: { inviteURL: inviteUrl, senderName },
        }),
      })
      const loopsBody = await loopsRes.text()
      console.log('[INVITE EMAIL] Loops response:', loopsRes.status, loopsBody)
    } catch (emailErr) {
      // Email failure is non-fatal — invitation was created, log and continue
      console.error('[INVITE EMAIL] Failed to send:', emailErr)
    }
  } else if (email) {
    // No Loops key configured — log URL for manual testing
    console.log(`[INVITE EMAIL] To: ${email} | URL: ${inviteUrl} | Role: ${role}`)
  }

  return new Response(
    JSON.stringify({ invitation_id: invitation.id, token: invitation.token, invite_url: inviteUrl }),
    { headers: { 'Content-Type': 'application/json' } }
  )
  } catch (err: any) {
    console.error('[send-invitation] Unhandled error:', err)
    return new Response(
      JSON.stringify({ error: err?.message ?? 'Internal server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})
