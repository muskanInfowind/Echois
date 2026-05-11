import { create } from 'zustand'
import { Journal, JournalMember, EntryWithMedia } from '@/types/database'

type SharedJournal = Journal & { role: JournalMember['role'] }

interface JournalState {
  // Personal journal (type = 'personal') — always the user's own
  journal: Journal | null
  role: JournalMember['role'] | null

  // Named shared journals the user is an accepted member of
  memberJournals: SharedJournal[]
  // Which shared journal is selected in the "Our journal" feed tab
  activeSharedJournalId: string | null

  // Feed state
  feedEntries: EntryWithMedia[]      // "My journal" entries
  sharedEntries: EntryWithMedia[]    // "Our journal" entries for activeSharedJournalId
  feedMode: 'personal' | 'shared'
  feedLoading: boolean               // true while entries are being fetched for the current mode
  lastTab: 'feed' | 'social' | null

  // Draft state
  drafts: EntryWithMedia[]

  setJournal: (journal: Journal | null) => void
  setRole: (role: JournalMember['role'] | null) => void
  setMemberJournals: (journals: SharedJournal[]) => void
  setActiveSharedJournalId: (id: string | null) => void
  setFeedEntries: (entries: EntryWithMedia[]) => void
  setSharedEntries: (entries: EntryWithMedia[]) => void
  setFeedMode: (mode: 'personal' | 'shared') => void
  setFeedLoading: (loading: boolean) => void
  setLastTab: (tab: 'feed' | 'social') => void
  upsertEntry: (entry: EntryWithMedia) => void
  removeEntry: (id: string) => void
  setDrafts: (drafts: EntryWithMedia[]) => void
  upsertDraft: (draft: EntryWithMedia) => void
  removeDraft: (id: string) => void
  reset: () => void
}

export const useJournalStore = create<JournalState>((set) => ({
  journal: null,
  role: null,
  memberJournals: [],
  activeSharedJournalId: null,
  feedEntries: [],
  sharedEntries: [],
  feedMode: 'personal',
  feedLoading: true,
  lastTab: null,
  drafts: [],

  setJournal: (journal) => set({ journal, feedLoading: true }),
  setRole: (role) => set({ role }),
  setMemberJournals: (memberJournals) => set({ memberJournals }),
  setActiveSharedJournalId: (activeSharedJournalId) => set({ activeSharedJournalId, feedLoading: true }),
  setFeedEntries: (feedEntries) => set({ feedEntries, feedLoading: false }),
  setSharedEntries: (sharedEntries) => set({ sharedEntries, feedLoading: false }),
  setFeedMode: (feedMode) => set((s) => s.feedMode === feedMode ? {} : { feedMode, feedLoading: true }),
  setFeedLoading: (feedLoading) => set({ feedLoading }),
  setLastTab: (lastTab) => set({ lastTab }),

  upsertEntry: (entry) =>
    set((state) => {
      const isPersonal = entry.sharing_scope === 'private'
      const upsertInto = (list: EntryWithMedia[]) => {
        const idx = list.findIndex((e) => e.id === entry.id)
        if (idx === -1) return [entry, ...list]
        const next = [...list]
        next[idx] = entry
        return next
      }
      // Keep feedEntries (personal) and sharedEntries (Our journal) in sync
      return {
        feedEntries:   isPersonal ? upsertInto(state.feedEntries)   : state.feedEntries.filter((e) => e.id !== entry.id),
        sharedEntries: isPersonal ? state.sharedEntries.filter((e) => e.id !== entry.id) : upsertInto(state.sharedEntries),
      }
    }),

  removeEntry: (id) =>
    set((state) => ({
      feedEntries:   state.feedEntries.filter((e) => e.id !== id),
      sharedEntries: state.sharedEntries.filter((e) => e.id !== id),
      drafts:        state.drafts.filter((e) => e.id !== id),
    })),

  setDrafts: (drafts) => set({ drafts }),

  upsertDraft: (draft) =>
    set((state) => {
      const idx = state.drafts.findIndex((d) => d.id === draft.id)
      if (idx === -1) return { drafts: [draft, ...state.drafts] }
      const next = [...state.drafts]
      next[idx] = draft
      return { drafts: next }
    }),

  removeDraft: (id) =>
    set((state) => ({ drafts: state.drafts.filter((d) => d.id !== id) })),

  reset: () =>
    set({
      journal: null,
      role: null,
      memberJournals: [],
      activeSharedJournalId: null,
      feedEntries: [],
      sharedEntries: [],
      feedMode: 'personal',
      feedLoading: true,
      lastTab: null,
      drafts: [],
    }),
}))

// Derived helpers
export const useJournal            = () => useJournalStore((s) => s.journal)
export const useMemberJournals     = () => useJournalStore((s) => s.memberJournals)
export const useActiveSharedJournal = () => useJournalStore((s) => {
  const { memberJournals, activeSharedJournalId } = s
  return memberJournals.find((j) => j.id === activeSharedJournalId) ?? null
})
export const useCanEdit = () => useJournalStore((s) =>
  s.role === 'owner' || s.role === 'co_author'
)
