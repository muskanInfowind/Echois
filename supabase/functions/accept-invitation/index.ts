import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

serve(async (req) => {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return new Response('Unauthorized', { status: 401 })

  const userSupabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  )
  const { data: { user }, error: authError } = await userSupabase.auth.getUser()
  if (authError || !user) return new Response('Unauthorized', { status: 401 })

  const { token } = await req.json()

  // Look up invitation
  const { data: invitation, error: invError } = await adminSupabase
    .from('invitations')
    .select('*')
    .eq('token', token)
    .is('accepted_at', null)
    .gte('expires_at', new Date().toISOString())
    .single()

  if (invError || !invitation) {
    return new Response(
      JSON.stringify({ error: 'Invitation not found or expired' }),
      { status: 404 }
    )
  }

  // Check user isn't already a member
  const { data: existing } = await adminSupabase
    .from('journal_members')
    .select('id')
    .eq('journal_id', invitation.journal_id)
    .eq('user_id', user.id)
    .maybeSingle()

  if (existing) {
    // Already a member — mark invitation accepted and return success so the
    // notification dismisses cleanly rather than showing an error to the user.
    await adminSupabase
      .from('invitations')
      .update({ accepted_at: new Date().toISOString() })
      .eq('id', invitation.id)
    return new Response(
      JSON.stringify({ journal_id: invitation.journal_id, role: invitation.role }),
      { headers: { 'Content-Type': 'application/json' } }
    )
  }

  // Add to journal_members — check for errors
  const { error: insertError } = await adminSupabase.from('journal_members').insert({
    journal_id: invitation.journal_id,
    user_id: user.id,
    role: invitation.role,
    invited_by: invitation.invited_by,
    accepted_at: new Date().toISOString(),
  })

  if (insertError) {
    console.error('Failed to insert journal member:', insertError)
    const message = insertError.message?.includes('shared journal')
      ? insertError.message
      : 'Failed to accept invitation'
    return new Response(
      JSON.stringify({ error: message }),
      { status: 500 }
    )
  }

  // Record the first person who brought this user to the app (first-inviter wins)
  await adminSupabase
    .from('profiles')
    .update({ referred_by: invitation.invited_by })
    .eq('id', user.id)
    .is('referred_by', null)

  // For connection invites, also add the inviter to the accepter's personal journal
  // so sharing goes both ways (A sees B's shared entries, B sees A's shared entries).
  if (invitation.role === 'connection') {
    const { data: accepterJournal } = await adminSupabase
      .from('journals')
      .select('id')
      .eq('owner_id', user.id)
      .eq('type', 'personal')
      .single()

    if (accepterJournal) {
      const { data: inverseExists } = await adminSupabase
        .from('journal_members')
        .select('id')
        .eq('journal_id', accepterJournal.id)
        .eq('user_id', invitation.invited_by)
        .maybeSingle()

      if (!inverseExists) {
        await adminSupabase.from('journal_members').insert({
          journal_id: accepterJournal.id,
          user_id: invitation.invited_by,
          role: 'connection',
          invited_by: user.id,
          accepted_at: new Date().toISOString(),
        })
      }
    }
  }

  // Mark invitation accepted
  await adminSupabase
    .from('invitations')
    .update({ accepted_at: new Date().toISOString() })
    .eq('id', invitation.id)

  return new Response(
    JSON.stringify({ journal_id: invitation.journal_id, role: invitation.role }),
    { headers: { 'Content-Type': 'application/json' } }
  )
})
