import { supabase } from '@/lib/supabase'
import { Entry, EntryWithMedia } from '@/types/database'

const ENTRY_SELECT = `
  *,
  entry_media ( * ),
  entry_tags ( * ),
  profiles!author_id ( display_name, avatar_url ),
  comments ( id, body, created_at, profiles!author_id ( display_name, avatar_url ) )
`

export const entriesService = {
  async fetchFeed(journalId: string, page = 0, pageSize = 20): Promise<EntryWithMedia[]> {
    const from = page * pageSize
    const to = from + pageSize - 1

    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .eq('journal_id', journalId)
      .eq('sharing_scope', 'private')
      .eq('is_draft', false)
      .order('recorded_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return data as EntryWithMedia[]
  },

  /**
   * Fetches entries cross-posted to a named shared journal via journal_entries.
   * Returns entries from all members of the shared journal, sorted newest-first.
   *
   * Uses a two-step query to guarantee correct journal_id filtering —
   * PostgREST embedded-resource filters on joined tables can be unreliable.
   */
  async fetchSharedJournalFeed(sharedJournalId: string, page = 0, pageSize = 20): Promise<EntryWithMedia[]> {
    const from = page * pageSize
    const to = from + pageSize - 1

    const { data: jRows, error: jErr } = await supabase
      .from('journal_entries')
      .select('entry_id')
      .eq('journal_id', sharedJournalId)

    if (jErr) throw jErr
    const entryIds = (jRows ?? []).map((r) => r.entry_id)
    if (!entryIds.length) return []

    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .in('id', entryIds)
      .eq('is_draft', false)
      .order('recorded_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return data as EntryWithMedia[]
  },

  async fetchExtendedFeed(page = 0, pageSize = 20): Promise<EntryWithMedia[]> {
    const from = page * pageSize
    const to = from + pageSize - 1

    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .eq('sharing_scope', 'extended')
      .eq('is_draft', false)
      .order('recorded_at', { ascending: false })
      .range(from, to)

    if (error) throw error
    return data as EntryWithMedia[]
  },

  async countMyEntries(): Promise<number> {
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return 0
    const { count, error } = await supabase
      .from('entries')
      .select('id', { count: 'exact', head: true })
      .eq('author_id', user.id)
      .eq('is_draft', false)
    if (error) throw error
    return count ?? 0
  },

  async fetchEntry(id: string): Promise<EntryWithMedia> {
    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .eq('id', id)
      .single()

    if (error) throw error
    return data as EntryWithMedia
  },

  async fetchAllForShelf(journalIds: string[]): Promise<EntryWithMedia[]> {
    if (!journalIds.length) return []
    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .in('journal_id', journalIds)
      .eq('is_draft', false)
      .order('recorded_at', { ascending: false })

    if (error) throw error
    return data as EntryWithMedia[]
  },

  async fetchByIds(ids: string[]): Promise<EntryWithMedia[]> {
    if (!ids.length) return []
    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .in('id', ids)
      .eq('is_draft', false)
      .order('recorded_at', { ascending: false })
    if (error) throw error
    return data as EntryWithMedia[]
  },

  async countTotal(userId: string): Promise<number> {
    const { count, error } = await supabase
      .from('entries')
      .select('*', { count: 'exact', head: true })
      .eq('author_id', userId)
      .eq('is_draft', false)
    if (error) throw error
    return count ?? 0
  },

  async countThisMonth(userId: string): Promise<number> {
    const start = new Date()
    start.setDate(1)
    start.setHours(0, 0, 0, 0)
    const { count, error } = await supabase
      .from('entries')
      .select('*', { count: 'exact', head: true })
      .eq('author_id', userId)
      .eq('is_draft', false)
      .gte('created_at', start.toISOString())
    if (error) throw error
    return count ?? 0
  },

  async countShared(journalId: string): Promise<number> {
    const { count, error } = await supabase
      .from('entries')
      .select('*', { count: 'exact', head: true })
      .eq('journal_id', journalId)
      .neq('sharing_scope', 'private')
    if (error) throw error
    return count ?? 0
  },

  async createEntry(
    entry: Pick<Entry, 'journal_id' | 'author_id' | 'title' | 'body' | 'is_shared' | 'sharing_scope' | 'location_name' | 'location_lat' | 'location_lng' | 'recorded_at' | 'prompt_id'>
  ): Promise<Entry> {
    const { data, error } = await supabase
      .from('entries')
      .insert(entry)
      .select()
      .single()

    if (error) throw error
    return data
  },

  async updateEntry(id: string, updates: Partial<Entry>): Promise<Entry> {
    const { data, error } = await supabase
      .from('entries')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select()
      .single()

    if (error) throw error
    return data
  },

  async deleteEntry(id: string): Promise<void> {
    // Fetch storage paths before deleting — cascade will remove DB records
    const { data: media, error: mediaError } = await supabase
      .from('entry_media')
      .select('storage_path, thumbnail_path')
      .eq('entry_id', id)
    if (mediaError) throw mediaError

    const { error } = await supabase.from('entries').delete().eq('id', id)
    if (error) throw error

    // Clean up storage files after successful DB delete
    if (media?.length) {
      const paths = media.flatMap((m) =>
        [m.storage_path, m.thumbnail_path].filter(Boolean) as string[]
      )
      if (paths.length) {
        await supabase.storage.from('media').remove(paths).catch(() => { })
      }
    }
  },

  /**
   * Cross-posts an entry to one or more shared journals.
   * Silently ignores duplicates via upsert.
   */
  async shareToJournals(entryId: string, journalIds: string[]): Promise<void> {
    if (!journalIds.length) return
    const { error } = await supabase
      .from('journal_entries')
      .upsert(
        journalIds.map((journal_id) => ({ journal_id, entry_id: entryId })),
        { onConflict: 'journal_id,entry_id', ignoreDuplicates: true }
      )
    if (error) throw error
  },

  /**
   * For a set of shared journal IDs, returns a map of entryId → Set<journalId>.
   * Used by the shelf to filter entries by which shared journal they appear in.
   */
  async fetchJournalEntryMap(sharedJournalIds: string[]): Promise<Map<string, Set<string>>> {
    if (!sharedJournalIds.length) return new Map()
    const { data, error } = await supabase
      .from('journal_entries')
      .select('journal_id, entry_id')
      .in('journal_id', sharedJournalIds)
    if (error) throw error
    const map = new Map<string, Set<string>>()
    for (const row of (data ?? []) as { journal_id: string; entry_id: string }[]) {
      if (!map.has(row.entry_id)) map.set(row.entry_id, new Set())
      map.get(row.entry_id)!.add(row.journal_id)
    }
    return map
  },

  /**
   * Returns the journal_ids of shared journals an entry has been cross-posted to.
   */
  async getEntryJournals(entryId: string): Promise<string[]> {
    const { data, error } = await supabase
      .from('journal_entries')
      .select('journal_id')
      .eq('entry_id', entryId)
    if (error) throw error
    return (data ?? []).map((r: any) => r.journal_id)
  },

  /**
   * Removes an entry from a specific shared journal.
   */
  async unshareFromJournal(entryId: string, journalId: string): Promise<void> {
    const { error } = await supabase
      .from('journal_entries')
      .delete()
      .eq('entry_id', entryId)
      .eq('journal_id', journalId)
    if (error) throw error
  },

  async addTags(entryId: string, tags: string[]): Promise<void> {
    if (!tags.length) return
    const { error } = await supabase
      .from('entry_tags')
      .insert(tags.map((tag) => ({ entry_id: entryId, tag })))
    if (error) throw error
  },

  async removeTags(entryId: string): Promise<void> {
    const { error } = await supabase.from('entry_tags').delete().eq('entry_id', entryId)
    if (error) throw error
  },

  async fetchComments(entryId: string) {
    const { data, error } = await supabase
      .from('comments')
      .select('*, profiles!author_id ( display_name, avatar_url )')
      .eq('entry_id', entryId)
      .order('created_at', { ascending: true })

    if (error) throw error
    return data
  },

  async fetchCommentPreviews(
    entryIds: string[]
  ): Promise<Record<string, { author: string; text: string; totalCount: number }>> {
    if (!entryIds.length) return {}
    const { data, error } = await supabase
      .from('comments')
      .select('entry_id, body, profiles!author_id ( display_name )')
      .in('entry_id', entryIds)
      .order('created_at', { ascending: true })
    if (error) throw error
    const result: Record<string, { author: string; text: string; totalCount: number }> = {}
    for (const row of data ?? []) {
      const id = row.entry_id as string
      if (!result[id]) {
        result[id] = {
          author: (row.profiles as any)?.display_name ?? '',
          text: row.body as string,
          totalCount: 1,
        }
      } else {
        result[id].totalCount++
      }
    }
    return result
  },

  async deleteComment(commentId: string) {
    const { error } = await supabase.from('comments').delete().eq('id', commentId)
    if (error) throw error
  },

  async addComment(entryId: string, authorId: string, body: string, audioPath?: string) {
    const { data, error } = await supabase
      .from('comments')
      .insert({ entry_id: entryId, author_id: authorId, body, audio_path: audioPath ?? null })
      .select()
      .single()

    if (error) throw error

      // Fire-and-forget push to the entry author (skip self-comments — DB trigger handles in-app)
      ; (async () => {
        try {
          const { data: entry } = await supabase.from('entries').select('author_id').eq('id', entryId).single()
          if (!entry || entry.author_id === authorId) {
            console.log('[addComment] Push skipped: self-comment or entry not found')
            return
          }
          console.log(`[addComment] Invoking send-push for user ${entry.author_id}...`)
          const { data: pushResult, error: pushError } = await supabase.functions.invoke('send-push', {
            body: {
              user_id: entry.author_id,
              title: 'New reflection',
              body: 'Someone added a reflection to your memory.',
              notification_type: 'comment',
              data: { entryId },
            },
          })
          if (pushError) {
            console.error('[addComment] send-push invoke error:', pushError)
          } else {
            console.log('[addComment] send-push response:', pushResult)
          }
        } catch (err) {
          console.error('[addComment] Error in push notification block:', err)
        }
      })()

    return data
  },

  async fetchAllTags(journalId: string): Promise<{ tag: string; count: number }[]> {
    const { data, error } = await supabase
      .from('entry_tags')
      .select('tag, entries!inner(journal_id)')
      .eq('entries.journal_id', journalId)

    if (error) throw error

    const counts = new Map<string, number>()
    for (const row of data ?? []) {
      counts.set(row.tag, (counts.get(row.tag) ?? 0) + 1)
    }
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => a.tag.localeCompare(b.tag))
  },

  async renameTag(journalId: string, oldTag: string, newTag: string): Promise<void> {
    const { data: entries, error: eErr } = await supabase
      .from('entries')
      .select('id')
      .eq('journal_id', journalId)

    if (eErr) throw eErr

    const entryIds = (entries ?? []).map((e) => e.id)
    if (!entryIds.length) return

    const { error } = await supabase
      .from('entry_tags')
      .update({ tag: newTag })
      .in('entry_id', entryIds)
      .eq('tag', oldTag)

    if (error) throw error
  },

  async deleteTag(journalId: string, tag: string): Promise<void> {
    const { data: entries, error: eErr } = await supabase
      .from('entries')
      .select('id')
      .eq('journal_id', journalId)

    if (eErr) throw eErr

    const entryIds = (entries ?? []).map((e) => e.id)
    if (!entryIds.length) return

    const { error } = await supabase
      .from('entry_tags')
      .delete()
      .in('entry_id', entryIds)
      .eq('tag', tag)

    if (error) throw error
  },

  async fetchPrompts(tier: 'free' | 'plus') {
    const query = supabase.from('prompts').select('*')
    const { data, error } = tier === 'free'
      ? await query.eq('tier', 'free')
      : await query

    if (error) throw error
    return data
  },

  async saveAsDraft(
    entry: Pick<Entry, 'journal_id' | 'author_id' | 'title' | 'body' | 'is_shared' | 'sharing_scope' | 'location_name' | 'location_lat' | 'location_lng' | 'recorded_at' | 'prompt_id'>
  ): Promise<Entry> {
    const { data, error } = await supabase
      .from('entries')
      .insert({ ...entry, is_draft: true })
      .select()
      .single()
    if (error) throw error
    return data
  },

  async updateDraft(id: string, updates: Partial<Entry>): Promise<Entry> {
    const { data, error } = await supabase
      .from('entries')
      .update({ ...updates, updated_at: new Date().toISOString() })
      .eq('id', id)
      .eq('is_draft', true)
      .select()
      .single()
    if (error) throw error
    return data
  },

  async publishDraft(id: string, sharingScope: 'private' | 'family' | 'extended'): Promise<Entry> {
    const { data, error } = await supabase
      .from('entries')
      .update({
        is_draft: false,
        sharing_scope: sharingScope,
        is_shared: sharingScope !== 'private',
        updated_at: new Date().toISOString(),
      })
      .eq('id', id)
      .eq('is_draft', true)
      .select()
      .single()
    if (error) throw error
    return data
  },

  async fetchDrafts(journalId: string): Promise<EntryWithMedia[]> {
    const { data, error } = await supabase
      .from('entries')
      .select(ENTRY_SELECT)
      .eq('journal_id', journalId)
      .eq('is_draft', true)
      .order('updated_at', { ascending: false })
    if (error) throw error
    return data as EntryWithMedia[]
  },

  // Fire-and-forget: notify all journal members (except author) of a new shared entry
  notifyNewEntry(journalId: string, authorId: string, entryTitle: string | null, entryId?: string) {
    const run = async () => {
      const { data: members } = await supabase
        .from('journal_members')
        .select('user_id')
        .eq('journal_id', journalId)
        .neq('user_id', authorId)
        .not('accepted_at', 'is', null)

      if (!members?.length) return
      const title = 'A new memory was added.'
      const body = entryTitle ? `"${entryTitle}"` : 'Someone added a new entry to your shared journal.'
      for (const m of members) {
        supabase.functions.invoke('send-push', {
          body: { user_id: m.user_id, title, body, notification_type: 'journal_update', data: entryId ? { entryId } : {} },
        }).catch(() => { })
      }
    }
    run().catch(() => { })
  },
}
