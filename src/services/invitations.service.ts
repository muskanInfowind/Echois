import { supabase } from '@/lib/supabase'
import { JournalMember } from '@/types/database'

export const invitationsService = {
  async sendInvitation(journalId: string, email: string, role: 'co_author' | 'connection') {
    // Always refresh the token before invoking — expired tokens cause 401s
    const { data: { session } } = await supabase.auth.getSession()
    const nowSec = Math.floor(Date.now() / 1000)
    if (!session || !session.expires_at || session.expires_at < nowSec + 60) {
      const { error: refreshError } = await supabase.auth.refreshSession()
      if (refreshError) throw new Error('Session expired. Please sign in again.')
    }
    const { data, error } = await supabase.functions.invoke('send-invitation', {
      body: { journal_id: journalId, email, role },
    })
    if (error) {
      let message = error.message
      try {
        const body = await (error as any).context?.json()
        if (body?.error) message = body.error
      } catch { }
      throw new Error(message)
    }
    return data as { invitation_id: string; token: string; invite_url: string }
  },

  async createInviteLink(journalId: string, role: 'co_author' | 'connection') {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) {
      const { data: refreshed, error: refreshError } = await supabase.auth.refreshSession()
      if (refreshError || !refreshed.session) throw new Error('Session expired. Please sign in again.')
    }
    const { data, error } = await supabase.functions.invoke('send-invitation', {
      body: { journal_id: journalId, role },
    })
    if (error) {
      let message = error.message
      try { const p = JSON.parse(message); if (p?.error) message = p.error } catch { }
      throw new Error(message)
    }
    return data as { invitation_id: string; token: string; invite_url: string }
  },

  async acceptInvitation(token: string) {
    const { data, error } = await supabase.functions.invoke('accept-invitation', {
      body: { token },
    })
    if (error) {
      let message = error.message
      try {
        const body = await (error as any).context?.json()
        if (body?.error) message = body.error
      } catch { }
      throw new Error(message)
    }
    return data as { journal_id: string; role: JournalMember['role'] }
  },

  async getMembers(journalId: string) {
    const { data, error } = await supabase
      .from('journal_members')
      .select('*, profiles!user_id ( display_name, avatar_url, id )')
      .eq('journal_id', journalId)

    if (error) throw error
    return data
  },

  async changeMemberRole(journalId: string, userId: string, role: 'co_author' | 'connection') {
    const { error } = await supabase
      .from('journal_members')
      .update({ role })
      .eq('journal_id', journalId)
      .eq('user_id', userId)
      .neq('role', 'owner')

    if (error) throw error
  },

  async removeMember(journalId: string, userId: string) {
    const { error } = await supabase
      .from('journal_members')
      .delete()
      .eq('journal_id', journalId)
      .eq('user_id', userId)
      .neq('role', 'owner')

    if (error) throw error
  },

  async removeCoAuthorFromAllJournals(targetUserId: string): Promise<void> {
    // Fetch all journals the current user owns, then delete the target from all of them.
    // Using owned journal list rather than selectedJournalId avoids silent no-ops when
    // the wrong journal pill is selected or the co-author spans multiple journals.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) throw new Error('Not authenticated')

    const { data: ownedJournals, error: journalError } = await supabase
      .from('journals')
      .select('id')
      .eq('owner_id', user.id)

    if (journalError) throw journalError
    if (!ownedJournals?.length) return

    const { error } = await supabase
      .from('journal_members')
      .delete()
      .in('journal_id', ownedJournals.map((j) => j.id))
      .eq('user_id', targetUserId)
      .neq('role', 'owner')

    if (error) throw error
  },

  async getPendingInvitations(journalId: string) {
    const { data, error } = await supabase
      .from('invitations')
      .select('id, email, token, role, created_at, expires_at')
      .eq('journal_id', journalId)
      .is('accepted_at', null)
      .gte('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data ?? []) as {
      id: string
      email: string | null
      token: string
      role: string
      created_at: string
      expires_at: string
    }[]
  },

  async cancelInvitation(invitationId: string) {
    const { error } = await supabase
      .from('invitations')
      .delete()
      .eq('id', invitationId)

    if (error) throw error
  },

  async notifyRemoval(journalId: string, userId: string, role: 'co_author' | 'connection') {
    const { data: { session } } = await supabase.auth.getSession()
    const nowSec = Math.floor(Date.now() / 1000)
    if (!session || !session.expires_at || session.expires_at < nowSec + 60) {
      await supabase.auth.refreshSession()
    }
    await supabase.functions.invoke('notify-removal', {
      body: { journal_id: journalId, user_id: userId, role },
    })
  },

  async getReceivedPendingInvitations() {
    // Two SELECT policies exist: "Invitees can view" (email match) AND "Inviters can view" (invited_by match).
    // RLS ORs them, so without an explicit filter, senders see their own outgoing invites here too.
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return []
    const { data, error } = await supabase
      .from('invitations')
      .select('id, token, role, email, invited_by, journal_id, created_at, inviter:profiles!invited_by(display_name, avatar_url), journal:journals!journal_id(name)')
      .neq('invited_by', user.id)
      .order('created_at', { ascending: false })

    if (error) throw error
    return (data ?? []) as {
      id: string
      token: string
      role: string
      email: string | null
      invited_by: string
      journal_id: string
      created_at: string
      inviter: { display_name: string; avatar_url: string | null } | null
      journal: { name: string } | null
    }[]
  },

  async declineInvitation(invitationId: string) {
    // RLS policy "Invitees can decline their invitations" allows this
    const { error } = await supabase
      .from('invitations')
      .delete()
      .eq('id', invitationId)

    if (error) throw error
  },

  async removeConnection(myJournalId: string, connectionUserId: string, myUserId: string): Promise<void> {
    // Fetch their personal journal before removing the connection
    const { data: theirJournals } = await supabase
      .from('journals')
      .select('id')
      .eq('owner_id', connectionUserId)
      .eq('type', 'personal')
      .limit(1)

    // Remove them from my personal journal
    await this.removeMember(myJournalId, connectionUserId)

    // Remove me from their personal journal (bidirectional — both rows created on accept)
    if (theirJournals && theirJournals.length > 0) {
      const { error } = await supabase
        .from('journal_members')
        .delete()
        .eq('journal_id', theirJournals[0].id)
        .eq('user_id', myUserId)

      if (error) {
        console.error("Failed to remove connection from their journal:", error)
        throw error
      }
    }
  },

  async leaveJournal(journalId: string, userId: string) {
    const { error } = await supabase
      .from('journal_members')
      .delete()
      .eq('journal_id', journalId)
      .eq('user_id', userId)
      .neq('role', 'owner')

    if (error) throw error
  },

  async getMemberEmail(userId: string): Promise<string | null> {
    const { data, error } = await (supabase.rpc as any)('get_member_email', { target_user_id: userId })
    if (error) return null
    return (data as string | null) ?? null
  },

  async getMemberJournals(userId: string): Promise<{ id: string; name: string; role: string }[]> {
    const { data, error } = await supabase
      .from('journal_members')
      .select('role, journals!journal_id ( id, name, type )')
      .eq('user_id', userId)
    if (error) return []
    return ((data ?? []) as any[])
      .filter((r) => r.journals && r.journals.type !== 'personal')
      .map((r) => ({ id: r.journals.id, name: r.journals.name, role: r.role as string }))
  },
}
