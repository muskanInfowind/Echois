import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

serve(async (req) => {
  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) return new Response(JSON.stringify({ error: 'Unauthorized (No header)' }), { status: 200 })
    const userSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()
    if (authError || !user) return new Response(JSON.stringify({ error: 'Unauthorized (Bad JWT)' }), { status: 200 })

    let media_id: string
    try {
      const body = await req.json()
      media_id = body.media_id
    } catch {
      return new Response(JSON.stringify({ error: 'Invalid request body' }), { status: 200 })
    }

    if (!media_id) {
      return new Response(JSON.stringify({ error: 'media_id is required' }), { status: 200 })
    }

    // 1. Fetch media record with entry info
    const { data: media, error: mediaError } = await adminSupabase
      .from('entry_media')
      .select('*, entries!inner(journal_id, author_id)')
      .eq('id', media_id)
      .single()

    if (mediaError || !media) {
      return new Response(JSON.stringify({ error: 'Media not found in DB' }), { status: 200 })
    }

    if (media.type !== 'audio') {
      return new Response(JSON.stringify({ error: 'Not an audio file' }), { status: 200 })
    }

    // 2. Authorization: caller must be the author or a journal member
    const entry = media.entries as { journal_id: string; author_id: string }
    const isAuthor = entry.author_id === user.id

    if (!isAuthor) {
      const { data: membership } = await adminSupabase
        .from('journal_members')
        .select('id')
        .eq('journal_id', entry.journal_id)
        .eq('user_id', user.id)
        .not('accepted_at', 'is', null)
        .maybeSingle()

      if (!membership) {
        return new Response(JSON.stringify({ error: 'Forbidden (Not member)' }), { status: 200 })
      }
    }

    // 3. Gate: voice transcription is Plus+ only — check subscriptions table (same source as app)
    const { data: sub } = await adminSupabase
      .from('subscriptions')
      .select('tier')
      .eq('user_id', entry.author_id)
      .maybeSingle()

    const tier = sub?.tier ?? 'free'
    // TEMPORARILY DISABLED FOR TESTING
    // if (tier === 'free') {
    //   return new Response(JSON.stringify({ error: 'Voice transcription requires a Plus plan' }), { status: 200 })
    // }

    // 4. Download audio from Supabase Storage
    // Strip query params (e.g. ?t=trimStart,trimEnd) that the app appends for trim metadata
    const storagePath = media.storage_path.split('?')[0]

    const { data: fileData, error: downloadError } = await adminSupabase.storage
      .from('media')
      .download(storagePath)

    if (downloadError || !fileData) {
      return new Response(JSON.stringify({ error: 'Failed to download audio from Storage' }), { status: 200 })
    }

    // 5. Send to OpenAI Whisper for transcription
    const openaiKey = Deno.env.get('OPENAI_API_KEY')
    if (!openaiKey) {
      return new Response(
        JSON.stringify({ error: 'Voice transcription is not yet configured (Missing OPENAI_API_KEY).' }),
        { status: 200 }
      )
    }

    const arrayBuffer = await fileData.arrayBuffer()

    // Determine MIME type from storage path extension
    const ext = storagePath.split('.').pop()?.toLowerCase() ?? 'm4a'
    const mimeMap: Record<string, string> = {
      m4a: 'audio/mp4',
      mp4: 'audio/mp4',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      webm: 'audio/webm',
    }
    const mimeType = mimeMap[ext] ?? 'audio/mp4'

    const formData = new FormData()
    formData.append('file', new File([arrayBuffer], `audio.${ext}`, { type: mimeType }))
    formData.append('model', 'whisper-1')
    formData.append('language', 'en')

    const whisperRes = await fetch('https://api.openai.com/v1/audio/transcriptions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${openaiKey}` },
      body: formData,
    })

    if (!whisperRes.ok) {
      const err = await whisperRes.text()
      console.error('[transcribe] Whisper error:', err)
      return new Response(JSON.stringify({ error: `Transcription failed: ${err}` }), { status: 200 })
    }

    const { text: transcript } = await whisperRes.json()

    // 6. Write transcript back to DB
    const { error: updateError } = await adminSupabase
      .from('entry_media')
      .update({ transcript: transcript.trim() })
      .eq('id', media_id)

    if (updateError) {
      console.error('[transcribe] Failed to save transcript:', updateError)
      // Return the transcript anyway so the client can display it
    }

    return new Response(JSON.stringify({ transcript: transcript.trim() }), {
      headers: { 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('[transcribe] Unhandled error:', err)
    return new Response(JSON.stringify({ error: `Internal server error: ${err}` }), { status: 200 })
  }
})
