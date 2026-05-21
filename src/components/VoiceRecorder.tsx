import { useState, useEffect, useRef } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity, Modal, Animated, Alert, PanResponder,
} from 'react-native'
import { Audio } from 'expo-av'
import * as DocumentPicker from 'expo-document-picker'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts } from '@/lib/theme'

const VOICE_CONSENT_KEY = 'echois:voice_consent_v1'

export interface VoiceRecorderProps {
  visible: boolean
  onClose: () => void
  onSave: (uri: string, durationMs: number, trimStartMs: number, trimEndMs: number, waveform: number[], originalDurationMs?: number) => void
  preloadUri?: string
  preloadDurationMs?: number
  preloadWaveform?: number[]
  startInTrim?: boolean
}

type RecordState = 'idle' | 'recording' | 'stopped' | 'trimming'

const BAR_COUNT = 28
const WAVEFORM_WIDTH = BAR_COUNT * 3 + (BAR_COUNT - 1) * 3 // 165px
const SILENT_LEVEL = 0.05
const HANDLE_W = 18
const MAX_DURATION_MS = 10 * 60 * 1000 // 10 minutes

function dbToLevel(db: number): number {
  return Math.max(SILENT_LEVEL, Math.min(1.0, (db + 60) / 60))
}

export function VoiceRecorder({ visible, onClose, onSave, preloadUri, preloadDurationMs, preloadWaveform, startInTrim }: VoiceRecorderProps) {
  const [state, setState] = useState<RecordState>('idle')
  const [durationMs, setDurationMs] = useState(0)
  const [recordingUri, setRecordingUri] = useState<string | null>(null)
  const [isCheckingConsent, setIsCheckingConsent] = useState(false)
  const soundRef = useRef<Audio.Sound | null>(null)
  const [isPlaying, setIsPlaying] = useState(false)
  const isMountedRef = useRef(true)
  const isCreatingSoundRef = useRef(false)

  // Trim state
  const [trimDisplay, setTrimDisplay] = useState({ start: 0, end: 1 }) // fractions 0–1
  const startFracRef = useRef(0)
  const endFracRef = useRef(1)
  const startInitRef = useRef(0)
  const endInitRef = useRef(1)

  const recording = useRef<Audio.Recording | null>(null)
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const durationMsRef = useRef(0)
  const barsRef = useRef<Animated.Value[]>(
    Array.from({ length: BAR_COUNT }, () => new Animated.Value(SILENT_LEVEL))
  )
  const meterHistoryRef = useRef<number[]>(Array(BAR_COUNT).fill(SILENT_LEVEL))

  // ── PanResponders for trim handles ────────────────────────────────────────
  const startPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { startInitRef.current = startFracRef.current },
      onPanResponderMove: (_, { dx }) => {
        const f = Math.max(0, Math.min(endFracRef.current - 0.05, startInitRef.current + dx / WAVEFORM_WIDTH))
        startFracRef.current = f
        setTrimDisplay({ start: f, end: endFracRef.current })
      },
    })
  ).current

  const endPan = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onPanResponderGrant: () => { endInitRef.current = endFracRef.current },
      onPanResponderMove: (_, { dx }) => {
        const f = Math.max(startFracRef.current + 0.05, Math.min(1, endInitRef.current + dx / WAVEFORM_WIDTH))
        endFracRef.current = f
        setTrimDisplay({ start: startFracRef.current, end: f })
      },
    })
  ).current

  // ── Lifecycle ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (!visible) {
      stopEverything()
      setState('idle')
      setDurationMs(0)
      setRecordingUri(null)
      resetBars()
      resetTrim()
    }
  }, [visible])

  // Preload an existing audio URI directly into 'stopped' state for trim/review
  useEffect(() => {
    if (visible && preloadUri) {
      // Extract trim from preloadUri if present (e.g. ?t=start,end or &t=start,end)
      const match = preloadUri.match(/[?&]t=(\d+),(\d+)/)
      const tStart = match ? parseInt(match[1], 10) : 0
      const tEnd = match ? parseInt(match[2], 10) : 0

      // Strip query parameters for local playback
      const cleanUri = preloadUri.split('?')[0]
      setRecordingUri(cleanUri)

      const wv = preloadWaveform ?? Array(BAR_COUNT).fill(0.5)
      meterHistoryRef.current = [...wv]
      wv.forEach((v, i) => barsRef.current[i]?.setValue(v))
      
      setState(startInTrim ? 'trimming' : 'stopped')

      // Briefly load the audio to determine the exact raw original duration
      Audio.Sound.createAsync({ uri: cleanUri }).then(({ sound, status }) => {
        if (status.isLoaded) {
          const originalDuration = status.durationMillis ?? preloadDurationMs ?? 0
          setDurationMs(originalDuration)
          sound.unloadAsync().catch(() => {})

          if (tStart > 0 || tEnd > 0) {
            const startFrac = originalDuration > 0 ? Math.min(0.95, tStart / originalDuration) : 0
            const endFrac = originalDuration > 0 ? Math.max(startFrac + 0.05, Math.min(1, tEnd / originalDuration)) : 1
            startFracRef.current = startFrac
            endFracRef.current = endFrac
            setTrimDisplay({ start: startFrac, end: endFrac })
          } else {
            resetTrim()
          }
        } else {
          throw new Error('Sound not loaded')
        }
      }).catch(() => {
        const originalDuration = preloadDurationMs ?? 0
        setDurationMs(originalDuration)
        if (tStart > 0 || tEnd > 0) {
          const startFrac = originalDuration > 0 ? Math.min(0.95, tStart / originalDuration) : 0
          const endFrac = originalDuration > 0 ? Math.max(startFrac + 0.05, Math.min(1, tEnd / originalDuration)) : 1
          startFracRef.current = startFrac
          endFracRef.current = endFrac
          setTrimDisplay({ start: startFrac, end: endFrac })
        } else {
          resetTrim()
        }
      })
    }
  }, [visible, preloadUri])

  useEffect(() => {
    isMountedRef.current = true
    return () => {
      isMountedRef.current = false
      stopEverything()
    }
  }, [])

  function resetBars() {
    meterHistoryRef.current = Array(BAR_COUNT).fill(SILENT_LEVEL)
    barsRef.current.forEach((bar) => bar.setValue(SILENT_LEVEL))
  }

  function resetTrim() {
    startFracRef.current = 0
    endFracRef.current = 1
    setTrimDisplay({ start: 0, end: 1 })
  }

  function pushMeterLevel(db: number) {
    const level = dbToLevel(db)
    meterHistoryRef.current.shift()
    meterHistoryRef.current.push(level)
    barsRef.current.forEach((bar, i) => bar.setValue(meterHistoryRef.current[i]))
  }

  async function stopEverything() {
    if (timerRef.current) clearInterval(timerRef.current)
    try { await recording.current?.stopAndUnloadAsync() } catch {}
    try { await soundRef.current?.unloadAsync() } catch {}
    recording.current = null
    soundRef.current = null
    if (isMountedRef.current) setIsPlaying(false)
  }

  // ── Recording ─────────────────────────────────────────────────────────────
  async function checkVoiceConsent(): Promise<boolean> {
    const seen = await AsyncStorage.getItem(VOICE_CONSENT_KEY)
    if (seen === 'granted') return true
    return new Promise((resolve) => {
      Alert.alert(
        'Voice Transcription',
        'Your recording will be transcribed using OpenAI Whisper. The audio is processed securely and is never used to train AI models. Transcripts are stored only in your private journal.',
        [
          { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
          {
            text: 'Continue',
            onPress: async () => {
              await AsyncStorage.setItem(VOICE_CONSENT_KEY, 'granted')
              resolve(true)
            },
          },
        ]
      )
    })
  }

  async function startRecording() {
    if (isCheckingConsent) return
    setIsCheckingConsent(true)
    const consented = await checkVoiceConsent()
    setIsCheckingConsent(false)
    if (!consented) return
    try {
      const { granted } = await Audio.requestPermissionsAsync()
      if (!granted) {
        Alert.alert('Microphone access needed', 'Please allow microphone access in Settings.')
        return
      }
      await Audio.setAudioModeAsync({ allowsRecordingIOS: true, playsInSilentModeIOS: true })
      resetBars()
      const { recording: rec } = await Audio.Recording.createAsync(
        {
          isMeteringEnabled: true,
          android: {
            extension: '.m4a',
            outputFormat: Audio.AndroidOutputFormat.MPEG_4,
            audioEncoder: Audio.AndroidAudioEncoder.AAC,
            sampleRate: 44100,
            numberOfChannels: 1,
            bitRate: 128000,
          },
          ios: {
            extension: '.m4a',
            outputFormat: Audio.IOSOutputFormat.MPEG4AAC,
            audioQuality: Audio.IOSAudioQuality.HIGH,
            sampleRate: 44100,
            numberOfChannels: 1,
            bitRate: 128000,
            linearPCMBitDepth: 16,
            linearPCMIsBigEndian: false,
            linearPCMIsFloat: false,
          },
          web: { mimeType: 'audio/webm', bitsPerSecond: 128000 },
        },
        (status) => { if (status.isRecording) pushMeterLevel(status.metering ?? -60) },
        100
      )
      recording.current = rec
      setState('recording')
      setDurationMs(0)
      durationMsRef.current = 0
      timerRef.current = setInterval(() => {
        durationMsRef.current += 100
        if (durationMsRef.current >= MAX_DURATION_MS) {
          setDurationMs(MAX_DURATION_MS)
          stopRecording()
        } else {
          setDurationMs(durationMsRef.current)
        }
      }, 100)
    } catch (e: any) {
      Alert.alert('Recording failed', e?.message ?? 'Could not start recording.')
    }
  }

  async function stopRecording() {
    if (!recording.current) return
    if (timerRef.current) clearInterval(timerRef.current)
    try {
      await recording.current.stopAndUnloadAsync()
      const uri = recording.current.getURI()
      recording.current = null
      setRecordingUri(uri ?? null)
      setState('stopped')
    } catch (e: any) {
      Alert.alert('Error', e?.message)
    }
  }

  // ── Upload from library ────────────────────────────────────────────────────
  async function uploadFromLibrary() {
    const consented = await checkVoiceConsent()
    if (!consented) return
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: 'audio/*', copyToCacheDirectory: true })
      if (result.canceled) return
      const uri = result.assets[0].uri
      const { sound: s, status } = await Audio.Sound.createAsync({ uri })
      const dur = status.isLoaded ? (status.durationMillis ?? 0) : 0
      await s.unloadAsync()
      if (dur > MAX_DURATION_MS) {
        Alert.alert('Too long', 'Voice memos are limited to 10 minutes. Please trim the file before uploading.')
        return
      }
      setDurationMs(dur)
      setRecordingUri(uri)
      setState('stopped')
    } catch (e: any) {
      Alert.alert('Upload failed', e?.message ?? 'Could not load the audio file.')
    }
  }

  // ── Playback ──────────────────────────────────────────────────────────────
  async function togglePlayback() {
    if (!recordingUri) return
    // Prevent concurrent sound creation
    if (isCreatingSoundRef.current) return
    const trimStartMs = Math.round(startFracRef.current * durationMs)

    if (isPlaying) {
      await soundRef.current?.pauseAsync()
      if (isMountedRef.current) setIsPlaying(false)
      return
    }
    if (soundRef.current) {
      await soundRef.current.setPositionAsync(trimStartMs)
      await soundRef.current.playAsync()
      if (isMountedRef.current) setIsPlaying(true)
    } else {
      isCreatingSoundRef.current = true
      try {
        const { sound: s } = await Audio.Sound.createAsync(
          { uri: recordingUri },
          { shouldPlay: true, positionMillis: trimStartMs },
          (status) => {
            if (!status.isLoaded) return
            // Stop at trim end
            const trimEndMs = Math.round(endFracRef.current * durationMs)
            if (status.positionMillis >= trimEndMs) {
              s.pauseAsync()
              if (isMountedRef.current) setIsPlaying(false)
            }
            if (status.didJustFinish && isMountedRef.current) setIsPlaying(false)
          }
        )
        soundRef.current = s
        if (isMountedRef.current) setIsPlaying(true)
      } finally {
        isCreatingSoundRef.current = false
      }
    }
  }

  function handleSave() {
    if (!recordingUri) return
    const trimStartMs = Math.round(trimDisplay.start * durationMs)
    const trimEndMs = Math.round(trimDisplay.end * durationMs)
    onSave(recordingUri, trimEndMs - trimStartMs, trimStartMs, trimEndMs, [...meterHistoryRef.current], durationMs)
  }

  function enterTrim() {
    resetTrim()
    setIsPlaying(false)
    soundRef.current?.pauseAsync()
    setState('trimming')
  }

  function handleDiscard() {
    stopEverything()
    onClose()
  }

  const formatTime = (ms: number) => {
    const s = Math.floor(ms / 1000)
    const m = Math.floor(s / 60)
    return `${m}:${String(s % 60).padStart(2, '0')}`
  }

  const trimmedMs = Math.round((trimDisplay.end - trimDisplay.start) * durationMs)

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={handleDiscard}>
      <View style={styles.overlay}>
        <View style={styles.sheet}>
          {/* Header */}
          <View style={styles.header}>
            <TouchableOpacity
              onPress={state === 'trimming' ? () => setState('stopped') : handleDiscard}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={state === 'trimming' ? 'Cancel trim' : 'Discard recording'}
            >
              <Text style={styles.discardLabel}>{state === 'trimming' ? 'Cancel.' : 'Discard.'}</Text>
            </TouchableOpacity>
            <Text style={styles.title} accessibilityRole="header">
              {state === 'trimming' ? 'Trim Memo' : 'Voice Memo'}
            </Text>
            {(state === 'stopped' || state === 'trimming') ? (
              <TouchableOpacity onPress={handleSave} hitSlop={8} accessibilityRole="button" accessibilityLabel="Save recording">
                <Text style={styles.saveLabel}>Keep.</Text>
              </TouchableOpacity>
            ) : (
              <View style={{ width: 44 }} />
            )}
          </View>

          {/* Waveform / Trim bar */}
          {state === 'trimming' ? (
            <View style={styles.trimWrapper}>
              {/* Waveform behind the trim region */}
              <View style={styles.trimTrack}>
                {barsRef.current.map((bar, i) => {
                  const frac = i / (BAR_COUNT - 1)
                  const inRegion = frac >= trimDisplay.start && frac <= trimDisplay.end
                  return (
                    <Animated.View
                      key={i}
                      style={[
                        styles.bar,
                        {
                          transform: [{ scaleY: bar }],
                          backgroundColor: inRegion ? colors.terracotta : colors.inkTertiary,
                          opacity: inRegion ? 1 : 0.25,
                        },
                      ]}
                    />
                  )
                })}

                {/* Start handle */}
                <View
                  style={[styles.trimHandle, { left: trimDisplay.start * WAVEFORM_WIDTH - HANDLE_W / 2 }]}
                  {...startPan.panHandlers}
                >
                  <View style={styles.trimHandleBar}>
                    <View style={styles.trimHandleDot} />
                  </View>
                </View>

                {/* End handle */}
                <View
                  style={[styles.trimHandle, { left: trimDisplay.end * WAVEFORM_WIDTH - HANDLE_W / 2 }]}
                  {...endPan.panHandlers}
                >
                  <View style={styles.trimHandleBar}>
                    <View style={styles.trimHandleDot} />
                  </View>
                </View>
              </View>
              <Text style={styles.trimDuration}>
                {formatTime(Math.round(trimDisplay.start * durationMs))} – {formatTime(Math.round(trimDisplay.end * durationMs))} · {formatTime(trimmedMs)}
              </Text>
            </View>
          ) : (
            <View style={styles.waveContainer}>
              {barsRef.current.map((bar, i) => (
                <Animated.View
                  key={i}
                  style={[
                    styles.bar,
                    {
                      transform: [{ scaleY: bar }],
                      backgroundColor: state === 'recording' ? colors.terracotta : colors.inkTertiary,
                      opacity: state === 'idle' ? 0.2 : 1,
                    },
                  ]}
                />
              ))}
            </View>
          )}

          {/* Timer */}
          <Text style={styles.timer}>{formatTime(trimmedMs)}</Text>

          {/* Status label */}
          <Text style={styles.statusLabel}>
            {state === 'idle' && 'Tap to begin recording.'}
            {state === 'recording' && 'Recording…'}
            {state === 'stopped' && 'Done. Review or keep.'}
            {state === 'trimming' && 'Drag handles to trim.'}
          </Text>

          {/* Controls */}
          <View style={styles.controls}>
            {(state === 'stopped' || state === 'trimming') && (
              <TouchableOpacity
                style={styles.playButton}
                onPress={togglePlayback}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel={isPlaying ? 'Pause playback' : 'Play recording'}
              >
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={22} color={colors.ink} />
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.recordButton, state === 'recording' && styles.recordButtonActive]}
              onPress={state === 'recording' ? stopRecording : startRecording}
              activeOpacity={0.8}
              disabled={state === 'stopped' || state === 'trimming' || isCheckingConsent}
              accessibilityRole="button"
              accessibilityLabel={state === 'recording' ? 'Stop recording' : 'Start recording'}
              accessibilityState={{ busy: state === 'recording', disabled: state === 'stopped' || state === 'trimming' }}
            >
              {state === 'recording' ? (
                <View style={styles.stopIcon} />
              ) : (
                <View style={styles.micIcon}>
                  <Ionicons
                    name="mic"
                    size={28}
                    color={state === 'stopped' || state === 'trimming' ? colors.inkTertiary : colors.bg}
                  />
                </View>
              )}
            </TouchableOpacity>

            {state === 'stopped' && (
              <TouchableOpacity
                style={styles.trimButton}
                onPress={enterTrim}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Trim recording"
              >
                <Ionicons name="cut-outline" size={20} color={colors.inkTertiary} />
              </TouchableOpacity>
            )}
            {state === 'trimming' && <View style={{ width: 44 }} />}
          </View>

          {/* Upload from library — only shown in idle state */}
          {state === 'idle' && (
            <TouchableOpacity
              style={styles.uploadRow}
              onPress={uploadFromLibrary}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Upload audio from library"
            >
              <Ionicons name="folder-open-outline" size={15} color={colors.inkTertiary} />
              <Text style={styles.uploadLabel}>Already captured? Upload from library.</Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.bg,
    paddingTop: 20,
    paddingBottom: 48,
    paddingHorizontal: 24,
    gap: 16,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    fontFamily: fonts.uiBold,
    fontSize: 16,
    color: colors.ink,
  },
  discardLabel: {
    fontFamily: fonts.ui,
    fontSize: 15,
    color: colors.inkTertiary,
  },
  saveLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.terracotta,
  },

  waveContainer: {
    height: 80,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    marginVertical: 8,
  },

  // Trim
  trimWrapper: {
    gap: 8,
    marginVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trimTrack: {
    width: WAVEFORM_WIDTH,
    height: 80,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    position: 'relative',
  },
  trimHandle: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: HANDLE_W,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
  trimHandleBar: {
    width: 3,
    height: 60, // Match the exact audio waveform height!
    backgroundColor: colors.terracotta,
    borderRadius: 2,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  trimHandleDot: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.terracotta,
    borderWidth: 2,
    borderColor: '#FFF', // Contrast ring
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1.5 },
    shadowOpacity: 0.3,
    shadowRadius: 2,
    elevation: 3,
  },
  trimDuration: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.inkTertiary,
    textAlign: 'center',
  },

  bar: {
    width: 3,
    height: 60,
    borderRadius: 2,
  },

  timer: {
    fontFamily: fonts.display,
    fontSize: 36,
    color: colors.ink,
    textAlign: 'center',
    letterSpacing: -1,
  },
  statusLabel: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkTertiary,
    textAlign: 'center',
  },

  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 32,
    marginTop: 8,
  },
  recordButton: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recordButtonActive: {
    backgroundColor: colors.terracotta,
  },
  micIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stopIcon: {
    width: 22,
    height: 22,
    backgroundColor: colors.bg,
  },
  playButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trimButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  uploadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingBottom: 4,
  },
  uploadLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkTertiary,
  },
})
