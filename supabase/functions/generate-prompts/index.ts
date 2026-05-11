import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const adminSupabase = createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS })
  }

  try {
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS })
    }

    const userSupabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: authHeader } } }
    )
    const { data: { user }, error: authError } = await userSupabase.auth.getUser()
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Unauthorized' }), { status: 401, headers: CORS })
    }

    // Fetch the user's profile to personalize prompts
    const { data: profile } = await adminSupabase
      .from('profiles')
      .select('display_name, motivation, capture_style, subjects')
      .eq('id', user.id)
      .single()

    const anthropicKey = Deno.env.get('ANTHROPIC_API_KEY')
    if (!anthropicKey) {
      return new Response(JSON.stringify({ error: 'AI not configured' }), { status: 503, headers: CORS })
    }

    // Sanitize profile fields to prevent prompt injection
    function sanitize(value: unknown, maxLen = 120): string {
      if (typeof value !== 'string') return ''
      return value.replace(/[\n\r]/g, ' ').replace(/[<>]/g, '').trim().slice(0, maxLen)
    }

    // Known onboarding category subjects — anything else is a custom name (person/place)
    const PREDEFINED_SUBJECTS = new Set([
      'Family', 'Parenthood', 'Travel', 'Food & Cooking',
      'Career', 'Fitness', 'Pets', 'Nature', 'Friends', 'Creativity',
    ])

    const rawSubjects: string[] = Array.isArray(profile?.subjects)
      ? (profile.subjects as unknown[]).filter((v): v is string => typeof v === 'string').map((v) => sanitize(v)).filter(Boolean)
      : []

    const categorySubjects = rawSubjects.filter((s) => PREDEFINED_SUBJECTS.has(s))
    const namedSubjects = rawSubjects.filter((s) => !PREDEFINED_SUBJECTS.has(s))

    // Build a personalization context from the profile
    const parts: string[] = []
    const displayName = sanitize(profile?.display_name)
    const motivation = sanitize(profile?.motivation)
    if (displayName) parts.push(`Their name: ${displayName}`)
    if (motivation) parts.push(`Why they journal: ${motivation}`)
    if (categorySubjects.length) parts.push(`Topics they care about: ${categorySubjects.join(', ')}`)
    if (namedSubjects.length) parts.push(`Important people or places in their life (treat as humans/places — do NOT assume species or role): ${namedSubjects.join(', ')}`)
    const context = parts.length > 0 ? parts.join('\n') : 'A person who wants to capture meaningful memories.'

    // Log context for debugging (visible in Supabase function logs)
    console.log('[generate-prompts] user:', user.id, '| context:', context)

    const systemPrompt = `You are a thoughtful journal prompt writer for a private family memory app called Echois. Generate warm, emotionally resonant prompts that help people capture real moments and memories.

Prompts should:
- Be short (one sentence, under 20 words)
- Feel personal and inviting, not clinical
- Focus on sensory memories, relationships, or specific moments in time
- Use "you" not "I"
- End with a question mark if it is a question, or a period if it is a statement or invitation
- Spread across different topics from the person's context — do not fixate on one subject
- Be broad enough to stay accurate: do NOT assume specific details you cannot verify (e.g. if a topic includes a name, write warmly about that person without assuming their role, age, or species)
- Every refresh should produce noticeably different prompts — vary the topic, tone, and angle each time

Return ONLY a JSON array of exactly 5 prompt strings. No other text.`

    // Accept prompts to avoid so Claude generates fresh ones on refresh
    let avoidSection = ''
    try {
      const body = await req.clone().json().catch(() => ({}))
      const avoid: string[] = Array.isArray(body?.avoid) ? body.avoid : []
      if (avoid.length > 0) {
        avoidSection = `\n\nDo NOT repeat or closely paraphrase any of these prompts that were already shown:\n${avoid.map((p: string) => `- ${p}`).join('\n')}`
      }
    } catch { /* no body is fine */ }

    const userMessage = `Generate 5 personalized journal prompts for this person:\n${context}${avoidSection}`

    const claudeRes = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'x-api-key': anthropicKey,
        'anthropic-version': '2023-06-01',
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: 'claude-haiku-4-5-20251001',
        max_tokens: 512,
        system: systemPrompt,
        messages: [{ role: 'user', content: userMessage }],
      }),
    })

    if (!claudeRes.ok) {
      const err = await claudeRes.text()
      console.error('Claude error:', err)
      return new Response(JSON.stringify({ error: 'AI generation failed' }), { status: 500, headers: CORS })
    }

    const claudeData = await claudeRes.json()
    const raw = claudeData.content?.[0]?.text ?? '[]'

    let prompts: string[]
    try {
      prompts = JSON.parse(raw)
      if (!Array.isArray(prompts)) throw new Error('Not an array')
    } catch {
      // Try extracting JSON array from response if Claude added extra text
      try {
        const match = raw.match(/\[[\s\S]*\]/)
        prompts = match ? JSON.parse(match[0]) : []
      } catch {
        prompts = []
      }
    }

    // Sanitize — keep only non-empty strings, max 5
    prompts = prompts
      .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
      .slice(0, 5)

    return new Response(JSON.stringify({ prompts }), {
      headers: { ...CORS, 'Content-Type': 'application/json' },
    })
  } catch (err) {
    console.error('generate-prompts error:', err)
    return new Response(JSON.stringify({ error: 'Internal server error' }), { status: 500, headers: CORS })
  }
})
