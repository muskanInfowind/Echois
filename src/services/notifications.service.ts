import { supabase } from '@/lib/supabase'

export type AppNotification = {
  id: string
  type: 'comment' | 'invite_connection' | 'invite_co_author'
  entry_id: string | null
  invitation_id: string | null
  journal_type: 'personal' | 'shared'
  is_read: boolean
  created_at: string
  actor: { display_name: string; avatar_url: string | null } | null
  entry: { title: string | null; body: string | null } | null
  invitation: { token: string; role: string; journal: { name: string } | null } | null
}

export const notificationsService = {
  async fetch(limit = 40): Promise<AppNotification[]> {
    const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString()
    const { data, error } = await supabase
      .from('notifications')
      .select('*, actor:profiles!actor_id(display_name,avatar_url), entry:entries!entry_id(title,body), invitation:invitations!invitation_id(token,role,journal:journals!journal_id(name))')
      .or(`is_read.eq.false,created_at.gte.${sevenDaysAgo}`)
      .order('created_at', { ascending: false })
      .limit(limit)

    if (error) throw error
    return (data ?? []) as unknown as AppNotification[]
  },

  async getUnreadCount(): Promise<number> {
    const { count, error } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('is_read', false)

    if (error) throw error
    return count ?? 0
  },

  async markAllRead(): Promise<void> {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('is_read', false)

    if (error) throw error
  },

  async markRead(id: string): Promise<void> {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', id)

    if (error) throw error
  },
}
