import { useState, useCallback, useEffect } from 'react'
import { entriesService } from '@/services/entries.service'
import { useJournalStore } from '@/store/journal.store'
import { EntryWithMedia } from '@/types/database'
import { supabase } from '@/lib/supabase'

export function useFeed() {
  const {
    journal,
    feedMode,
    activeSharedJournalId,
    feedEntries,
    sharedEntries,
    setFeedEntries,
    setSharedEntries,
    setFeedLoading,
  } = useJournalStore()
  const [isLoading, setIsLoading] = useState(false)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [page, setPage] = useState(0)
  const [hasMore, setHasMore] = useState(true)

  const entries = feedMode === 'personal' ? feedEntries : sharedEntries
  const PAGE_SIZE = 20

  const load = useCallback(
    async (reset = false) => {
      if (!journal) {
        setFeedLoading(false)
        return
      }
      const currentPage = reset ? 0 : page
      if (!reset && isLoading) return

      setIsLoading(true)
      try {
        let data: EntryWithMedia[]

        if (feedMode === 'personal') {
          data = await entriesService.fetchFeed(journal.id, currentPage, PAGE_SIZE)
        } else if (feedMode === 'shared' && activeSharedJournalId) {
          data = await entriesService.fetchSharedJournalFeed(activeSharedJournalId, currentPage, PAGE_SIZE)
        } else {
          // No shared journal selected yet — show empty
          data = []
        }

        if (reset) {
          feedMode === 'personal' ? setFeedEntries(data) : setSharedEntries(data)
          setPage(1)
        } else {
          feedMode === 'personal'
            ? setFeedEntries([...feedEntries, ...data])
            : setSharedEntries([...sharedEntries, ...data])
          setPage((p) => p + 1)
        }

        setHasMore(data.length === PAGE_SIZE)
      } catch (err) {
        setFeedLoading(false)
        throw err
      } finally {
        setIsLoading(false)
      }
    },
    [journal, feedMode, activeSharedJournalId, page, isLoading, feedEntries, sharedEntries, setFeedLoading]
  )

  const refresh = useCallback(async () => {
    setIsRefreshing(true)
    await load(true)
    setIsRefreshing(false)
  }, [load])

  const loadMore = useCallback(() => {
    if (!isLoading && hasMore) load()
  }, [isLoading, hasMore, load])

  return { entries, isLoading, isRefreshing, hasMore, refresh, loadMore, feedMode }
}

export function useDrafts() {
  const { journal, setDrafts } = useJournalStore()
  const drafts = useJournalStore((s) => s.drafts)
  const [isLoading, setIsLoading] = useState(false)

  const load = useCallback(async () => {
    if (!journal) return
    setIsLoading(true)
    try {
      const data = await entriesService.fetchDrafts(journal.id)
      setDrafts(data)
    } finally {
      setIsLoading(false)
    }
  }, [journal, setDrafts])

  return { drafts, isLoading, reload: load }
}

export function useEntry(id: string) {
  const [entry, setEntry] = useState<EntryWithMedia | null>(null)
  const [isLoading, setIsLoading] = useState(true)

  const load = useCallback(async () => {
    setIsLoading(true)
    try {
      const data = await entriesService.fetchEntry(id)
      setEntry(data)
    } finally {
      setIsLoading(false)
    }
  }, [id])

  // Reload when a transcript is written back to any media row for this entry
  useEffect(() => {
    const channel = supabase
      .channel(`entry-transcript-${id}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'entry_media', filter: `entry_id=eq.${id}` },
        (payload) => { if (payload.new?.transcript) load() }
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [id, load])

  return { entry, isLoading, reload: load }
}
