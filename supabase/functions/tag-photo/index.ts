import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

serve(async (req) => {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })
    const userSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()
    if (authError || !user) return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401 })

    const { media_id } = await req.json()
    if (!media_id) return new Response(JSON.stringify({ error: 'media_id required' }), { status: 400 })

    // 1. Fetch media record — verify it's a photo owned by this user's entry
    const { data: media, error: mediaError } = await adminSupabase
      .from('entry_media')
      .select('*, entries!inner(author_id)')
      .eq('id', media_id)
      .single()

    if (mediaError || !media) {
      return new Response(JSON.stringify({ error: 'Media not found' }), { status: 404 })
    }
    if (media.type !== 'photo') {
      return new Response(JSON.stringify({ error: 'Not a photo' }), { status: 400 })
    }
    if (media.entries.author_id !== user.id) {
      return new Response(JSON.stringify({ error: 'Forbidden' }), { status: 403 })
    }

    const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY')
    if (!anthropicKey) {
      return new Response(JSON.stringify({ error: 'Vision not configured' }), { status: 503 })
    }

    // 2. Get a short-lived signed URL for the photo
    // Strip query params (e.g. ?t=trimStart,trimEnd) that the app may append
    const storagePath = media.storage_path.split('?')[0]

    const { data: signedData, error: signedError } = await adminSupabase.storage
      .from('media')
      .createSignedUrl(storagePath, 180) // 3 min: covers download + Claude call

    if (signedError || !signedData) {
      return new Response(JSON.stringify({ error: 'Could not sign URL' }), { status: 500 })
    }

    // 3. Download the image and convert to base64
    const imgRes = await fetch(signedData.signedUrl)
    if (!imgRes.ok) {
      return new Response(JSON.stringify({ error: 'Could not fetch image' }), { status: 500 })
    }
    const imgBuffer = await imgRes.arrayBuffer()
    const bytes = new Uint8Array(imgBuffer)
    let binaryString = ''
    for (let i = 0; i < bytes.length; i++) binaryString += String.fromCharCode(bytes[i])
    const base64Image = btoa(binaryString)
    const contentType = imgRes.headers.get('content-type') ?? 'image/jpeg'

    // 4. Send to Claude Vision — ask for a concise, searchable description
    const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 200,
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'image',
                source: { type: 'base64', media_type: contentType, data: base64Image },
              },
              {
                type: 'text',
                text: 'Describe this photo in 1-2 sentences focusing on what is depicted: people, objects, setting, activities, and mood. Be concise and factual. Do not mention image quality or format.',
              },
            ],
          },
        ],
      }),
    })

    if (!claudeRes.ok) {
      const err = await claudeRes.text()
      console.error('Claude Vision error:', err)
      return new Response(JSON.stringify({ error: 'Vision analysis failed' }), { status: 500 })
    }

    const claudeData = await claudeRes.json()
    const description: string = claudeData.content?.[0]?.text?.trim() ?? ''

    if (!description) {
      return new Response(JSON.stringify({ error: 'Empty description returned' }), { status: 500 })
    }

    // 5. Store the description back on the media row
    const { error: updateError } = await adminSupabase
      .from('entry_media')
      .update({ ai_description: description })
      .eq('id', media_id)

    if (updateError) {
      console.error('DB update error:', updateError)
      return new Response(JSON.stringify({ error: 'Failed to save description' }), { status: 500 })
    }

    return new Response(JSON.stringify({ description }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('tag-photo error:', err)
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500 })
  }
})
