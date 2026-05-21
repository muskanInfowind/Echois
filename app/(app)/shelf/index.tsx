import { useEffect, useState, useMemo, useRef } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, ScrollView,
  Modal, TextInput, Pressable, Alert,
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { Image } from 'expo-image'
import { useShelf, MediaFilter } from '@/hooks/useShelf'
import { useSubscription } from '@/hooks/useSubscription'
import { useMemberJournals, useJournal, useJournalStore } from '@/store/journal.store'
import { useAuthStore } from '@/store/auth.store'
import { quarterService } from '@/services/quarter.service'
import { mediaService } from '@/services/media.service'
import { invitationsService } from '@/services/invitations.service'
import { EntryWithMedia } from '@/types/database'
import { colors, fonts, spacing } from '@/lib/theme'

const MEDIA_FILTERS: { label: string; value: MediaFilter | null }[] = [
  { label: 'All Media', value: null },
  { label: 'Written', value: 'written' },
  { label: 'Voice', value: 'audio' },
  { label: 'Photos', value: 'photo' },
  { label: 'Video', value: 'video' },
]

const ALL_MEDIA_VALUES: MediaFilter[] = ['photo', 'written', 'audio', 'video']

const QUARTER_RANGES: Record<1 | 2 | 3 | 4, string> = {
  1: 'Jan–Mar',
  2: 'Apr–Jun',
  3: 'Jul–Sep',
  4: 'Oct–Dec',
}

type ViewMode = 'list' | 'grid'

export default function ShelfScreen() {
  const router = useRouter()
  const { canViewArchive } = useSubscription()
  const memberJournals = useMemberJournals()
  const { setMemberJournals } = useJournalStore()
  const { user } = useAuthStore()
  const journal = useJournal()
  const { shelf, isLoading, filters, toggleFilter, clearFilters, reload, journalFilters, toggleJournalFilter, clearJournalFilters, hasEntries, updateQuarterName } = useShelf()

  const now = new Date()
  const currentYear = now.getFullYear()
  const currentQuarter = Math.floor(now.getMonth() / 3) + 1 as 1 | 2 | 3 | 4

  const [selectedYear, setSelectedYear] = useState<number>(currentYear)
  const [selectedQuarter, setSelectedQuarter] = useState<1 | 2 | 3 | 4>(currentQuarter)
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const [activeTags, setActiveTags] = useState<Set<string>>(new Set())
  const yearScrollRef = useRef<ScrollView>(null)
  const [renaming, setRenaming] = useState<{ year: number; quarter: 1 | 2 | 3 | 4; current: string } | null>(null)
  const [renameText, setRenameText] = useState('')
  const [searchQuery, setSearchQuery] = useState('')
  const [showSearch, setShowSearch] = useState(false)
  const searchRef = useRef<TextInput>(null)

  useEffect(() => { reload() }, [reload])

  // Scroll year tabs to show the most recent (rightmost) year on load
  useEffect(() => {
    if (shelf.length > 0) {
      yearScrollRef.current?.scrollToEnd({ animated: false })
    }
  }, [shelf.length])

  function selectYear(year: number) {
    setSelectedYear(year)
    const firstQ = shelf.find((s) => s.year === year)?.quarters[0]?.quarter
    if (firstQ) setSelectedQuarter(firstQ)
  }

  const hasAnyFilter = journalFilters.size > 0 || filters.size > 0 || activeTags.size > 0

  function resetAllFilters() {
    clearJournalFilters()
    clearFilters()
    setActiveTags(new Set())
  }

  function confirmLeaveJournal(journalId: string, journalName: string) {
    Alert.alert('Leave Journal', `Leave "${journalName}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: () => {
          Alert.alert('Are you sure?', 'You will no longer see entries from this shared journal.', [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Leave Journal',
              style: 'destructive',
              onPress: async () => {
                if (!user) return
                try {
                  await invitationsService.leaveJournal(journalId, user.id)
                  setMemberJournals(memberJournals.filter((j) => j.id !== journalId))
                  if (journalFilters.has(journalId)) toggleJournalFilter(journalId)
                } catch {
                  Alert.alert('Error', 'Could not leave journal. Please try again.')
                }
              },
            },
          ])
        },
      },
    ])
  }

  function startRename(year: number, quarter: 1 | 2 | 3 | 4, currentName: string | null) {
    setRenameText(currentName ?? '')
    setRenaming({ year, quarter, current: currentName ?? '' })
  }

  async function saveRename() {
    if (!renaming || !journal) return
    const name = renameText.trim() || null
    await persistQuarterName(renaming.year, renaming.quarter, name)
  }

  async function clearQuarterName() {
    if (!renaming || !journal) return
    await persistQuarterName(renaming.year, renaming.quarter, null)
  }

  async function persistQuarterName(year: number, quarter: 1 | 2 | 3 | 4, name: string | null) {
    if (!journal) return
    try {
      await quarterService.setName(journal.id, year, quarter, name)
      updateQuarterName(year, quarter, name)
    } catch {
      Alert.alert('Could not save name', 'Please try again.')
    } finally {
      setRenaming(null)
    }
  }

  function handleJournalFilter(journalId: string) {
    const wouldBeActive = new Set(journalFilters)
    wouldBeActive.has(journalId) ? wouldBeActive.delete(journalId) : wouldBeActive.add(journalId)
    if (memberJournals.every((j) => wouldBeActive.has(j.id))) {
      clearJournalFilters()
      return
    }
    toggleJournalFilter(journalId)
  }

  function handleMediaFilter(value: MediaFilter | null) {
    if (value === null) {
      clearFilters()
      return
    }
    // If this toggle would make all 3 selected, treat as "All"
    const wouldBeActive = new Set(filters)
    wouldBeActive.has(value) ? wouldBeActive.delete(value) : wouldBeActive.add(value)
    if (ALL_MEDIA_VALUES.every((v) => wouldBeActive.has(v))) {
      clearFilters()
      return
    }
    toggleFilter(value)
  }

  const yearData = shelf.find((y) => y.year === selectedYear)
  const quarterData = yearData?.quarters.find((q) => q.quarter === selectedQuarter)

  const visibleQuarters = ([1, 2, 3, 4] as const).filter((q) => {
    if (selectedYear < currentYear) return true
    return q <= currentQuarter
  })

  // Collect all entries for the selected quarter (pre-tag-filter)
  const quarterEntries = quarterData?.months.flatMap((m) => m.entries) ?? []

  // All entries across entire shelf — used for search
  const allEntries = useMemo(
    () => shelf.flatMap((y) => y.quarters.flatMap((q) => q.months.flatMap((m) => m.entries))),
    [shelf]
  )

  // All unique tags in this quarter
  const quarterTags = useMemo(() => {
    const set = new Set<string>()
    quarterEntries.forEach((e) => e.entry_tags.forEach((t) => set.add(t.tag)))
    return Array.from(set).sort()
  }, [quarterEntries])

  // Search mode: filter all entries by query
  const searchResults = useMemo(() => {
    if (!searchQuery.trim()) return []
    const q = searchQuery.toLowerCase()
    return allEntries.filter((e) =>
      (e.title?.toLowerCase().includes(q)) ||
      (e.body?.toLowerCase().includes(q)) ||
      (e.location_name?.toLowerCase().includes(q)) ||
      e.entry_tags.some((t) => t.tag.toLowerCase().includes(q)) ||
      e.entry_media.some((m) => (m as any).ai_description?.toLowerCase().includes(q))
    )
  }, [searchQuery, allEntries])

  if (!canViewArchive) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <View style={styles.header}>
          <View style={styles.headerTop}>
            <View style={styles.headerSpacer} />
            <View style={styles.headerCenter}>
              <Image source={require('../../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
              <Text style={styles.sectionName}>Shelf</Text>
            </View>
            <View style={styles.headerSpacer} />
          </View>
        </View>
        <View style={styles.emptyShelf}>
          <Ionicons name="library-outline" size={44} color={colors.ink} style={styles.emptyOrnament} />
          <View style={styles.emptyRule} />
          <Text style={styles.emptyHeadline}>Your memories, organized.</Text>
          <Text style={styles.emptySub}>Browse your entire archive by year and quarter with Echois Plus.</Text>
          <TouchableOpacity
            style={styles.emptyBtn}
            onPress={() => router.push('/(app)/profile/settings/subscription')}
            activeOpacity={0.85}
          >
            <Text style={styles.emptyBtnLabel}>Upgrade to Plus.</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  // Apply tag filter on top of media filter
  const quarterDisplayEntries = activeTags.size > 0
    ? quarterEntries.filter((e) => e.entry_tags.some((t) => activeTags.has(t.tag)))
    : quarterEntries

  const displayEntries = (showSearch && searchQuery.trim()) ? searchResults : quarterDisplayEntries

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* ── Sticky header nav ── */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <TouchableOpacity
            style={styles.headerSpacer}
            hitSlop={8}
            activeOpacity={0.7}
            onPress={() => {
              setShowSearch((v) => {
                if (v) { setSearchQuery('') }
                else { setTimeout(() => searchRef.current?.focus(), 50) }
                return !v
              })
            }}
          >
            <Ionicons
              name={showSearch ? 'close-outline' : 'search-outline'}
              size={20}
              color={showSearch ? colors.ink : colors.inkTertiary}
            />
          </TouchableOpacity>
          <View style={styles.headerCenter}>
            <Image source={require('../../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
            <Text style={styles.sectionName}>Shelf</Text>
          </View>
          <TouchableOpacity
            style={styles.headerSpacer}
            hitSlop={8}
            activeOpacity={0.7}
            onPress={() => setViewMode((v) => v === 'list' ? 'grid' : 'list')}
          >
            <Ionicons
              name={viewMode === 'list' ? 'grid-outline' : 'list-outline'}
              size={20}
              color={colors.inkTertiary}
            />
          </TouchableOpacity>
        </View>

        {/* Search bar — shown when search icon tapped */}
        {showSearch && (
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={14} color={colors.inkTertiary} />
            <TextInput
              ref={searchRef}
              style={styles.searchInput}
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search titles, body, tags, locations…"
              placeholderTextColor={colors.inkTertiary}
              autoCapitalize="none"
              autoCorrect={false}
              returnKeyType="search"
              clearButtonMode="while-editing"
            />
          </View>
        )}

        {/* Year tabs */}
        <ScrollView
          ref={yearScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.yearTabs}
        >
          {shelf.map((y) => {
            const active = y.year === selectedYear
            return (
              <TouchableOpacity key={y.year} style={styles.yearTab} onPress={() => selectYear(y.year)}>
                <Text style={[styles.yearTabLabel, active && styles.yearTabLabelActive]}>
                  {y.year}
                </Text>
                {active && <View style={styles.yearTabDot} />}
              </TouchableOpacity>
            )
          })}
        </ScrollView>

        {/* Quarter spines */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.spineRow}
        >
          {visibleQuarters.map((q) => {
            const qData = yearData?.quarters.find((yd) => yd.quarter === q)
            return (
              <QuarterSpine
                key={q}
                q={q}
                active={q === selectedQuarter}
                entryCount={qData?.entries.length ?? 0}
                quarterName={qData?.quarterName ?? null}
                onPress={() => setSelectedQuarter(q)}
                onLongPress={() => startRename(selectedYear, q, qData?.quarterName ?? null)}
              />
            )
          })}
        </ScrollView>

        {/* QuarterIssueCard hidden until print feature launches */}

        {/* Journal filter — horizontal pills; long-press to leave a shared journal */}
        {memberJournals.length > 0 && (
          <View style={styles.filterRow}>
            <View style={styles.filterRowIcon}>
              <Ionicons name="book-outline" size={14} color={colors.inkTertiary} />
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
              <TouchableOpacity
                style={[styles.filterPill, journalFilters.size === 0 && styles.filterPillActive]}
                onPress={() => clearJournalFilters()}
                activeOpacity={0.7}
              >
                <Text style={[styles.filterLabel, journalFilters.size === 0 && styles.filterLabelActive]}>
                  All Journals
                </Text>
              </TouchableOpacity>
              {memberJournals.map((j) => (
                <TouchableOpacity
                  key={j.id}
                  style={[styles.filterPill, journalFilters.has(j.id) && styles.filterPillActive]}
                  onPress={() => handleJournalFilter(j.id)}
                  onLongPress={() => confirmLeaveJournal(j.id, j.name)}
                  activeOpacity={0.7}
                >
                  <Text style={[styles.filterLabel, journalFilters.has(j.id) && styles.filterLabelActive]}>
                    {j.name}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Media type filters */}
        <View style={styles.filterRow}>
          <View style={styles.filterRowIcon}>
            <Ionicons name="image-outline" size={14} color={colors.inkTertiary} />
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filters}
          >
            {MEDIA_FILTERS.map((f) => {
              const active = f.value === null ? filters.size === 0 : filters.has(f.value)
              return (
                <TouchableOpacity
                  key={f.label}
                  style={[styles.filterPill, active && styles.filterPillActive]}
                  onPress={() => handleMediaFilter(f.value)}
                >
                  <Text style={[styles.filterLabel, active && styles.filterLabelActive]}>
                    {f.label}
                  </Text>
                </TouchableOpacity>
              )
            })}
          </ScrollView>
        </View>

        {/* Tag filters — only shown when quarter has tagged entries */}
        {quarterTags.length > 0 && (
          <View style={styles.filterRow}>
            <View style={styles.filterRowIcon}>
              <Ionicons name="pricetag-outline" size={14} color={colors.inkTertiary} />
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tagFilters}
            >
              {activeTags.size > 0 && (
                <TouchableOpacity
                  style={[styles.tagPill, styles.tagPillClear]}
                  onPress={() => setActiveTags(new Set())}
                >
                  <Ionicons name="close" size={10} color={colors.inkTertiary} />
                  <Text style={styles.tagPillLabel}>Clear</Text>
                </TouchableOpacity>
              )}
              {quarterTags.map((tag) => {
                const active = activeTags.has(tag)
                return (
                  <TouchableOpacity
                    key={tag}
                    style={[styles.tagPill, active && styles.tagPillActive]}
                    onPress={() => setActiveTags((prev) => {
                      const next = new Set(prev)
                      next.has(tag) ? next.delete(tag) : next.add(tag)
                      return next
                    })}
                  >
                    <Text style={[styles.tagPillLabel, active && styles.tagPillLabelActive]}>
                      {tag}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </ScrollView>
          </View>
        )}
      </View>

      {/* ── Scrollable content ── */}
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        {/* Search results */}
        {showSearch && searchQuery.trim().length > 0 && (
          <>
            {searchResults.length === 0 ? (
              <View style={styles.quarterEmpty}>
                <Text style={styles.quarterEmptyText}>No results for "{searchQuery}".</Text>
                <TouchableOpacity onPress={() => setSearchQuery('')} style={styles.searchResetBtn}>
                  <Text style={styles.searchResetLabel}>Show all memories</Text>
                </TouchableOpacity>
              </View>
            ) : (
              <>
                <Text style={styles.searchResultCount}>{searchResults.length} {searchResults.length === 1 ? 'memory' : 'memories'}</Text>
                {searchResults.map((entry) => {
                  const d = new Date(entry.recorded_at ?? '')
                  const dateLabel = d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' }).toUpperCase()
                  const title = entry.title ?? entry.body ?? '—'
                  return (
                    <TouchableOpacity
                      key={entry.id}
                      style={styles.entryRow}
                      onPress={() => router.push(`/(app)/shelf/${entry.id}`)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.entryDate}>{dateLabel}</Text>
                      <Text style={styles.entryTitle} numberOfLines={1}>{title}</Text>
                    </TouchableOpacity>
                  )
                })}
              </>
            )}
          </>
        )}

        {!showSearch && shelf.length === 0 && !isLoading ? (
          <View style={styles.emptyShelf}>
            <Ionicons name="library-outline" size={44} color={colors.ink} style={styles.emptyOrnament} />
            <View style={styles.emptyRule} />
            <Text style={styles.emptyHeadline}>A bookshelf for the life you're living.</Text>
            {hasAnyFilter && hasEntries ? (
              <Text style={styles.emptySub}>
                No entries match your filters.{' '}
                <Text style={styles.emptyReset} onPress={resetAllFilters} accessibilityRole="button">Reset</Text>
                {' '}to see all entries.
              </Text>
            ) : (
              <>
                <Text style={styles.emptySub}>Looking back should feel like picking a story from a shelf. This is that shelf.</Text>
                <TouchableOpacity style={styles.emptyBtn} onPress={() => router.push('/(app)/create')} activeOpacity={0.85}>
                  <Text style={styles.emptyBtnLabel}>Write your first memory.</Text>
                </TouchableOpacity>
              </>
            )}
          </View>
        ) : displayEntries.length > 0 ? (
          <>
            {viewMode === 'grid' ? (
              <>
                {quarterData?.months.map((m) => {
                  const filteredEntries = m.entries.filter(
                    (e) => activeTags.size === 0 || e.entry_tags.some((t) => activeTags.has(t.tag))
                  )
                  if (filteredEntries.length === 0) return null
                  const monthName = new Date(selectedYear, m.month).toLocaleDateString('en-US', { month: 'long' }).toUpperCase()
                  return (
                    <View key={m.month}>
                      <Text style={styles.monthLabel}>{monthName}</Text>
                      <View style={styles.grid}>
                        {filteredEntries.map((entry) => (
                          <ShelfGridCell
                            key={entry.id}
                            entry={entry}
                            isPlus={canViewArchive}
                            onPress={() => router.push(`/(app)/shelf/${entry.id}`)}
                          />
                        ))}
                      </View>
                    </View>
                  )
                })}
              </>
            ) : (
              <>
                {quarterData?.months.map((m) => {
                  const filteredEntries = m.entries.filter(
                    (e) => activeTags.size === 0 || e.entry_tags.some((t) => activeTags.has(t.tag))
                  )
                  if (filteredEntries.length === 0) return null
                  const monthName = new Date(selectedYear, m.month).toLocaleDateString('en-US', { month: 'long' }).toUpperCase()
                  return (
                    <View key={m.month}>
                      <Text style={styles.monthLabel}>{monthName}</Text>
                      {filteredEntries.map((entry) => {
                        const d = new Date(entry.recorded_at ?? '')
                        const dateLabel = d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()
                        const title = entry.title ?? entry.body ?? '—'
                        return (
                          <TouchableOpacity
                            key={entry.id}
                            style={styles.entryRow}
                            onPress={() => router.push(`/(app)/shelf/${entry.id}`)}
                            activeOpacity={0.7}
                          >
                            <Text style={styles.entryDate}>{dateLabel}</Text>
                            <Text style={styles.entryTitle} numberOfLines={1}>{title}</Text>
                          </TouchableOpacity>
                        )
                      })}
                    </View>
                  )
                })}

              </>
            )}
          </>
        ) : !isLoading && !showSearch ? (
          hasAnyFilter ? (
            <View style={styles.quarterEmpty}>
              <Text style={styles.quarterEmptyText}>
                No entries match your filters.{' '}
                <Text style={styles.emptyReset} onPress={resetAllFilters} accessibilityRole="button">Reset</Text>
                {' '}to see all entries.
              </Text>
            </View>
          ) : (
            <View style={styles.quarterEmpty}>
              <Text style={styles.quarterEmptyText}>No memories this quarter.</Text>
            </View>
          )
        ) : null}

      </ScrollView>


      {/* Quarter rename modal */}
      <Modal
        visible={renaming !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setRenaming(null)}
      >
        <Pressable style={renameStyles.backdrop} onPress={() => setRenaming(null)}>
          <Pressable style={renameStyles.sheet} onStartShouldSetResponder={() => true}>
            <Text style={renameStyles.title}>Name this quarter.</Text>
            <Text style={renameStyles.sub}>
              Give Q{renaming?.quarter} {renaming?.year} a personal title, like "Summer in Italy."
            </Text>
            <TextInput
              style={renameStyles.input}
              value={renameText}
              onChangeText={setRenameText}
              placeholder={QUARTER_RANGES[(renaming?.quarter ?? 1) as 1 | 2 | 3 | 4]}
              placeholderTextColor={colors.inkTertiary}
              autoFocus
              maxLength={40}
              returnKeyType="done"
              onSubmitEditing={saveRename}
            />
            <TouchableOpacity style={renameStyles.saveBtn} onPress={saveRename} activeOpacity={0.85}>
              <Text style={renameStyles.saveBtnLabel}>Save.</Text>
            </TouchableOpacity>
            {renaming?.current ? (
              <TouchableOpacity
                style={renameStyles.clearBtn}
                onPress={clearQuarterName}
                hitSlop={8}
              >
                <Text style={renameStyles.clearBtnLabel}>Remove name</Text>
              </TouchableOpacity>
            ) : null}
          </Pressable>
        </Pressable>
      </Modal>
    </SafeAreaView>
  )
}

// ─── Grid cell ────────────────────────────────────────────────────────────────
function ShelfGridCell({ entry, isPlus, onPress }: { entry: EntryWithMedia; isPlus: boolean; onPress: () => void }) {
  const sorted = entry.entry_media.slice().sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const primary = sorted.find((m) => m.type === 'photo')
  const audioMedia = sorted.find((m) => m.type === 'audio')
  const isVoice = !primary && !!audioMedia

  const [imgUri, setImgUri] = useState<string | null>(null)
  useEffect(() => {
    if (!primary) return
    mediaService.getSignedUrl(primary.storage_path).then(setImgUri).catch(() => { })
  }, [primary?.storage_path])

  const title = entry.title ?? entry.body ?? null
  const preview = entry.body ?? entry.title ?? null
  const transcript = isPlus ? (audioMedia?.transcript ?? null) : null

  return (
    <TouchableOpacity style={styles.gridCell} onPress={onPress} activeOpacity={0.8}>
      {primary && imgUri ? (
        <Image source={{ uri: imgUri }} style={[styles.gridImage, { aspectRatio: primary.aspect_ratio ?? (4 / 3), height: undefined }]} contentFit="contain" />
      ) : isVoice ? (
        <View style={[styles.gridImageFallback, styles.gridFallbackVoice]}>
          {transcript ? (
            <Text style={styles.gridTranscript} numberOfLines={4}>{transcript}</Text>
          ) : (
            // Mini waveform bars
            <View style={styles.gridWaveform}>
              {[0.4, 0.7, 1.0, 0.6, 0.9, 0.5, 0.8, 0.4, 0.7, 1.0, 0.6, 0.5].map((h, i) => (
                <View key={i} style={[styles.gridWaveBar, { height: h * 28 }]} />
              ))}
            </View>
          )}
        </View>
      ) : (
        <View style={[styles.gridImageFallback, styles.gridFallbackText, preview ? styles.gridFallbackTextBody : undefined]}>
          {preview
            ? <Text style={styles.gridBodyPreview} numberOfLines={6}>{preview}</Text>
            : <Ionicons name="document-text-outline" size={22} color={colors.inkTertiary} />
          }
        </View>
      )}
      <View style={styles.gridLabel}>
        <Text style={styles.gridDate}>
          {new Date(entry.recorded_at ?? '').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).toUpperCase()}
        </Text>
        {title ? <Text style={styles.gridTitle} numberOfLines={2}>{title}</Text> : null}
      </View>
    </TouchableOpacity>
  )
}

// ─── Quarter spine ────────────────────────────────────────────────────────────
function QuarterSpine({ q, active, entryCount, quarterName, onPress, onLongPress }: {
  q: 1 | 2 | 3 | 4
  active: boolean
  entryCount: number
  quarterName: string | null
  onPress: () => void
  onLongPress: () => void
}) {
  return (
    <TouchableOpacity
      onPress={onPress}
      onLongPress={onLongPress}
      activeOpacity={0.75}
      style={[styles.spineShadow, active && styles.spineShadowActive]}
    >
      <View style={[styles.spine, active && styles.spineActive]}>
        {active && <View style={styles.spineAccent} />}
        <View style={styles.spineInner}>
          {quarterName ? (
            <Text style={[styles.spineName, active && styles.spineNameActive]} numberOfLines={2}>
              {quarterName}
            </Text>
          ) : null}
          <Text style={[styles.spineRange, active && styles.spineRangeActive]}>
            {QUARTER_RANGES[q]}
          </Text>
          <Text style={styles.spineCount}>
            {entryCount} {entryCount === 1 ? 'memory' : 'memories'}
          </Text>
        </View>
      </View>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  // ── Header ──
  header: {
    backgroundColor: colors.bg,
    paddingTop: spacing.sm,
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  headerTop: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
  },
  headerCenter: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  headerSpacer: {
    width: 28,
    alignItems: 'flex-end',
  },
  logo: {
    width: 100,
    height: 22,
  },
  sectionName: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
    marginTop: 4,
    marginBottom: 8,
  },

  // Year tabs
  yearTabs: {
    paddingHorizontal: spacing.md,
    gap: spacing.lg,
    paddingBottom: 2,
  },
  yearTab: { alignItems: 'center', gap: 4 },
  yearTabLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.inkTertiary,
  },
  yearTabLabelActive: { color: colors.ink },
  yearTabDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.terracotta,
  },

  // Quarter spines
  spineRow: {
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    gap: 10,
    alignItems: 'flex-end',
  },
  spineShadow: {
    borderRadius: 6,
    shadowColor: '#000',
    shadowOffset: { width: 2, height: 6 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
    elevation: 5,
  },
  spineShadowActive: {
    shadowOpacity: 0.22,
    shadowRadius: 12,
    elevation: 8,
  },
  spine: {
    width: 80,
    height: 190,
    borderRadius: 6,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: colors.terracotta,
  },
  spineActive: { height: 214 },
  spineAccent: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 5,
    backgroundColor: '#3A0A0A',
  },
  spineInner: {
    padding: 10,
    gap: 4,
  },
  spineName: {
    fontFamily: fonts.display,
    fontSize: 11,
    color: 'rgba(245,240,232,0.5)',
    lineHeight: 14,
    fontStyle: 'italic',
  },
  spineNameActive: { color: 'rgba(245,240,232,0.85)' },
  spineRange: {
    fontFamily: fonts.uiBold,
    fontSize: 11,
    color: 'rgba(245,240,232,0.65)',
    lineHeight: 15,
  },
  spineRangeActive: { color: colors.bg },
  spineCount: {
    fontFamily: fonts.ui,
    fontSize: 10,
    color: 'rgba(245,240,232,0.50)',
  },

  // Filter row wrapper (icon + scrollable pills)
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: spacing.sm,
  },
  filterRowIcon: {
    paddingLeft: spacing.md,
    paddingRight: 8,
    opacity: 0.5,
  },

  // Media type filter pills
  filters: {
    gap: 8,
    paddingRight: spacing.md,
  },
  filterPill: {
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  filterPillActive: {
    backgroundColor: colors.ink,
    borderColor: colors.ink,
  },
  filterLabel: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkSecondary,
  },
  filterLabelActive: { color: colors.bg },

  // Tag filter chips
  tagFilters: {
    paddingRight: spacing.md,
    gap: 6,
    flexDirection: 'row',
    alignItems: 'center',
  },
  tagPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 0.5,
    borderColor: colors.border,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagPillActive: {
    backgroundColor: colors.terracotta,
    borderColor: colors.terracotta,
  },
  tagPillClear: {
    borderColor: colors.border,
  },
  tagPillLabel: {
    fontFamily: fonts.meta,
    fontSize: 9,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
  },
  tagPillLabelActive: { color: colors.bg },

  // ── Content ──
  content: { paddingBottom: spacing.xxl },

  // Month label
  monthLabel: {
    fontFamily: fonts.meta,
    fontSize: 9,
    letterSpacing: 2,
    color: colors.terracotta,
    paddingHorizontal: spacing.md,
    paddingTop: spacing.lg,
    paddingBottom: 4,
  },

  // List view
  entryRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 14,
    paddingHorizontal: spacing.md,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  entryDate: {
    fontFamily: fonts.meta,
    fontSize: 9,
    color: colors.inkTertiary,
    letterSpacing: 1,
    textTransform: 'uppercase',
    width: 48,
    flexShrink: 0,
  },
  entryTitle: {
    flex: 1,
    fontFamily: fonts.serif,
    fontSize: 14,
    color: colors.ink,
    lineHeight: 20,
  },

  // Grid view
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    gap: 10,
  },
  gridCell: {
    width: '47.5%',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    overflow: 'hidden',
  },
  gridImage: {
    width: '100%',
    height: 130,
    backgroundColor: colors.border,
  },
  gridImageFallback: {
    width: '100%',
    height: 130,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gridFallbackVoice: { backgroundColor: `${colors.terracotta}15`, padding: 12 },
  gridFallbackText: { backgroundColor: colors.border + '30' },
  gridFallbackTextBody: { alignItems: 'flex-start', justifyContent: 'flex-start', padding: 10 },
  gridBodyPreview: {
    fontFamily: fonts.serif,
    fontSize: 11,
    color: colors.inkSecondary,
    lineHeight: 16,
    fontStyle: 'italic',
  },
  gridTranscript: {
    fontFamily: fonts.serif,
    fontSize: 11,
    color: colors.inkSecondary,
    lineHeight: 16,
    fontStyle: 'italic',
  },
  gridWaveform: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  gridWaveBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: colors.terracotta,
    opacity: 0.7,
  },
  gridLabel: {
    padding: 8,
    gap: 2,
  },
  gridDate: {
    fontFamily: fonts.ui,
    fontSize: 9,
    letterSpacing: 0.8,
    color: colors.inkTertiary,
  },
  gridTitle: {
    fontFamily: fonts.serif,
    fontSize: 13,
    color: colors.ink,
    lineHeight: 18,
    fontStyle: 'italic',
  },

  // Shelf-level empty state (no entries at all)
  emptyShelf: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingTop: 80,
    paddingBottom: spacing.xl,
  },
  emptyOrnament: { opacity: 0.22, marginBottom: 18 },
  emptyRule: {
    width: 28,
    height: 1.5,
    backgroundColor: colors.terracotta,
    marginBottom: 16,
  },
  emptyHeadline: {
    fontFamily: fonts.serif,
    fontSize: 23,
    color: colors.ink,
    textAlign: 'center',
    lineHeight: 33,
    marginBottom: 10,
  },
  emptySub: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
    textAlign: 'center',
    lineHeight: 21,
    marginBottom: 16,
  },
  emptyBtn: {
    backgroundColor: colors.ink,
    paddingHorizontal: 22,
    paddingVertical: 9,
  },
  emptyBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.bg,
    letterSpacing: 0.8,
  },
  emptyReset: {
    color: colors.ink,
    textDecorationLine: 'underline',
  },

  // Quarter-level empty state
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: spacing.md,
    marginBottom: 10,
    backgroundColor: colors.surface,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  searchInput: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 2,
    lineHeight: 20,
  },
  searchResultCount: {
    fontFamily: fonts.ui,
    fontSize: 11,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
    color: colors.inkTertiary,
    paddingHorizontal: spacing.md,
    paddingVertical: 10,
  },

  quarterEmpty: {
    paddingTop: 60,
    alignItems: 'center',
  },
  quarterEmptyText: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.inkTertiary,
  },
  searchResetBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 20,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  searchResetLabel: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.ink,
  },

})

const renameStyles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20,20,18,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bg,
    paddingTop: 10,
    paddingHorizontal: spacing.md,
    paddingBottom: 48,
    gap: 12,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 20,
    color: colors.ink,
    letterSpacing: -0.3,
    marginTop: 8,
  },
  sub: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkSecondary,
    lineHeight: 20,
  },
  input: {
    backgroundColor: colors.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
    marginTop: 4,
  },
  saveBtn: {
    backgroundColor: colors.ink,
    paddingVertical: 14,
    alignItems: 'center',
  },
  saveBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  clearBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  clearBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
  },
})
