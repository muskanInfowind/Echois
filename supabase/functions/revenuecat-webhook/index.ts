import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const supabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

serve(async (req) => {
  // Verify RevenueCat webhook auth token
  const authHeader = req.headers.get('Authorization')
  const expectedToken = Deno.env.get('REVENUECAT_WEBHOOK_AUTH_TOKEN')

  console.log(`[rc-webhook] Auth checking...`);
  console.log(`[rc-webhook] Received Authorization header: "${authHeader}"`);
  console.log(`[rc-webhook] Expected REVENUECAT_WEBHOOK_AUTH_TOKEN: "${expectedToken}"`);

  if (!expectedToken) {
    console.error(`❌ [rc-webhook] REVENUECAT_WEBHOOK_AUTH_TOKEN environment variable is NOT set in Supabase secrets.`);
    return new Response('Unauthorized - Server Misconfigured', { status: 401 })
  }

  // Support direct token match, "Bearer <token>" match, and strip out Deno/RevenueCat auto-prefix formatting mismatches
  const cleanHeader = authHeader ? authHeader.trim().replace(/^Bearer\s+/i, '') : ''
  const cleanExpected = expectedToken.trim().replace(/^Bearer\s+/i, '')

  const isAuthorized = cleanHeader === cleanExpected;

  if (!isAuthorized) {
    console.error(`❌ [rc-webhook] Token mismatch! Received "${authHeader}" but expected "${expectedToken}" or "Bearer ${expectedToken}"`);
    return new Response('Unauthorized', { status: 401 })
  }

  console.log(`✅ [rc-webhook] Authorization check passed successfully!`);

  let body: { event: Record<string, any> }
  try {
    body = await req.json()
  } catch {
    return new Response('Invalid JSON', { status: 400 })
  }

  const event = body.event
  if (!event?.type || !event?.app_user_id) {
    return new Response('Missing event fields', { status: 400 })
  }

  const userId: string = event.app_user_id
  const expiresAt: string | null = event.expiration_at_ms
    ? new Date(event.expiration_at_ms).toISOString()
    : null

  switch (event.type) {
    case 'INITIAL_PURCHASE':
    case 'RENEWAL':
    case 'TRIAL_CONVERTED': {
      const { error } = await supabase
        .from('subscriptions')
        .update({
          tier: 'plus',
          status: 'active',
          current_period_end: expiresAt,
          rc_app_user_id: userId,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
      if (error) {
        console.error(`[rc-webhook] ${event.type} failed:`, error)
        return new Response(JSON.stringify({ error: error.message || 'Supabase update error' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
      }

      // On first purchase only, credit the referrer with 30 days of promo Plus
      if (event.type === 'INITIAL_PURCHASE') {
        const { data: profile } = await supabase
          .from('profiles')
          .select('referred_by')
          .eq('id', userId)
          .single()

        if (profile?.referred_by) {
          const { data: referrerSub } = await supabase
            .from('subscriptions')
            .select('promo_ends_at')
            .eq('user_id', profile.referred_by)
            .single()

          const base = referrerSub?.promo_ends_at && new Date(referrerSub.promo_ends_at) > new Date()
            ? new Date(referrerSub.promo_ends_at)
            : new Date()
          base.setDate(base.getDate() + 30)

          await supabase
            .from('subscriptions')
            .update({ promo_ends_at: base.toISOString(), updated_at: new Date().toISOString() })
            .eq('user_id', profile.referred_by)
        }
      }
      break
    }

    case 'TRIAL_STARTED': {
      const { error } = await supabase
        .from('subscriptions')
        .update({
          tier: 'plus',
          status: 'trialing',
          trial_ends_at: expiresAt,
          current_period_end: expiresAt,
          rc_app_user_id: userId,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
      if (error) {
        console.error('[rc-webhook] TRIAL_STARTED failed:', error)
        return new Response(JSON.stringify({ error: error.message || 'Supabase update error' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
      }
      break
    }

    case 'TRIAL_CANCELLED':
    case 'CANCELLATION':
    case 'EXPIRATION': {
      const { error } = await supabase
        .from('subscriptions')
        .update({
          tier: 'free',
          status: 'canceled',
          current_period_end: expiresAt,
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
      if (error) {
        console.error(`[rc-webhook] ${event.type} failed:`, error)
        return new Response(JSON.stringify({ error: error.message || 'Supabase update error' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
      }
      break
    }

    case 'BILLING_ISSUE': {
      const { error } = await supabase
        .from('subscriptions')
        .update({
          status: 'past_due',
          updated_at: new Date().toISOString(),
        })
        .eq('user_id', userId)
      if (error) {
        console.error('[rc-webhook] BILLING_ISSUE failed:', error)
        return new Response(JSON.stringify({ error: error.message || 'Supabase update error' }), { status: 500, headers: { 'Content-Type': 'application/json' } })
      }
      break
    }

    case 'TRIAL_WILL_END': {
      // Send reminder email ~72 hours before trial ends via Loops
      try {
        const { data: { user }, error: userErr } = await supabase.auth.admin.getUserById(userId)
        if (userErr || !user?.email) break

        const { data: profile } = await supabase
          .from('profiles')
          .select('display_name')
          .eq('id', userId)
          .single()

        const userFirstName = (profile?.display_name ?? '').split(' ')[0] || 'there'
        const loopsKey = Deno.env.get('LOOPS_API_KEY')
        if (!loopsKey) break

        await fetch('https://app.loops.so/api/v1/transactional', {
          method: 'POST',
          headers: {
            'Authorization': `Bearer ${loopsKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            transactionalId: 'cmnw5c7te001a0i1ib6ncffs',
            email: user.email,
            dataVariables: {
              userFirstName,
              appUrl: 'https://apps.apple.com/app/echois/id0000000000',
            },
          }),
        })
      } catch (err) {
        console.error('[rc-webhook] TRIAL_WILL_END email failed:', err)
      }
      break
    }

    default:
      console.log(`[rc-webhook] Unhandled event type: ${event.type}`)
  }

  return new Response(JSON.stringify({ received: true }), {
    headers: { 'Content-Type': 'application/json' },
  })
})
