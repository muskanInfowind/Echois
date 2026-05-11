import { serve } from 'https://deno.land/std@0.224.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import Stripe from 'https://esm.sh/stripe@14'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const stripe = new Stripe(Deno.env.get('STRIPE_SECRET_KEY')!, {
  apiVersion: '2024-06-20',
  httpClient: Stripe.createFetchHttpClient(),
})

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

  try {
    // 1. Cancel Stripe subscription if one exists
    const { data: subscription } = await adminSupabase
      .from('subscriptions')
      .select('stripe_subscription_id')
      .eq('user_id', user.id)
      .maybeSingle()

    if (subscription?.stripe_subscription_id) {
      await stripe.subscriptions.cancel(subscription.stripe_subscription_id).catch(() => {
        // Non-fatal — subscription may already be cancelled or test data
      })
    }

    // 2. Collect all entry_media storage paths the user is responsible for:
    //    (a) entries in journals they own
    //    (b) entries they authored in journals they're a member of
    //    Using separate queries to avoid PostgREST nested-filter limitations.
    const ownedJournalPaths = await getMediaPathsForOwnedJournals(user.id)
    const authoredEntryPaths = await getMediaPathsForAuthoredEntries(user.id)

    const allPaths = [...new Set([...ownedJournalPaths, ...authoredEntryPaths])]
    if (allPaths.length > 0) {
      // Remove in batches of 100 (Supabase storage limit per request)
      for (let i = 0; i < allPaths.length; i += 100) {
        const batch = allPaths.slice(i, i + 100)
        const { error: removeError } = await adminSupabase.storage.from('media').remove(batch)
        if (removeError) {
          console.error('Storage remove error (batch):', removeError.message)
          // Continue — orphaned files are preferable to blocking account deletion
        }
      }
    }

    // 3. Delete avatar — list recursively by listing the user folder
    const { data: avatarFiles } = await adminSupabase.storage
      .from('avatars')
      .list(user.id, { limit: 100 })

    if (avatarFiles && avatarFiles.length > 0) {
      const avatarPaths = avatarFiles.map((f: any) => `${user.id}/${f.name}`)
      await adminSupabase.storage.from('avatars').remove(avatarPaths)
    }

    // 4. Explicitly delete the profile row first so the cascade has less work to do.
    //    This avoids "Database error deleting user" from auth.admin.deleteUser
    //    when triggers or constraints interfere with the auto-cascade.
    await adminSupabase.from('profiles').delete().eq('id', user.id)

    // 5. Delete the auth user — any remaining auth-level data is removed here.
    const { error: deleteError } = await adminSupabase.auth.admin.deleteUser(user.id)
    if (deleteError) throw deleteError

    return new Response(JSON.stringify({ success: true }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    return new Response(
      JSON.stringify({ error: err.message ?? 'Failed to delete account' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
})

async function getMediaPathsForOwnedJournals(userId: string): Promise<string[]> {
  const { data: journals } = await adminSupabase
    .from('journals')
    .select('id')
    .eq('owner_id', userId)

  if (!journals || journals.length === 0) return []

  const journalIds = journals.map((j: any) => j.id)

  const { data: entries } = await adminSupabase
    .from('entries')
    .select('id')
    .in('journal_id', journalIds)

  if (!entries || entries.length === 0) return []

  const entryIds = entries.map((e: any) => e.id)
  return getStoragePathsForEntries(entryIds)
}

async function getMediaPathsForAuthoredEntries(userId: string): Promise<string[]> {
  const { data: entries } = await adminSupabase
    .from('entries')
    .select('id')
    .eq('author_id', userId)

  if (!entries || entries.length === 0) return []

  const entryIds = entries.map((e: any) => e.id)
  return getStoragePathsForEntries(entryIds)
}

async function getStoragePathsForEntries(entryIds: string[]): Promise<string[]> {
  if (entryIds.length === 0) return []

  const { data: media } = await adminSupabase
    .from('entry_media')
    .select('storage_path')
    .in('entry_id', entryIds)

  return (media ?? []).map((m: any) => m.storage_path).filter(Boolean)
}
