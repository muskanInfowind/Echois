import { supabase } from '@/lib/supabase'
import { Journal, JournalMember } from '@/types/database'

export const journalService = {
  /**
   * Returns the user's personal journal, creating one on first sign-in if needed.
   * Every user has exactly one personal journal (type = 'personal').
   */
  async getOrCreateJournal(
    userId: string
  ): Promise<{ journal: Journal; role: JournalMember['role'] }> {
    const { data: existing } = await supabase
      .from('journals')
      .select('*')
      .eq('owner_id', userId)
      .eq('type', 'personal')
      .maybeSingle()

    if (existing) return { journal: existing, role: 'owner' }

    const { data: created, error } = await supabase
      .from('journals')
      .insert({ owner_id: userId, name: 'My Journal', type: 'personal' })
      .select()
      .single()

    if (error) throw error
    return { journal: created as Journal, role: 'owner' }
  },

  /**
   * Returns all shared journals the user has accepted membership in,
   * plus their role in each. Excludes the user's personal journal.
   */
  async getMemberJournals(
    userId: string
  ): Promise<Array<Journal & { role: JournalMember['role'] }>> {
    const { data, error } = await supabase
      .from('journal_members')
      .select('role, journals!inner(id, name, owner_id, type, created_at)')
      .eq('user_id', userId)
      .or('accepted_at.not.is.null,role.eq.owner')

    if (error) throw error

    return (data ?? [])
      .filter((m: any) => m.journals?.type === 'shared')
      .map((m: any) => ({ ...m.journals, role: m.role as JournalMember['role'] }))
  },

  /**
   * Creates a new named shared journal (Plus only — enforced by DB trigger).
   * Automatically adds the creator as the owner member.
   */
  async createSharedJournal(userId: string, name: string): Promise<Journal> {
    // Use RPC to create journal + owner membership atomically in one transaction
    const { data: journalId, error: rpcErr } = await supabase
      .rpc('create_shared_journal', { journal_name: name })

    if (rpcErr) throw rpcErr

    const { data: journal, error: fetchErr } = await supabase
      .from('journals')
      .select('*')
      .eq('id', journalId)
      .single()

    if (fetchErr) throw fetchErr
    return journal as Journal
  },

  /**
   * Permanently deletes a shared journal and all its journal_entries rows.
   * Only the owner can do this; enforced by RLS.
   */
  async deleteSharedJournal(journalId: string): Promise<void> {
    const { error } = await supabase
      .from('journals')
      .delete()
      .eq('id', journalId)

    if (error) throw error
  },
}
