import { supabase } from '@/lib/supabase'
import { Prompt, SavedPrompt, UserPrompt } from '@/types/database'

export type SavedPromptWithBody = SavedPrompt & { prompts: Pick<Prompt, 'body' | 'category'> }

export const promptsService = {
  async fetchBuiltInPrompts(tier: 'free' | 'plus'): Promise<Prompt[]> {
    const query = supabase.from('prompts').select('*')
    const { data, error } = tier === 'free' ? await query.eq('tier', 'free') : await query
    if (error) throw error
    return data ?? []
  },

  async fetchSavedPrompts(): Promise<SavedPromptWithBody[]> {
    const { data, error } = await supabase
      .from('saved_prompts')
      .select('*, prompts(body, category)')
      .order('created_at', { ascending: false })
    if (error) throw error
    return (data ?? []) as SavedPromptWithBody[]
  },

  async savePrompt(promptId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Not authenticated')
    const { error } = await supabase
      .from('saved_prompts')
      .insert({ prompt_id: promptId, user_id: user.id })
    if (error) throw error
  },

  async unsavePrompt(promptId: string): Promise<void> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Not authenticated')
    const { error } = await supabase
      .from('saved_prompts')
      .delete()
      .eq('prompt_id', promptId)
      .eq('user_id', user.id)
    if (error) throw error
  },

  async fetchUserPrompts(): Promise<UserPrompt[]> {
    const { data, error } = await supabase
      .from('user_prompts')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) throw error
    return data ?? []
  },

  async createUserPrompt(
    body: string,
    opts?: {
      reminderType?: 'date' | 'frequency'
      reminderDate?: string
      reminderFreq?: 'daily' | 'weekly' | 'monthly'
      notificationId?: string
      source?: 'user' | 'ai'
    }
  ): Promise<UserPrompt> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Not authenticated')
    const { data, error } = await supabase
      .from('user_prompts')
      .insert({
        user_id: user.id,
        body,
        reminder_type: opts?.reminderType ?? null,
        reminder_date: opts?.reminderDate ?? null,
        reminder_freq: opts?.reminderFreq ?? null,
        notification_id: opts?.notificationId ?? null,
        source: opts?.source ?? 'user',
      })
      .select()
      .single()
    if (error) throw error
    return data
  },

  async deleteUserPrompt(id: string): Promise<void> {
    const { error } = await supabase
      .from('user_prompts')
      .delete()
      .eq('id', id)
    if (error) throw error
  },

  async fetchUserSubjects(): Promise<string[]> {
    const { data } = await supabase
      .from('profiles')
      .select('subjects')
      .maybeSingle()
    return (data?.subjects as string[] | null) ?? []
  },

  async generateAiPrompts(avoid: string[] = []): Promise<string[]> {
    const { data, error } = await supabase.functions.invoke('generate-prompts', {
      body: { avoid },
    })
    if (error) throw error
    return data?.prompts ?? []
  },
}
