import { useState, useCallback, useMemo } from 'react'
import { entriesService } from '@/services/entries.service'
import { quarterService } from '@/services/quarter.service'
import { useJournalStore, useMemberJournals } from '@/store/journal.store'
import { useSubscription } from '@/hooks/useSubscription'
import { EntryWithMedia } from '@/types/database'

export type MediaFilter = 'photo' | 'audio' | 'written' | 'video'

export type ShelfMonth = {
  month: number       // 0–11
  monthName: string
  entries: EntryWithMedia[]
}

export type ShelfQuarter = {
  year: number
  quarter: 1 | 2 | 3 | 4
  quarterName: string | null
  entries: EntryWithMedia[]
  months: ShelfMonth[]
}

export type ShelfYear = {
  year: number
  quarters: ShelfQuarter[]
}

function getQuarter(date: Date): 1 | 2 | 3 | 4 {
  return (Math.floor(date.getMonth() / 3) + 1) as 1 | 2 | 3 | 4
}

function groupIntoShelf(entries: EntryWithMedia[]): ShelfYear[] {
  const now = Date.now()
  const map = new Map<string, ShelfQuarter>()

  for (const entry of entries) {
    const date = new Date(entry.recorded_at ?? now)
    const year = date.getFullYear()
    const quarter = getQuarter(date)
    const key = `${year}-Q${quarter}`

    if (!map.has(key)) {
      map.set(key, { year, quarter, quarterName: null, entries: [], months: [] })
    }
    map.get(key)!.entries.push(entry)
  }

  // Group entries into months within each quarter
  for (const q of map.values()) {
    const monthMap = new Map<number, EntryWithMedia[]>()
    for (const entry of q.entries) {
      const m = new Date(entry.recorded_at ?? now).getMonth()
      if (!monthMap.has(m)) monthMap.set(m, [])
      monthMap.get(m)!.push(entry)
    }
    q.months = Array.from(monthMap.entries())
      .sort(([a], [b]) => b - a)
      .map(([month, entries]) => ({
        month,
        monthName: new Date(q.year, month, 1).toLocaleString('en-US', { month: 'long' }),
        entries,
      }))
  }

  // Group quarters into years
  const yearMap = new Map<number, ShelfYear>()
  for (const q of map.values()) {
    if (!yearMap.has(q.year)) yearMap.set(q.year, { year: q.year, quarters: [] })
    yearMap.get(q.year)!.quarters.push(q)
  }

  // Sort: years descending, quarters descending within year
  return Array.from(yearMap.values())
    .sort((a, b) => b.year - a.year)
    .map((y) => ({
      ...y,
      quarters: y.quarters.sort((a, b) => b.quarter - a.quarter),
    }))
}

export function useShelf() {
  const { journal } = useJournalStore()
  const memberJournals = useMemberJournals()
  const { canViewArchive } = useSubscription()
  const [allEntries, setAllEntries] = useState<EntryWithMedia[]>([])
  const [journalEntryMap, setJournalEntryMap] = useState<Map<string, Set<string>>>(new Map())
  const [quarterNames, setQuarterNames] = useState<Map<string, string>>(new Map())
  const [isLoading, setIsLoading] = useState(false)
  const [filters, setFilters] = useState<Set<MediaFilter>>(new Set())
  const [journalFilters, setJournalFilters] = useState<Set<string>>(new Set())

  const load = useCallback(async () => {
    if (!journal || !canViewArchive) return
    setIsLoading(true)
    try {
      const sharedJournalIds = memberJournals.map((j) => j.id)
      const allJournalIds = [journal.id, ...sharedJournalIds]

      const [entries, names, entryMap] = await Promise.all([
        entriesService.fetchAllForShelf(allJournalIds),
        quarterService.fetchNames(journal.id),
        entriesService.fetchJournalEntryMap(sharedJournalIds),
      ])

      // Fetch co-author entries that live in shared journals via journal_entries
      // but have journal_id = co-author's personal journal (not in allJournalIds)
      const loadedIds = new Set(entries.map((e) => e.id))
      const extraIds = Array.from(entryMap.keys()).filter((id) => !loadedIds.has(id))
      const extraEntries = await entriesService.fetchByIds(extraIds)

      setAllEntries([...entries, ...extraEntries])
      setJournalEntryMap(entryMap)
      setQuarterNames(names)
    } catch (err) {
      if (__DEV__) console.warn('useShelf load error:', err)
    } finally {
      setIsLoading(false)
    }
  }, [journal, memberJournals, canViewArchive])

  function toggleFilter(f: MediaFilter) {
    setFilters((prev) => {
      const next = new Set(prev)
      next.has(f) ? next.delete(f) : next.add(f)
      return next
    })
  }

  function clearFilters() {
    setFilters(new Set())
  }

  function toggleJournalFilter(journalId: string) {
    setJournalFilters((prev) => {
      const next = new Set(prev)
      next.has(journalId) ? next.delete(journalId) : next.add(journalId)
      return next
    })
  }

  function clearJournalFilters() {
    setJournalFilters(new Set())
  }

  const filteredEntries = useMemo(() => {
    let result = allEntries

    // Apply journal filter — check both journal_id and the junction table map
    // (co-author entries have journal_id = their personal journal, linked via journal_entries)
    if (journalFilters.size > 0) {
      result = result.filter(
        (e) => journalFilters.has(e.journal_id) ||
          Array.from(journalFilters).some((jid) => journalEntryMap.get(e.id)?.has(jid))
      )
    }

    // Apply media filter
    if (filters.size > 0) {
      result = result.filter((e) => {
        if (filters.has('written') && e.entry_media.length === 0) return true
        return e.entry_media.some((m) => filters.has(m.type as MediaFilter))
      })
    }

    return result
  }, [allEntries, filters, journalFilters, journalEntryMap])

  const shelf = useMemo(() => {
    const raw = groupIntoShelf(filteredEntries)
    // Apply custom quarter names
    return raw.map((y) => ({
      ...y,
      quarters: y.quarters.map((q) => ({
        ...q,
        quarterName: quarterNames.get(`${q.year}-Q${q.quarter}`) ?? null,
      })),
    }))
  }, [filteredEntries, quarterNames])

  function updateQuarterName(year: number, quarter: 1 | 2 | 3 | 4, name: string | null) {
    setQuarterNames((prev) => {
      const next = new Map(prev)
      const key = `${year}-Q${quarter}`
      if (name !== null) next.set(key, name)
      else next.delete(key)
      return next
    })
  }

  return {
    shelf,
    isLoading,
    filters,
    toggleFilter,
    clearFilters,
    reload: load,
    hasEntries: allEntries.length > 0,
    journalFilters,
    toggleJournalFilter,
    clearJournalFilters,
    updateQuarterName,
  }
}
