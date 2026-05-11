import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } })

serve(async (req) => {
  const authHeader = req.headers.get('Authorization')
  if (!authHeader) return json({ ok: false, error: 'Unauthorized' }, 401)

  const userSupabase = createClient(
    Deno.env.get('SUPABASE_URL')!,
    Deno.env.get('SUPABASE_ANON_KEY')!,
    { global: { headers: { Authorization: authHeader } } }
  )
  const { data: { user }, error: authError } = await userSupabase.auth.getUser()
  if (authError || !user) return json({ ok: false, error: 'Unauthorized' }, 401)

  const { code } = await req.json()
  if (!code || typeof code !== 'string') return json({ ok: false, error: 'Code is required' }, 400)

  const normalizedCode = code.trim().toUpperCase()

  // 1. Validate code
  const { data: promoCode } = await adminSupabase
    .from('promo_codes')
    .select('*')
    .eq('code', normalizedCode)
    .eq('is_active', true)
    .single()

  if (!promoCode) return json({ ok: false, error: 'Invalid or expired code' })

  if (promoCode.max_uses !== null && promoCode.uses_count >= promoCode.max_uses) {
    return json({ ok: false, error: 'This code has reached its usage limit' })
  }

  // 2. If whitelisted, verify user's email is in beta_testers
  if (promoCode.is_whitelisted) {
    const { data: authUser } = await adminSupabase.auth.admin.getUserById(user.id)
    const email = authUser?.user?.email ?? ''
    const { data: betaTester } = await adminSupabase
      .from('beta_testers')
      .select('email')
      .eq('email', email)
      .maybeSingle()

    if (!betaTester) {
      return json({ ok: false, error: 'This code is not available for your account' })
    }
  }

  // 3. Check for duplicate redemption (UNIQUE constraint is the hard guard; this gives a clean error)
  const { data: existing } = await adminSupabase
    .from('promo_redemptions')
    .select('id')
    .eq('user_id', user.id)
    .eq('code', normalizedCode)
    .maybeSingle()

  if (existing) return json({ ok: false, error: 'You have already redeemed this code' })

  // 4. Extend promo_ends_at
  const { data: sub } = await adminSupabase
    .from('subscriptions')
    .select('promo_ends_at')
    .eq('user_id', user.id)
    .single()

  const base = sub?.promo_ends_at && new Date(sub.promo_ends_at) > new Date()
    ? new Date(sub.promo_ends_at)
    : new Date()
  base.setDate(base.getDate() + promoCode.days_granted)
  const promoEndsAt = base.toISOString()

  await adminSupabase
    .from('subscriptions')
    .update({ promo_ends_at: promoEndsAt, updated_at: new Date().toISOString() })
    .eq('user_id', user.id)

  // 5. Any whitelisted code unlocks beta tester status ($59.99/yr pricing in paywall)
  if (promoCode.is_whitelisted) {
    await adminSupabase
      .from('profiles')
      .update({ is_beta_tester: true })
      .eq('id', user.id)
  }

  // 6. Record redemption and increment uses_count
  await adminSupabase.from('promo_redemptions').insert({ user_id: user.id, code: normalizedCode })
  await adminSupabase
    .from('promo_codes')
    .update({ uses_count: promoCode.uses_count + 1 })
    .eq('code', normalizedCode)

  return json({ ok: true, days_granted: promoCode.days_granted, promo_ends_at: promoEndsAt })
})
