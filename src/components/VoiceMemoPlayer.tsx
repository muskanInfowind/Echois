import { useState, useEffect, useRef } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, TextInput, ScrollView, ActivityIndicator } from 'react-native'
import { Audio } from 'expo-av'
import { Ionicons } from '@expo/vector-icons'
import { EntryMedia } from '@/types/database'
import { mediaService } from '@/services/media.service'
import { transcriptionService } from '@/services/transcription.service'
import { colors, fonts } from '@/lib/theme'

// Deterministic waveform from the media item's id — matches the feed card pattern
function entryWaveform(seed: string): number[] {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0
  return Array.from({ length: 28 }, () => {
    h = (Math.imul(1664525, h) + 1013904223) | 0
    return 0.2 + 0.7 * ((h >>> 0) / 4294967296)
  })
}

const BAR_MAX_HEIGHT = 34
const BAR_WIDTH = 3
const BAR_GAP = 4

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60)
  const s = Math.floor(seconds % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

interface VoiceMemoPlayerProps {
  media: EntryMedia
  canEdit?: boolean
}

export function VoiceMemoPlayer({ media, canEdit = false }: VoiceMemoPlayerProps) {
  const [signedUrl, setSignedUrl] = useState<string | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const [progress, setProgress] = useState(0) // 0–1
  const soundRef = useRef<Audio.Sound | null>(null)
  const [isEditingTranscript, setIsEditingTranscript] = useState(false)
  const [editedTranscript, setEditedTranscript] = useState(media.transcript ?? '')
  const [isSavingTranscript, setIsSavingTranscript] = useState(false)

  // Parse trim offsets from storage_path (e.g. ?t=start,end or &t=start,end)
  const match = media.storage_path.match(/[?&]t=(\d+),(\d+)/)
  const trimStartMs = match ? parseInt(match[1], 10) : 0
  const trimEndMs = match ? parseInt(match[2], 10) : ((media.duration_s ?? 0) * 1000)
  const trimmedDurationMs = trimEndMs - trimStartMs
  const duration = trimmedDurationMs > 0 ? (trimmedDurationMs / 1000) : (media.duration_s ?? 0)

  const waveform = entryWaveform(media.id)

  useEffect(() => {
    mediaService.getSignedUrl(media.storage_path)
      .then(setSignedUrl)
      .catch(() => {})
  }, [media.storage_path])

  useEffect(() => {
    return () => {
      soundRef.current?.unloadAsync().catch(() => {})
    }
  }, [])

  async function togglePlay() {
    if (!signedUrl) return
    try {
      if (soundRef.current) {
        const status = await soundRef.current.getStatusAsync()
        if (status.isLoaded) {
          if (status.isPlaying) {
            await soundRef.current.pauseAsync()
            setIsPlaying(false)
          } else {
            const currentPos = status.positionMillis ?? 0
            if (currentPos >= trimEndMs || currentPos < trimStartMs) {
              await soundRef.current.setPositionAsync(trimStartMs)
            }
            await soundRef.current.playAsync()
            setIsPlaying(true)
          }
          return
        }
      }

      // Load fresh
      await Audio.setAudioModeAsync({ playsInSilentModeIOS: true })
      const { sound } = await Audio.Sound.createAsync(
        { uri: signedUrl },
        { shouldPlay: true, positionMillis: trimStartMs },
        (status) => {
          if (!status.isLoaded) return
          const pos = status.positionMillis ?? 0
          
          if (pos >= trimEndMs) {
            sound.pauseAsync()
            setIsPlaying(false)
            setProgress(0)
            sound.setPositionAsync(trimStartMs)
            return
          }

          const relativePos = Math.max(0, pos - trimStartMs)
          setProgress(Math.min(1, relativePos / (trimmedDurationMs || 1)))

          if (status.didJustFinish) {
            setIsPlaying(false)
            setProgress(0)
            sound.setPositionAsync(trimStartMs)
          }
        }
      )
      soundRef.current = sound
      setIsPlaying(true)
    } catch {
      setIsPlaying(false)
    }
  }

  const progressBarIndex = Math.round(progress * waveform.length)

  async function saveTranscript() {
    setIsSavingTranscript(true)
    try {
      await transcriptionService.updateTranscript(media.id, editedTranscript.trim())
      setIsEditingTranscript(false)
    } catch {
      // Revert to saved value on failure
      setEditedTranscript(media.transcript ?? '')
      setIsEditingTranscript(false)
    } finally {
      setIsSavingTranscript(false)
    }
  }

  return (
    <View style={styles.container}>
      {/* Waveform */}
      <View style={styles.waveRow}>
        {waveform.map((h, i) => (
          <View
            key={i}
            style={[
              styles.bar,
              {
                height: Math.max(4, BAR_MAX_HEIGHT * h),
                backgroundColor: i < progressBarIndex ? colors.terracotta : 'rgba(255,255,255,0.3)',
              },
            ]}
          />
        ))}
      </View>

      {/* Controls row */}
      <View style={styles.controlsRow}>
        <TouchableOpacity onPress={togglePlay} style={styles.playBtn} activeOpacity={0.7}>
          <Ionicons
            name={isPlaying ? 'pause' : 'play'}
            size={22}
            color={colors.terracotta}
          />
        </TouchableOpacity>
        <Text style={styles.duration}>
          {duration > 0 ? formatDuration(progress > 0 ? duration * progress : duration) : '—'}
        </Text>
      </View>

      {/* Transcript */}
      {(media.transcript || canEdit) ? (
        <View style={styles.transcriptContainer}>
          {isEditingTranscript ? (
            <>
              <ScrollView style={styles.transcriptScroll} keyboardShouldPersistTaps="handled">
                <TextInput
                  style={styles.transcriptInput}
                  value={editedTranscript}
                  onChangeText={setEditedTranscript}
                  multiline
                  autoFocus
                  placeholderTextColor="rgba(255,255,255,0.3)"
                  placeholder="Add a transcript…"
                />
              </ScrollView>
              <TouchableOpacity style={styles.transcriptDoneBtn} onPress={saveTranscript} disabled={isSavingTranscript}>
                {isSavingTranscript
                  ? <ActivityIndicator size="small" color="rgba(255,255,255,0.7)" />
                  : <Text style={styles.transcriptDoneLabel}>Done</Text>
                }
              </TouchableOpacity>
            </>
          ) : (
            <View style={styles.transcriptReadRow}>
              <ScrollView style={styles.transcriptScroll} nestedScrollEnabled>
                <Text style={styles.transcript}>{editedTranscript ?? media.transcript}</Text>
              </ScrollView>
              {canEdit && (
                <TouchableOpacity onPress={() => { setEditedTranscript(media.transcript ?? ''); setIsEditingTranscript(true) }} hitSlop={8}>
                  <Ionicons name="pencil-outline" size={14} color="rgba(255,255,255,0.4)" />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    width: '100%',
    backgroundColor: '#1A1A1A',
    paddingVertical: 22,
    paddingHorizontal: 24,
    gap: 14,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 126,
  },
  waveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: BAR_GAP,
  },
  bar: {
    width: BAR_WIDTH,
    borderRadius: 2,
  },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    borderColor: colors.terracotta,
    alignItems: 'center',
    justifyContent: 'center',
  },
  duration: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: 'rgba(255,255,255,0.55)',
    letterSpacing: 0.5,
  },
  transcriptContainer: {
    width: '100%',
    gap: 8,
  },
  transcriptScroll: {
    maxHeight: 120,
  },
  transcriptReadRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
  },
  transcript: {
    fontFamily: fonts.serif,
    fontStyle: 'italic',
    fontSize: 14,
    color: 'rgba(255,255,255,0.55)',
    lineHeight: 20,
    paddingHorizontal: 8,
  },
  transcriptInput: {
    fontFamily: fonts.serif,
    fontStyle: 'italic',
    fontSize: 14,
    color: 'rgba(255,255,255,0.75)',
    lineHeight: 20,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 6,
    minHeight: 60,
    textAlignVertical: 'top',
  },
  transcriptDoneBtn: {
    alignSelf: 'flex-end',
    paddingHorizontal: 16,
    paddingVertical: 7,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  transcriptDoneLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: 'rgba(255,255,255,0.8)',
  },
})
