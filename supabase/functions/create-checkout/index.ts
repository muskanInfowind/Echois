import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14'

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2024-06-20',
  httpClient: Stripe.createFetchHttpClient(),
})

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const TIER_PRICES: Record<string, string> = {
  plus: Deno.env.get('STRIPE_PLUS_PRICE_ID')!,
}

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

  const { tier } = await req.json()
  const priceId = TIER_PRICES[tier]
  if (!priceId) return new Response('Invalid tier', { status: 400 })

  // Check for existing active subscription
  const { data: sub } = await adminSupabase
    .from('subscriptions')
    .select('stripe_customer_id, tier, status')
    .eq('user_id', user.id)
    .single()

  if (sub?.status === 'active' && sub.tier === tier) {
    return new Response('Already subscribed to this tier', { status: 409 })
  }

  let customerId = sub?.stripe_customer_id

  if (!customerId) {
    const customer = await stripe.customers.create({
      email: user.email,
      metadata: { supabase_user_id: user.id },
    })
    customerId = customer.id

    // Upsert the customer ID — handles case where subscriptions row doesn't exist yet
    const { error: upsertError } = await adminSupabase
      .from('subscriptions')
      .upsert(
        { user_id: user.id, stripe_customer_id: customerId, tier: 'free', status: 'inactive' },
        { onConflict: 'user_id' }
      )

    if (upsertError) {
      console.error('Failed to save customer ID:', upsertError)
      return new Response('Failed to initialize subscription record', { status: 500 })
    }
  }

  // Create ephemeral key for PaymentSheet
  const ephemeralKey = await stripe.ephemeralKeys.create(
    { customer: customerId },
    { apiVersion: '2024-06-20' }
  )

  // Create a recurring subscription (incomplete until payment confirms).
  // Expanding latest_invoice.payment_intent gives us the client_secret for PaymentSheet.
  const subscription = await stripe.subscriptions.create({
    customer: customerId,
    items: [{ price: priceId }],
    payment_behavior: 'default_incomplete',
    payment_settings: { save_default_payment_method: 'on_subscription' },
    expand: ['latest_invoice.payment_intent'],
    metadata: { tier, supabase_user_id: user.id },
  })

  const invoice = subscription.latest_invoice as Stripe.Invoice
  const paymentIntent = invoice.payment_intent as Stripe.PaymentIntent

  if (!paymentIntent?.client_secret) {
    return new Response('Failed to create payment intent', { status: 500 })
  }

  return new Response(
    JSON.stringify({
      client_secret: paymentIntent.client_secret,
      customer_id: customerId,
      ephemeral_key: ephemeralKey.secret,
    }),
    { headers: { 'Content-Type': 'application/json' } }
  )
})
