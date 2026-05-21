import { useState, useEffect } from 'react'
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native'
import { ScrollView, TouchableOpacity } from 'react-native-gesture-handler'
import { useRouter } from 'expo-router'
import { Image } from 'expo-image'
import { Ionicons } from '@expo/vector-icons'
import { EntryWithMedia } from '@/types/database'
import { colors, fonts } from '@/lib/theme'
import { mediaService } from '@/services/media.service'

// Generate a deterministic waveform from a string seed (entry ID).
// Each entry gets a unique but consistent bar pattern — no DB storage needed.
function entryWaveform(seed: string): number[] {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0
  return Array.from({ length: 28 }, () => {
    h = (Math.imul(1664525, h) + 1013904223) | 0
    return 0.2 + 0.7 * ((h >>> 0) / 4294967296)
  })
}

// Strip ", United States" / ", US" from any location string for display
function fmtLocation(raw: string | null | undefined): string | null {
  if (!raw) return null
  return raw
    .replace(/,?\s*United States$/i, '')
    .replace(/,?\s*\bUS\b$/i, '')
    .replace(/,?\s*USA$/i, '')
    .trim() || null
}

function LocationPin({ location, style }: { location: string | null; style?: object }) {
  if (!location) return null
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', gap: 3 }, style]}>
      <Ionicons name="location-outline" size={9} color={colors.inkTertiary} />
      <Text style={locationPinStyle} numberOfLines={1}>{location}</Text>
    </View>
  )
}
const locationPinStyle = { fontFamily: fonts.serif, fontSize: 10, color: colors.inkTertiary, flexShrink: 1 }

interface EntryCardProps {
  entry: EntryWithMedia
  commentPreview?: { author: string; text: string; totalCount: number } | null
  showDate?: boolean
  showLocation?: boolean
  compact?: boolean
  index?: number
  onPress?: () => void
}

export function EntryCard({ entry, commentPreview, showDate = false, showLocation = true, compact = false, index = 0, onPress }: EntryCardProps) {
  const router = useRouter()
  const { width: screenWidth } = useWindowDimensions()

  const photoMedia = entry.entry_media
    .slice()
    .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
    .filter((m) => m.type === 'photo' || m.type === 'video')

  const primaryMedia = photoMedia[0] ?? null
  const audioMedia = entry.entry_media.find((m) => m.type === 'audio') ?? null

  // Resolve signed URLs — for photos use storage_path, for videos use thumbnail_path as poster
  const [imageUris, setImageUris] = useState<(string | null)[]>(() => photoMedia.map(() => null))
  const [photoIndex, setPhotoIndex] = useState(0)
  const storageKey = photoMedia.map((m) => `${m.storage_path}:${m.thumbnail_path ?? ''}`).join(',')
  useEffect(() => {
    let cancelled = false
    if (!photoMedia.length) return
    Promise.all(
      photoMedia.map((m, i) => {
        const pathToResolve = m.type === 'video' && m.thumbnail_path ? m.thumbnail_path : m.storage_path
        return mediaService.getSignedUrl(pathToResolve).then((uri) => ({ i, uri }))
      })
    ).then((results) => {
      if (cancelled) return
      const uris = new Array<string | null>(photoMedia.length).fill(null)
      results.forEach(({ i, uri }) => { uris[i] = uri })
      setImageUris(uris)
    }).catch(() => { })
    return () => { cancelled = true }
  }, [storageKey])

  const handlePress = onPress ?? (() => router.push(`/(app)/feed/${entry.id}`))

  const dateLabel = entry.recorded_at
    ? (() => {
      const d = new Date(entry.recorded_at)
      const weekday = d.toLocaleDateString('en-US', { weekday: 'long' }).toUpperCase()
      const day = d.getDate()
      const month = d.toLocaleDateString('en-US', { month: 'long' }).toUpperCase()
      const year = d.getFullYear()
      return `${weekday} · ${day} ${month} ${year}`
    })()
    : ''

  // Human-readable accessibility label for the card — must be after dateLabel
  const cardA11yLabel = [
    entry.title ?? (entry.body ? entry.body.slice(0, 60) : 'Journal entry'),
    dateLabel ? `recorded ${dateLabel}` : null,
    entry.location_name ? `at ${entry.location_name}` : null,
    audioMedia ? 'includes voice memo' : null,
  ].filter(Boolean).join(', ')

  // ─── Compact photo card (journal view) ─────────────────────────────────────
  if (primaryMedia && compact) {
    const thumbOnLeft = index % 2 === 1
    return (
      <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={cardA11yLabel} accessibilityHint="Opens full entry">
        <View style={[styles.compactRow, thumbOnLeft && styles.compactRowReverse]}>
          <View style={styles.compactContent}>
            {showLocation ? <LocationPin location={fmtLocation(entry.location_name)} style={styles.locationWrap} /> : null}
            {entry.title ? (
              <Text style={styles.compactTitle} numberOfLines={3}>{entry.title}</Text>
            ) : null}
            {entry.body ? (
              <Text style={styles.compactBody} numberOfLines={3}>{entry.body}</Text>
            ) : null}
          </View>
          <View style={styles.compactThumbWrap}>
            {photoMedia.length > 1 && (
              <View style={styles.compactThumbStackBehind} pointerEvents="none" />
            )}
            <Image
              source={imageUris[0] ? { uri: imageUris[0] } : undefined}
              style={styles.compactThumb}
              contentFit="contain"
              transition={200}
            />
            {primaryMedia.type === 'video' && (
              <View style={styles.videoPlayBadge} pointerEvents="none">
                <Ionicons name="play" size={10} color="#fff" />
              </View>
            )}
            {photoMedia.length > 1 && (
              <View style={styles.mediaCountBadgeCompact} pointerEvents="none">
                <Text style={styles.mediaCountText}>+{photoMedia.length - 1}</Text>
              </View>
            )}
          </View>
        </View>
      </TouchableOpacity>
    )
  }

  // ─── Photo + rule card ──────────────────────────────────────────────────────
  if (primaryMedia) {
    const isPortrait = primaryMedia.aspect_ratio !== null && primaryMedia.aspect_ratio < 1
    const imageOnRight = index % 2 === 1
    const portraitImageWidth = isPortrait && primaryMedia.aspect_ratio
      ? Math.min(260 * primaryMedia.aspect_ratio, screenWidth * 0.5)
      : screenWidth * 0.42

    if (isPortrait) {
      return (
        <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={cardA11yLabel} accessibilityHint="Opens full entry">
          <View style={[styles.portraitRow, imageOnRight && styles.portraitRowReverse]}>
            <View style={[styles.portraitImageWrap, { width: portraitImageWidth }]}>
              <Image
                source={imageUris[0] ? { uri: imageUris[0] } : undefined}
                style={[styles.portraitImage, { aspectRatio: primaryMedia.aspect_ratio ?? (3 / 4) }]}
                contentFit="contain"
                transition={200}
              />
              {primaryMedia.type === 'video' && (
                <View style={styles.videoPlayOverlay} pointerEvents="none">
                  <Ionicons name="play-circle" size={32} color="rgba(255,255,255,0.85)" />
                </View>
              )}
              {photoMedia.length > 1 && (
                <View style={styles.mediaCountBadge}>
                  <Text style={styles.mediaCountText}>+{photoMedia.length - 1}</Text>
                </View>
              )}
            </View>

            <View style={styles.portraitContent}>
              <View style={[styles.ruleBar, styles.portraitRuleBar]} />
              {showDate && dateLabel ? <Text style={styles.eyebrow}>{dateLabel}</Text> : null}
              {showLocation ? <LocationPin location={fmtLocation(entry.location_name)} style={styles.locationWrap} /> : null}
              {entry.title ? (
                <Text style={styles.ruleTitle} numberOfLines={3}>{entry.title}</Text>
              ) : null}
              {entry.body ? (
                <Text style={styles.photoBody} numberOfLines={4}>{entry.body}</Text>
              ) : null}
              {entry.entry_tags.length > 0 && (
                <View style={[styles.tagRow, { marginTop: 8 }]}>
                  {entry.entry_tags.slice(0, 2).map((t) => (
                    <View key={t.id} style={styles.tag}>
                      <Text style={styles.tagText}>{t.tag}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          </View>

          {commentPreview && entry.sharing_scope !== 'private' && <CommentStrip preview={commentPreview} />}
        </TouchableOpacity>
      )
    }

    const cardAspectRatio = primaryMedia.aspect_ratio ?? (4 / 3)
    const cardImageHeight = screenWidth / cardAspectRatio

    return (
      <View style={styles.card}>
        {/* Image carousel — images are direct children (no TouchableOpacity per image)
            so horizontal swipe is not blocked. A single overlay handles tap. */}
        <View style={[styles.imageWrap, { height: cardImageHeight }]}>
          <ScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            scrollEnabled={photoMedia.length > 1}
            style={{ width: screenWidth, height: cardImageHeight }}
            onMomentumScrollEnd={(e) =>
              setPhotoIndex(Math.round(e.nativeEvent.contentOffset.x / screenWidth))
            }
          >
            {photoMedia.map((m, i) => (
              <TouchableOpacity
                key={m.id}
                onPress={handlePress}
                activeOpacity={0.95}
                style={{ width: screenWidth, height: cardImageHeight }}
              >
                <Image
                  source={imageUris[i] ? { uri: imageUris[i] } : undefined}
                  style={[styles.image, { aspectRatio: cardAspectRatio }]}
                  contentFit="contain"
                  transition={200}
                />
                {m.type === 'video' && (
                  <View style={styles.videoPlayOverlay} pointerEvents="none">
                    <Ionicons name="play-circle" size={48} color="rgba(255,255,255,0.85)" />
                  </View>
                )}
              </TouchableOpacity>
            ))}
          </ScrollView>
          {photoMedia.length > 1 && (
            <View style={styles.dotRow}>
              {photoMedia.map((_, i) => (
                <View key={i} style={[styles.dot, photoIndex === i && styles.dotActive]} />
              ))}
            </View>
          )}
        </View>

        {/* Text + tags + comment — tappable */}
        <TouchableOpacity onPress={handlePress} activeOpacity={0.92}>
          <View style={styles.ruleRow}>
            <View style={styles.ruleBar} />
            <View style={styles.ruleContent}>
              {showDate && dateLabel ? <Text style={styles.eyebrow}>{dateLabel}</Text> : null}
              {showLocation ? <LocationPin location={fmtLocation(entry.location_name)} style={styles.locationWrap} /> : null}
              {entry.title ? (
                <Text style={styles.ruleTitle} numberOfLines={2}>{entry.title}</Text>
              ) : null}
              {entry.body ? (
                <Text style={styles.photoBody} numberOfLines={2}>{entry.body}</Text>
              ) : null}
            </View>
          </View>

          {entry.entry_tags.length > 0 && (
            <View style={[styles.tagRow, styles.tagRowPadded]}>
              {entry.entry_tags.slice(0, 3).map((t) => (
                <View key={t.id} style={styles.tag}>
                  <Text style={styles.tagText}>{t.tag}</Text>
                </View>
              ))}
            </View>
          )}

          {commentPreview && entry.sharing_scope !== 'private' && <CommentStrip preview={commentPreview} />}
        </TouchableOpacity>
      </View>
    )
  }

  // ─── Audio card (no photo/video, has audio) ────────────────────────────────
  if (audioMedia) {
    const m = Math.floor((audioMedia.duration_s ?? 0) / 60)
    const s = Math.floor((audioMedia.duration_s ?? 0) % 60)
    const durationLabel = audioMedia.duration_s
      ? `${m}:${s.toString().padStart(2, '0')}`
      : null

    return (
      <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={cardA11yLabel} accessibilityHint="Opens full entry">
        {/* Waveform block — full width, dark background */}
        <View style={styles.audioCard}>
          <View style={styles.audioCardWave}>
            {entryWaveform(entry.id).map((h, i) => (
              <View
                key={i}
                style={[styles.audioCardBar, { height: Math.max(4, 28 * h) }]}
              />
            ))}
          </View>
          <View style={styles.audioCardControls}>
            <Ionicons name="mic-outline" size={15} color={colors.terracotta} />
            {durationLabel ? <Text style={styles.audioCardDuration}>{durationLabel}</Text> : null}
          </View>
        </View>

        {/* Text content below */}
        <View style={styles.ruleRow}>
          <View style={styles.ruleBar} />
          <View style={styles.ruleContent}>
            {showDate && dateLabel ? <Text style={styles.eyebrow}>{dateLabel}</Text> : null}
            {entry.title ? <Text style={compact ? styles.compactTitle : styles.ruleTitle} numberOfLines={2}>{entry.title}</Text> : null}
            {entry.body ? <Text style={compact ? styles.compactBody : styles.photoBody} numberOfLines={2}>{entry.body}</Text> : null}
          </View>
        </View>

        {entry.entry_tags.length > 0 && (
          <View style={[styles.tagRow, styles.tagRowPadded]}>
            {entry.entry_tags.slice(0, 3).map((t) => (
              <View key={t.id} style={styles.tag}>
                <Text style={styles.tagText}>{t.tag}</Text>
              </View>
            ))}
          </View>
        )}

        {commentPreview && <CommentStrip preview={commentPreview} />}
      </TouchableOpacity>
    )
  }

  // ─── Drop cap card (no media, has title) ───────────────────────────────────
  if (entry.title) {
    // If title starts with digits, drop-cap the whole number (e.g. "18 months" → "18" + " months")
    const numMatch = entry.title.match(/^(\d+)(.*)$/)
    const firstLetter = numMatch ? numMatch[1] : entry.title.charAt(0)
    const restOfTitle = numMatch ? numMatch[2] : entry.title.slice(1)

    return (
      <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={cardA11yLabel} accessibilityHint="Opens full entry">
        <View style={styles.dropCapBody}>
          {showDate && dateLabel ? <Text style={styles.eyebrow}>{dateLabel}</Text> : null}
          {showLocation ? <LocationPin location={fmtLocation(entry.location_name)} style={styles.locationWrap} /> : null}

          <View style={styles.dropCapRow}>
            <Text style={styles.dropCapLetter}>{firstLetter}</Text>
            <Text style={styles.dropCapRest} numberOfLines={4}>{restOfTitle}</Text>
          </View>

          {entry.body ? (
            <Text style={styles.excerpt} numberOfLines={3}>{entry.body}</Text>
          ) : null}

          {entry.entry_tags.length > 0 && (
            <View style={styles.tagRow}>
              {entry.entry_tags.slice(0, 3).map((t) => (
                <View key={t.id} style={styles.tag}>
                  <Text style={styles.tagText}>{t.tag}</Text>
                </View>
              ))}
            </View>
          )}
        </View>

        {commentPreview && <CommentStrip preview={commentPreview} />}
      </TouchableOpacity>
    )
  }

  // ─── Body-only card (no media, no title) ──────────────────────────────────
  return (
    <TouchableOpacity style={styles.card} onPress={handlePress} activeOpacity={0.92} accessibilityRole="button" accessibilityLabel={cardA11yLabel} accessibilityHint="Opens full entry">
      <View style={styles.dropCapBody}>
        {showDate && dateLabel ? <Text style={styles.eyebrow}>{dateLabel}</Text> : null}
        {showLocation ? <LocationPin location={fmtLocation(entry.location_name)} style={styles.locationWrap} /> : null}
        <Text style={styles.excerpt} numberOfLines={5}>{entry.body}</Text>
      </View>

      {commentPreview && <CommentStrip preview={commentPreview} />}
    </TouchableOpacity>
  )
}

// ─── Comment connector ────────────────────────────────────────────────────────
function CommentStrip({ preview }: { preview: { author: string; text: string; totalCount: number } }) {
  return (
    <>
      <View style={styles.commentConnector}>
        <View style={styles.connectorLineCol}>
          <View style={styles.connectorDot} />
          <View style={styles.connectorVLine} />
        </View>
        <View style={styles.connectorBody}>
          <Text style={styles.connectorText} numberOfLines={2}>
            <Text style={styles.connectorAuthor}>{preview.author} </Text>
            {preview.text}
            {preview.totalCount > 1 ? (
              <Text style={styles.connectorCount}>  +{preview.totalCount - 1}</Text>
            ) : null}
          </Text>
        </View>
      </View>
      {preview.totalCount > 1 && (
        <Text style={styles.connectorViewMore}>View more.</Text>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  // ── Shared card wrapper ────────────────────────────────────────────────────
  card: {
    borderBottomWidth: 0.5,
    borderBottomColor: colors.border,
  },

  // ── Audio card ─────────────────────────────────────────────────────────────
  audioCard: {
    backgroundColor: '#1A1A1A',
    width: '100%',
    paddingVertical: 20,
    paddingHorizontal: 24,
    alignItems: 'center',
    gap: 10,
    minHeight: 112,
    justifyContent: 'center',
  },
  audioCardWave: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  audioCardBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: colors.terracotta,
  },
  audioCardControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  audioCardDuration: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 0.5,
  },

  // ── Photo + rule ───────────────────────────────────────────────────────────
  imageWrap: { position: 'relative', width: '100%', height: 240, overflow: 'hidden', backgroundColor: colors.border },
  image: { width: '100%', height: '100%' },

  // ── Portrait (side-by-side) ────────────────────────────────────────────────
  portraitRow: {
    flexDirection: 'row',
    height: 260,
  },
  portraitRowReverse: {
    flexDirection: 'row-reverse',
  },
  portraitImageWrap: {
    width: '42%',
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  portraitImage: {
    width: '100%',
    height: '100%',
  },
  videoPlayOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  portraitContent: {
    flex: 1,
    paddingHorizontal: 16,
    paddingVertical: 20,
    gap: 6,
    justifyContent: 'flex-start',
  },
  portraitRuleBar: {
    width: '100%',
    height: 2,
    marginBottom: 4,
  },
  mediaCountBadge: {
    position: 'absolute', top: 10, right: 10,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 7, paddingVertical: 3,
    borderRadius: 3,
  },
  mediaCountText: { fontFamily: fonts.uiBold, fontSize: 11, color: '#FFF' },
  dotRow: {
    position: 'absolute',
    bottom: 8,
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 5,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: 'rgba(255,255,255,0.45)',
  },
  dotActive: {
    backgroundColor: 'rgba(255,255,255,0.9)',
  },

  ruleRow: {
    flexDirection: 'row',
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 22,
    gap: 10,
  },
  ruleBar: {
    width: 2,
    backgroundColor: colors.terracotta,
    borderRadius: 1,
    flexShrink: 0,
  },
  ruleContent: { flex: 1, gap: 4 },

  photoBody: {
    fontFamily: fonts.body,
    fontSize: 18,
    color: colors.inkSecondary,
    lineHeight: 26,
  },

  // ── Drop cap ──────────────────────────────────────────────────────────────
  dropCapBody: {
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 26,
    gap: 8,
  },
  dropCapRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  dropCapLetter: {
    fontFamily: fonts.display,
    fontSize: 52,
    lineHeight: 56,
    color: colors.terracotta,
    flexShrink: 0,
    paddingRight: 8,
    marginTop: -6,
  },
  dropCapRest: {
    fontFamily: fonts.serif,
    fontSize: 17,
    color: colors.ink,
    lineHeight: 24,
    flex: 1,
  },
  excerpt: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.inkSecondary,
    lineHeight: 25,
  },

  // ── Shared: eyebrow, tags ─────────────────────────────────────────────────
  eyebrow: {
    fontFamily: fonts.meta,
    fontSize: 11,
    color: colors.inkTertiary,
    letterSpacing: 1.6,
    textTransform: 'uppercase',
    marginBottom: 2,
  },
  locationWrap: {
    marginBottom: 2,
  },
  ruleTitle: {
    fontFamily: fonts.serif,
    fontSize: 22,
    color: colors.ink,
    lineHeight: 30,
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  tagRowPadded: {
    paddingHorizontal: 24,
    paddingBottom: 8,
  },
  tag: {
    borderWidth: 0.5,
    borderColor: colors.border,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  tagText: {
    fontFamily: fonts.meta,
    fontSize: 9,
    color: colors.inkTertiary,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },

  // ── Compact journal layout ─────────────────────────────────────────────────
  compactRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 12,
  },
  compactRowReverse: {
    flexDirection: 'row-reverse',
  },
  compactContent: {
    flex: 1,
    gap: 3,
  },
  compactTitle: {
    fontFamily: fonts.serif,
    fontSize: 19,
    color: colors.ink,
    lineHeight: 25,
  },
  compactBody: {
    fontFamily: fonts.body,
    fontSize: 14,
    color: colors.ink,
    opacity: 0.6,
    lineHeight: 20,
  },
  compactThumbWrap: {
    width: 96,
    height: 96,
    flexShrink: 0,
    position: 'relative',
    overflow: 'hidden',
    backgroundColor: colors.border,
  },
  compactThumb: {
    width: 92,
    height: 92,
    position: 'absolute',
    top: 0,
    left: 0,
  },
  compactThumbStackBehind: {
    position: 'absolute',
    top: 4,
    left: 4,
    width: 92,
    height: 92,
    borderWidth: 0.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  videoPlayBadge: {
    position: 'absolute',
    bottom: 4,
    right: 4,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 10,
    width: 20,
    height: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mediaCountBadgeCompact: {
    position: 'absolute', top: 4, right: 4,
    backgroundColor: 'rgba(0,0,0,0.45)',
    paddingHorizontal: 5, paddingVertical: 2,
    borderRadius: 3,
  },

  // ── Comment connector ──────────────────────────────────────────────────────
  commentConnector: {
    flexDirection: 'row',
    marginTop: 8,
    paddingHorizontal: 19,
  },
  connectorLineCol: {
    width: 12,
    alignItems: 'center',
    flexShrink: 0,
    marginRight: 7,
  },
  connectorDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.terracotta,
  },
  connectorVLine: {
    width: 1,
    flex: 1,
    backgroundColor: colors.terracotta,
    opacity: 0.4,
    minHeight: 20,
  },
  connectorBody: {
    flex: 1,
  },
  connectorText: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.ink,
    lineHeight: 17,
    opacity: 0.55,
  },
  connectorAuthor: {
    fontFamily: fonts.uiBold,
    fontSize: 11,
    color: colors.ink,
    opacity: 1,
  },
  connectorCount: {
    fontFamily: fonts.body,
    fontSize: 11,
    color: colors.inkTertiary,
  },
  connectorViewMore: {
    fontFamily: fonts.body,
    fontSize: 10,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
    marginTop: 4,
    marginBottom: 10,
    paddingLeft: 19,
  },
})
