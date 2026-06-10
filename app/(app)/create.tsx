import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import {
  View, Text, StyleSheet, TouchableOpacity,
  KeyboardAvoidingView, Platform, TextInput, Alert, Modal, Pressable,
  FlatList, NativeModules, NativeEventEmitter,
} from 'react-native'
import { ScrollView } from 'react-native-gesture-handler'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { isExpoGo } from '../../src/lib/platform'
import VideoTrim, { showEditor } from 'react-native-video-trim'

import { SortableRow } from '@/components/HorizontalDragList'

import * as Location from 'expo-location'
import * as Haptics from 'expo-haptics'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { useFocusEffect } from '@react-navigation/native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Image } from 'expo-image'
import * as ImagePicker from 'expo-image-picker'
import DateTimePicker from '@react-native-community/datetimepicker'
import { Ionicons } from '@expo/vector-icons'
import { VoiceRecorder } from '@/components/VoiceRecorder'
import { PromptPicker } from '@/components/PromptPicker'
import { DraftPickerSheet } from '@/components/DraftPickerSheet'
import { useAuthStore, useProfile } from '@/store/auth.store'
import { useJournalStore, useMemberJournals } from '@/store/journal.store'
import { useSubscription } from '@/hooks/useSubscription'
import { entriesService } from '@/services/entries.service'
import { mediaService } from '@/services/media.service'
import { transcriptionService } from '@/services/transcription.service'
import { promptsService } from '@/services/prompts.service'
import { colors, fonts } from '@/lib/theme'
import { Video, ResizeMode } from 'expo-av'
import { VoiceMemoPlayer } from '@/components/VoiceMemoPlayer'
import { EntryMedia } from '@/types/database'

function entryWaveform(seed: string): number[] {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (Math.imul(31, h) + seed.charCodeAt(i)) | 0
  return Array.from({ length: 28 }, () => {
    h = (Math.imul(1664525, h) + 1013904223) | 0
    return 0.2 + 0.7 * ((h >>> 0) / 4294967296)
  })
}

type PickedMedia =
  | { uri: string; type: 'photo'; mimeType: string; aspectRatio: number }
  | { uri: string; type: 'video'; mimeType: string; aspectRatio: number; thumbnailUri: string; durationS: number }
type ExistingMedia = { kind: 'existing'; id: string; storagePath: string; thumbnailPath: string | null; signedUri: string | null; signedThumbnailUri: string | null; aspectRatio: number | null; mediaType: string; durationSeconds: number | null }

// Unified draggable item
type MediaItem = ExistingMedia | PickedMedia

export default function CreateScreen() {
  const router = useRouter()
  const params = useLocalSearchParams<{ entryId?: string; promptBody?: string; returnTo?: string; journalId?: string }>()
  const [isEditing, setIsEditing] = useState(false)
  const { user } = useAuthStore()
  const profile = useProfile()
  const { journal, upsertEntry, removeEntry, activeSharedJournalId, feedMode, lastTab, setFeedMode, setActiveSharedJournalId, upsertDraft, setDrafts } = useJournalStore()
  const drafts = useJournalStore((s) => s.drafts)
  const memberJournals = useMemberJournals()
  const { canUseVoice, canUseTags, canUploadVideo, maxPhotosPerEntry, maxVideosPerEntry, maxEntriesPerMonth, isPlus } = useSubscription()
  const maxAttachmentsPerEntry = maxPhotosPerEntry + maxVideosPerEntry + (canUseVoice ? 1 : 0)


  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [tags, setTags] = useState<string[]>([])
  const [tagInput, setTagInput] = useState('')
  const [allJournalTags, setAllJournalTags] = useState<string[]>([])
  const [sharingScope, setSharingScope] = useState<'private' | 'family' | 'extended'>('private')
  const [media, setMedia] = useState<PickedMedia[]>([])
  const [selectedPrompt, setSelectedPrompt] = useState<{ body: string; id?: string; isMine?: boolean } | null>(
    params.promptBody ? { body: params.promptBody } : null
  )
  const [showPromptPicker, setShowPromptPicker] = useState(false)
  const [isLoading, setIsLoading] = useState(false)
  const [recordedAt, setRecordedAt] = useState(new Date())
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [previewUri, setPreviewUri] = useState<string | null>(null)
  const [previewVideoUri, setPreviewVideoUri] = useState<string | null>(null)
  const [isPreviewVideoFinished, setIsPreviewVideoFinished] = useState(false)
  const [showVoiceRecorder, setShowVoiceRecorder] = useState(false)
  const [existingMedia, setExistingMedia] = useState<ExistingMedia[]>([])
  const [removedMediaIds, setRemovedMediaIds] = useState<string[]>([])
  const [audioPlayerSource, setAudioPlayerSource] = useState<ExistingMedia | null>(null)
  const [trimReplacingId, setTrimReplacingId] = useState<string | null>(null)
  const [trimModeOnOpen, setTrimModeOnOpen] = useState(false)
  const [voicePreload, setVoicePreload] = useState<{ uri: string; durationMs: number; waveform: number[] } | null>(null)
  const [showTagArea, setShowTagArea] = useState(false)
  const [selectedJournalIds, setSelectedJournalIds] = useState<string[]>([])
  const [originalJournalIds, setOriginalJournalIds] = useState<string[]>([])
  const [locationName, setLocationName] = useState<string | null>(null)
  const [locationLat, setLocationLat] = useState<number | null>(null)
  const [locationLng, setLocationLng] = useState<number | null>(null)
  const [showLocationInput, setShowLocationInput] = useState(false)
  const [locationInputText, setLocationInputText] = useState('')
  const [isFetchingLocation, setIsFetchingLocation] = useState(false)
  const [entryLimitReached, setEntryLimitReached] = useState(false)
  const [showDragHint, setShowDragHint] = useState(true)
  const dragHintTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const [isDraftEntry, setIsDraftEntry] = useState(false)
  const [showDraftPicker, setShowDraftPicker] = useState(false)
  const [currentDraftId, setCurrentDraftId] = useState<string | null>(null)
  const [scopeDropdownOpen, setScopeDropdownOpen] = useState(false)

  const trimmingVideoAspectRatio = useRef<number>(16 / 9)

  // True when the user already has the max number of photos (5) — disables the camera/gallery buttons
  const currentPhotoCount = useMemo(() =>
    media.filter((m) => !(m as any)._isAudio && m.type !== 'video').length +
    existingMedia.filter((m) => !removedMediaIds.includes(m.id) && m.mediaType !== 'audio' && m.mediaType !== 'video').length
    , [media, existingMedia, removedMediaIds])
  const isPhotoLimitReached = currentPhotoCount >= maxPhotosPerEntry
  const currentVideoCount = useMemo(() =>
    media.filter((m) => m.type === 'video').length +
    existingMedia.filter((m) => m.mediaType === 'video' && !removedMediaIds.includes(m.id)).length
    , [media, existingMedia, removedMediaIds])
  // Disable buttons only when BOTH photos AND videos are at their limits
  const isMediaLimitReached = isPhotoLimitReached && (!canUploadVideo || currentVideoCount >= maxVideosPerEntry)

  useEffect(() => {
    const activeModule = VideoTrim || NativeModules.VideoTrim
    if (!activeModule) return

    const handleFinishTrimming = async (event: any) => {
      console.log('[VideoTrim] onFinishTrimming event:', event)
      const outputPath = event.outputPath
      if (!outputPath) return

      try {
        let trimmedUri = outputPath

        // Decode URL-encoded characters (like %20 for spaces)
        try {
          trimmedUri = decodeURIComponent(trimmedUri)
        } catch { }

        // Ensure it has file:// prefix if it's a local file path
        if (
          trimmedUri &&
          !trimmedUri.startsWith('file://') &&
          !trimmedUri.startsWith('content://') &&
          !trimmedUri.startsWith('http://') &&
          !trimmedUri.startsWith('https://')
        ) {
          trimmedUri = trimmedUri.startsWith('/') ? `file://${trimmedUri}` : `file:///${trimmedUri}`
        }

        console.log('[VideoTrim] Normalized trimmed URI:', trimmedUri)

        // Generate thumbnail using media service
        const thumbnailUri = await mediaService.generateThumbnail(trimmedUri)
        const durationS = event.duration ? Math.round(event.duration / 1000) : 0

        setMedia((prev) => [...prev, {
          uri: trimmedUri,
          type: 'video' as const,
          mimeType: 'video/mp4',
          aspectRatio: trimmingVideoAspectRatio.current,
          thumbnailUri,
          durationS,
        }])
      } catch (err) {
        console.error('[VideoTrim] Processing error:', err)
        Alert.alert('Error', 'Could not process the trimmed video.')
      }
    }

    const handleError = (event: any) => {
      console.error('[VideoTrim] onError event:', event)
      Alert.alert('Trimming error', event.message ?? 'An error occurred during trimming.')
    }

    // 1. Subscribe via NativeEventEmitter (standard old arch, and some new arch setups)
    let eventEmitterSubscription: any = null
    try {
      const eventEmitter = new NativeEventEmitter(activeModule)
      eventEmitterSubscription = eventEmitter.addListener('VideoTrim', (event) => {
        if (event.name === 'onFinishTrimming') {
          handleFinishTrimming(event)
        } else if (event.name === 'onError') {
          handleError(event)
        }
      })
    } catch (e) {
      if (__DEV__) console.warn('[VideoTrim] NativeEventEmitter initialization failed:', e)
    }

    // 2. Subscribe via direct turbo module methods (new arch)
    let turboFinishSub: any = null
    let turboErrorSub: any = null
    try {
      if (typeof activeModule.onFinishTrimming === 'function') {
        turboFinishSub = activeModule.onFinishTrimming((event: any) => {
          handleFinishTrimming(event)
        })
      }
      if (typeof activeModule.onError === 'function') {
        turboErrorSub = activeModule.onError((event: any) => {
          handleError(event)
        })
      }
    } catch (e) {
      if (__DEV__) console.warn('[VideoTrim] TurboModule events subscription failed:', e)
    }

    return () => {
      if (eventEmitterSubscription) {
        eventEmitterSubscription.remove()
      }
      if (turboFinishSub && typeof turboFinishSub.remove === 'function') {
        turboFinishSub.remove()
      }
      if (turboErrorSub && typeof turboErrorSub.remove === 'function') {
        turboErrorSub.remove()
      }
    }
  }, [])

  const bodyRef = useRef<TextInput>(null)
  const tagInputRef = useRef<TextInput>(null)
  const previewVideoRef = useRef<any>(null)

  function goBack() {
    const returnTab = params.returnTo || 'feed'
    router.setParams({ entryId: '', returnTo: '', journalId: '' })
    router.navigate(`/(app)/${returnTab}` as any)
  }

  useEffect(() => {
    if (showTagArea) tagInputRef.current?.focus()
  }, [showTagArea])

  // Auto-dismiss drag hint after 3 seconds once 2+ media items are present
  const totalMediaCount = existingMedia.filter(m => !removedMediaIds.includes(m.id)).length + media.length
  useEffect(() => {
    if (totalMediaCount >= 2 && showDragHint) {
      dragHintTimer.current = setTimeout(() => setShowDragHint(false), 3000)
      return () => { if (dragHintTimer.current) clearTimeout(dragHintTimer.current) }
    }
  }, [totalMediaCount, showDragHint])


  const hasContent = isEditing || title.trim().length > 0 || body.trim().length > 0 || media.length > 0

  // Load all journal tags for autocomplete
  useEffect(() => {
    if (!journal?.id) return
    entriesService.fetchAllTags(journal.id)
      .then((data) => setAllJournalTags(data.map((t) => t.tag)))
      .catch(() => { })
  }, [journal?.id])

  // Load drafts into the store so the count badge stays current
  useEffect(() => {
    if (!journal?.id) return
    entriesService.fetchDrafts(journal.id).then(setDrafts).catch(() => { })
  }, [journal?.id])

  const tagSuggestions = tagInput.length >= 2
    ? allJournalTags.filter((t) => t.startsWith(tagInput.toLowerCase()) && !tags.includes(t))
    : []

  useFocusEffect(useCallback(() => {
    // Re-check entry limit every time screen is focused so deletions are reflected
    if (!params.entryId && maxEntriesPerMonth !== Infinity && user) {
      setEntryLimitReached(false)
      Promise.all([
        entriesService.countThisMonth(user.id),
        entriesService.countTotal(user.id),
      ]).then(([monthly, lifetime]) => {
        if (monthly >= maxEntriesPerMonth || lifetime >= 50) setEntryLimitReached(true)
      }).catch(() => { })
    }

    if (params.entryId) {
      setIsEditing(true)
      setMedia([])
      setExistingMedia([])
      setRemovedMediaIds([])
      entriesService.fetchEntry(params.entryId).then((entry) => {
        setIsDraftEntry(entry.is_draft ?? false)
        setTitle(entry.title ?? '')
        setBody(entry.body ?? '')
        const entryTags = entry.entry_tags.map((t) => t.tag)
        setTags(entryTags)
        if (entryTags.length > 0) setShowTagArea(true)
        setTagInput('')
        const scope = entry.sharing_scope as 'private' | 'family' | 'extended'
        setSharingScope(scope)
        if (scope === 'family') {
          entriesService.getEntryJournals(params.entryId!).then((ids) => {
            setSelectedJournalIds(ids)
            setOriginalJournalIds(ids)
          }).catch(() => { })
        } else {
          setSelectedJournalIds([])
          setOriginalJournalIds([])
        }
        setRecordedAt(new Date(entry.recorded_at ?? Date.now()))
        setLocationName(entry.location_name ?? null)
        setLocationLat(entry.location_lat ?? null)
        setLocationLng(entry.location_lng ?? null)
        setLocationInputText(entry.location_name ?? '')
        const attachments = entry.entry_media
          .filter((m) => m.type === 'photo' || m.type === 'video' || m.type === 'audio')
          .sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
        Promise.all(
          attachments.map(async (m) => ({
            kind: 'existing' as const,
            id: m.id,
            storagePath: m.storage_path,
            thumbnailPath: m.thumbnail_path ?? null,
            signedUri: await mediaService.getSignedUrl(m.storage_path).catch(() => null),
            signedThumbnailUri: m.thumbnail_path ? await mediaService.getSignedUrl(m.thumbnail_path).catch(() => null) : null,
            aspectRatio: m.aspect_ratio ?? null,
            mediaType: m.type,
            durationSeconds: m.duration_s ?? null,
          }))
        ).then(setExistingMedia)
      })
    } else {
      setIsEditing(false)
      setIsDraftEntry(false)
      setCurrentDraftId(null)
      setTitle('')
      setBody('')
      setTags([])
      setTagInput('')
      if (params.journalId) {
        setSharingScope('family')
        setSelectedJournalIds([params.journalId])
      } else if (lastTab === 'social') {
        setSharingScope('extended')
        setSelectedJournalIds([])
      } else if (feedMode === 'shared' && activeSharedJournalId) {
        setSharingScope('family')
        setSelectedJournalIds([activeSharedJournalId])
      } else {
        setSharingScope('private')
        setSelectedJournalIds([])
      }
      setOriginalJournalIds([])
      setMedia([])
      setExistingMedia([])
      setRemovedMediaIds([])
      setSelectedPrompt(null)
      setRecordedAt(new Date())
      setShowDatePicker(false)
      setPreviewUri(null)
      setShowTagArea(false)
      setLocationName(null)
      setLocationLat(null)
      setLocationLng(null)
      setLocationInputText('')
      setShowLocationInput(false)
    }
  }, [params.entryId, params.journalId, feedMode, activeSharedJournalId, lastTab, maxEntriesPerMonth]))

  async function openCamera() {
    // Only block camera if photos are full AND no video capability (can't take a video either)
    if (isPhotoLimitReached && !canUploadVideo) {
      Alert.alert('Photo Limit Reached', `You can add up to ${maxPhotosPerEntry} photos per entry.`)
      return
    }
    const { status } = await ImagePicker.requestCameraPermissionsAsync()
    if (status !== 'granted') {
      Alert.alert('Camera access needed', 'Please allow camera access in Settings.')
      return
    }
    const currentAttachmentCount = media.length + existingMedia.filter((m) => !removedMediaIds.includes(m.id)).length
    if (currentAttachmentCount >= maxAttachmentsPerEntry) {
      if (isPlus) {
        Alert.alert('Limit Reached', `You can add up to ${maxAttachmentsPerEntry} attachments (5 photos, 2 videos, and 1 voice recording) per entry.`)
      } else {
        Alert.alert('Upgrade to Plus', 'Plus members can add up to 5 photos, 2 videos, and 1 voice recording per entry.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription') },
        ])
      }
      return
    }
    const result = await ImagePicker.launchCameraAsync({
      mediaTypes: canUploadVideo ? ImagePicker.MediaTypeOptions.All : ImagePicker.MediaTypeOptions.Images,
      videoMaxDuration: 15,
      quality: 0.85,
    })
    if (result.canceled) return
    const a = result.assets[0]

    if (a.type === 'video') {
      if (!canUploadVideo) {
        Alert.alert('Plus Feature', 'Upgrade to Plus to add videos to your journal.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription') },
        ])
        return
      }
      const currentVideoCount = media.filter((m) => m.type === 'video').length +
        existingMedia.filter((m) => m.mediaType === 'video' && !removedMediaIds.includes(m.id)).length
      if (currentVideoCount >= maxVideosPerEntry) {
        Alert.alert('Video Limit Reached', `Plus members can add up to ${maxVideosPerEntry} videos per entry.`)
        return
      }
      const thumbnailUri = await mediaService.generateThumbnail(a.uri)
      // launchCameraAsync returns duration in seconds (not ms) unlike launchImageLibraryAsync
      setMedia((prev) => [...prev, {
        uri: a.uri, type: 'video' as const, mimeType: a.mimeType ?? 'video/mp4',
        aspectRatio: a.width && a.height ? a.width / a.height : 16 / 9,
        thumbnailUri, durationS: a.duration ? Math.round(a.duration) : 0,
      }])
    } else {
      const keepPhotoCount = existingMedia.filter((m) => !removedMediaIds.includes(m.id) && m.mediaType !== 'audio').length
      const newPhotoCount = media.filter((m) => !(m as any)._isAudio && m.type !== 'video').length
      if (keepPhotoCount + newPhotoCount >= maxPhotosPerEntry) {
        if (isPlus) {
          Alert.alert('Limit Reached', `You can add up to ${maxPhotosPerEntry} photos per entry.`)
        } else {
          Alert.alert('Upgrade to Plus', `Plus members can add up to ${maxPhotosPerEntry} photos per entry.`, [
            { text: 'Not now', style: 'cancel' },
            { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription') },
          ])
        }
        return
      }
      setMedia((prev) => [...prev, {
        uri: a.uri, type: 'photo' as const, mimeType: 'image/jpeg', aspectRatio: a.width / a.height,
      }].slice(0, maxPhotosPerEntry))
    }
  }

  function startTrimmingVideo(uri: string, width?: number, height?: number) {
    const activeModule = VideoTrim || NativeModules.VideoTrim
    if (!activeModule) {
      Alert.alert(
        'Feature Unavailable',
        'Video trimming is not available in the development preview. Please trim it in your Photos app first.'
      )
      return
    }

    trimmingVideoAspectRatio.current = width && height ? width / height : 16 / 9

    showEditor(uri, {
      maxDuration: 15000,
      saveToPhoto: false,
      enablePreciseTrimming: true,
    })
  }

  async function pickFromGallery() {
    // Block immediately if photo limit already reached and no video slots either
    const currentPhotos = media.filter((m) => !(m as any)._isAudio && m.type !== 'video').length +
      existingMedia.filter((m) => !removedMediaIds.includes(m.id) && m.mediaType !== 'audio' && m.mediaType !== 'video').length
    const currentVideos = media.filter((m) => m.type === 'video').length +
      existingMedia.filter((m) => m.mediaType === 'video' && !removedMediaIds.includes(m.id)).length
    if (currentPhotos >= maxPhotosPerEntry && (!canUploadVideo || currentVideos >= maxVideosPerEntry)) {
      Alert.alert('Limit Reached', `You can add up to ${maxPhotosPerEntry} photos and ${maxVideosPerEntry} videos per entry.`)
      return
    }
    const currentAttachmentCount = media.length + existingMedia.filter((m) => !removedMediaIds.includes(m.id)).length
    if (currentAttachmentCount >= maxAttachmentsPerEntry) {
      if (isPlus) {
        Alert.alert('Limit Reached', `You can add up to ${maxAttachmentsPerEntry} attachments (5 photos, 2 videos, and 1 voice recording) per entry.`)
      } else {
        Alert.alert('Upgrade to Plus', 'Plus members can add up to 5 photos, 2 videos, and 1 voice recording per entry.', [
          { text: 'Not now', style: 'cancel' },
          { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription') },
        ])
      }
      return
    }

    const keepPhotoCount = existingMedia.filter((m) => !removedMediaIds.includes(m.id) && m.mediaType !== 'audio').length
    const newPhotoCount = media.filter((m) => !(m as any)._isAudio && m.type !== 'video').length
    const photoSlots = maxPhotosPerEntry - keepPhotoCount - newPhotoCount

    const currentVideoCount = media.filter((m) => m.type === 'video').length +
      existingMedia.filter((m) => m.mediaType === 'video' && !removedMediaIds.includes(m.id)).length
    const videoSlots = maxVideosPerEntry - currentVideoCount

    const totalSlots = maxAttachmentsPerEntry - currentAttachmentCount

    // If photos are full but videos still have room, show videos-only picker
    const photosAreFull = photoSlots <= 0
    const videosAreFull = !canUploadVideo || videoSlots <= 0

    if (photosAreFull && videosAreFull) {
      Alert.alert('Limit Reached', `You have reached the maximum allowed photos (${maxPhotosPerEntry}) and videos (${maxVideosPerEntry}) for this entry.`)
      return
    }

    // Allow picking photos + videos together in one session.
    // selectionLimit covers both types; per-type caps are enforced after selection.
    const selectionLimit = Math.max(1, Math.max(0, photoSlots) + (canUploadVideo ? Math.max(0, videoSlots) : 0))
    const mediaTypes = canUploadVideo ? ImagePicker.MediaTypeOptions.All : ImagePicker.MediaTypeOptions.Images

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes,
      allowsMultipleSelection: true,
      selectionLimit,
      videoMaxDuration: 15,
      quality: 0.85,
    })
    if (result.canceled) return

    const photoAssets = result.assets.filter((a) => a.type !== 'video')
    const videoAssets = result.assets.filter((a) => a.type === 'video')

    let addedCount = 0

    if (photoAssets.length > 0 && photoSlots > 0) {
      const allowedPhotos = Math.min(photoSlots, photoAssets.length)
      const droppedPhotos = photoAssets.length - allowedPhotos
      if (allowedPhotos > 0) {
        setMedia((prev) => {
          const existingUris = new Set(prev.map((m) => m.uri))
          const toAdd: PickedMedia[] = photoAssets
            .filter((a) => !existingUris.has(a.uri))
            .slice(0, allowedPhotos)
            .map((a) => ({ uri: a.uri, type: 'photo' as const, mimeType: 'image/jpeg', aspectRatio: a.width / a.height }))
          addedCount += toAdd.length
          return [...prev, ...toAdd].slice(0, maxPhotosPerEntry)
        })
      }
      if (droppedPhotos > 0) {
        Alert.alert('Photo Limit Reached', `Only ${allowedPhotos} photo${allowedPhotos !== 1 ? 's' : ''} were added. You can add up to ${maxPhotosPerEntry} photos per entry.`)
      }
    }

    if (canUploadVideo && videoAssets.length > 0 && videoSlots > 0) {
      const allowedVideos = Math.min(videoSlots, totalSlots - addedCount)
      const toAddVideos = videoAssets.slice(0, allowedVideos)

      for (const v of toAddVideos) {
        if (v.duration && v.duration > 15500) {
          Alert.alert(
            'Video too long',
            'Videos must be 15 seconds or shorter. Would you like to trim this video now?',
            [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Trim', onPress: () => startTrimmingVideo(v.uri, v.width, v.height) },
            ]
          )
        } else {
          try {
            const thumbnailUri = await mediaService.generateThumbnail(v.uri)
            setMedia((prev) => [...prev, {
              uri: v.uri, type: 'video' as const, mimeType: v.mimeType ?? 'video/mp4',
              aspectRatio: v.width && v.height ? v.width / v.height : 16 / 9,
              thumbnailUri, durationS: v.duration ? Math.round(v.duration / 1000) : 0,
            }])
          } catch {
            Alert.alert('Error', 'Could not process the selected video. Please try again.')
          }
        }
      }

      if (videoAssets.length > allowedVideos) {
        if (allowedVideos === 1) {
          Alert.alert('Video limit reached', 'Only the first video was added because of the limit.')
        } else {
          Alert.alert('Video limit reached', `Only the first ${allowedVideos} videos were added because of the limit.`)
        }
      }
    }
  }

  const removeMediaByUri = useCallback((uri: string) => {
    setMedia((prev) => prev.filter((m) => m.uri !== uri))
  }, [])

  async function handleMicPress() {
    if (canUseVoice) {
      const currentActiveCount = media.length + existingMedia.filter((m) => !removedMediaIds.includes(m.id)).length
      if (currentActiveCount >= maxAttachmentsPerEntry) {
        Alert.alert('Limit Reached', `You can add up to ${maxAttachmentsPerEntry} attachments (5 photos, 2 videos, and 1 voice recording) per entry.`)
        return
      }
      const warned = await AsyncStorage.getItem('voice_limit_shown')
      if (warned) {
        setShowVoiceRecorder(true)
      } else {
        Alert.alert(
          'Long-form and intentional.',
          'Voice memos are capped at 10 minutes and stop automatically.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Start Recording',
              onPress: () => {
                AsyncStorage.setItem('voice_limit_shown', '1').catch(() => { })
                setShowVoiceRecorder(true)
              },
            },
          ]
        )
      }
    } else {
      Alert.alert(
        'Plus Feature',
        'Upgrade to Plus to add voice memos to your journal.',
        [
          { text: 'Not now', style: 'cancel' },
          { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription') },
        ]
      )
    }
  }

  function handleVoiceSave(
    uri: string,
    durationMs: number,
    trimStartMs: number,
    trimEndMs: number,
    waveform: number[],
    originalDurationMs?: number
  ) {
    setShowVoiceRecorder(false)
    const newItem = {
      uri,
      type: 'audio' as const,
      mimeType: 'audio/m4a',
      aspectRatio: 1,
      _isAudio: true,
      durationMs,
      originalDurationMs: originalDurationMs ?? durationMs,
      trimStartMs,
      trimEndMs,
      _waveform: waveform,
    } as any
    if (trimReplacingId) {
      if (trimReplacingId.startsWith('new-')) {
        const replaceUri = trimReplacingId.replace('new-', '')
        setMedia((prev) => prev.map((m) => m.uri === replaceUri && (m as any)._isAudio ? newItem : m))
      } else {
        // Replace a saved-to-DB audio item
        setRemovedMediaIds((prev) => [...prev, trimReplacingId])
        setMedia((prev) => [...prev, newItem])
      }
      setTrimReplacingId(null)
    } else {
      setMedia((prev) => [...prev, newItem])
    }
    setVoicePreload(null)
  }

  async function fetchCurrentLocation() {
    setIsFetchingLocation(true)
    try {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        setShowLocationInput(true)
        return
      }
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })
      const geoResults = await Location.reverseGeocodeAsync({ latitude: pos.coords.latitude, longitude: pos.coords.longitude })
      const geo = geoResults[0]
      const locParts = [geo.city, geo.region]
      if (geo.country && geo.country !== 'United States' && geo.country !== 'US') locParts.push(geo.country)
      const name = geo ? (locParts.filter(Boolean).join(', ').trim() || null) : null
      setLocationLat(pos.coords.latitude)
      setLocationLng(pos.coords.longitude)
      setLocationName(name)
      setLocationInputText(name ?? '')
    } catch {
      setShowLocationInput(true)
    } finally {
      setIsFetchingLocation(false)
    }
  }

  function clearLocation() {
    setLocationName(null)
    setLocationLat(null)
    setLocationLng(null)
    setLocationInputText('')
    setShowLocationInput(false)
  }

  async function save() {
    if (!hasContent || !user || !journal) return
    setIsLoading(true)
    const saveTimeout = setTimeout(() => {
      setIsLoading(false)
      Alert.alert("Save timed out", "The entry couldn't be saved. Check your connection and try again.")
    }, 30000)
    // If the text input is visible and focused, commit the current text value
    const savedLocationName = showLocationInput ? (locationInputText.trim() || null) : locationName
    // Preserve GPS coordinates if the user opened the text input but didn't change the GPS-resolved name
    const locationTextChanged = showLocationInput && locationInputText.trim() !== locationName
    const savedLocationLat = locationTextChanged ? null : locationLat
    const savedLocationLng = locationTextChanged ? null : locationLng
    try {
      let entryId: string
      if (isEditing && params.entryId) {
        await entriesService.updateEntry(params.entryId, {
          title: title.trim() || null,
          body: body.trim() || null,
          is_shared: sharingScope !== 'private',
          sharing_scope: sharingScope,
          recorded_at: recordedAt.toISOString(),
          location_name: savedLocationName,
          location_lat: savedLocationLat,
          location_lng: savedLocationLng,
        })
        for (const id of removedMediaIds) {
          const m = existingMedia.find((e) => e.id === id)
          if (m) await mediaService.deleteMedia(id, m.storagePath, m.thumbnailPath ?? undefined)
        }
        let keepCount = 0
        for (const m of existingMedia) {
          if (!removedMediaIds.includes(m.id)) {
            await mediaService.updateMediaOrder(m.id, keepCount)
            keepCount++
          }
        }
        for (let i = 0; i < media.length; i++) {
          const m = media[i] as any
          if (m._isAudio) {
            const path = await mediaService.uploadFile(journal.id, params.entryId, m.uri, 'audio', m.mimeType ?? 'audio/m4a')
            const dbPath = (m.trimStartMs !== undefined && m.trimEndMs !== undefined)
              ? `${path}?t=${m.trimStartMs},${m.trimEndMs}`
              : path
            const attached = await mediaService.attachMedia(params.entryId, dbPath, 'audio', keepCount + i, Math.round(m.durationMs / 1000))
            transcriptionService.transcribeMedia(attached.id).catch(err => console.error('[CreateEntry] transcribeMedia failed:', err))
          } else if (m.type === 'video') {
            const compressed = await mediaService.compressVideo(m.uri)
            const thumbPath = await mediaService.uploadFile(journal.id, params.entryId, m.thumbnailUri, 'photo', 'image/jpeg')
            const videoPath = await mediaService.uploadFile(journal.id, params.entryId, compressed, 'video', m.mimeType)
            await mediaService.attachMedia(params.entryId, videoPath, 'video', keepCount + i, m.durationS, m.aspectRatio, thumbPath)
          } else {
            const resizedUri = await mediaService.resizeForUpload(m.uri)
            const path = await mediaService.uploadFile(journal.id, params.entryId, resizedUri, m.type, m.mimeType)
            const attached = await mediaService.attachMedia(params.entryId, path, m.type, keepCount + i, undefined, m.aspectRatio)
            if (m.type === 'photo' && profile?.photo_analysis_enabled) mediaService.tagPhoto(attached.id).catch(() => { })
          }
        }
        entryId = params.entryId
      } else {
        const entry = await entriesService.createEntry({
          journal_id: journal.id,
          author_id: user.id,
          title: title.trim() || null,
          body: body.trim() || null,
          is_shared: sharingScope !== 'private',
          sharing_scope: sharingScope,
          prompt_id: selectedPrompt?.id?.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
            ? selectedPrompt.id : null,
          location_name: savedLocationName,
          location_lat: savedLocationLat,
          location_lng: savedLocationLng,
          recorded_at: recordedAt.toISOString(),
        })
        for (let i = 0; i < media.length; i++) {
          const m = media[i] as any
          if (m._isAudio) {
            const path = await mediaService.uploadFile(journal.id, entry.id, m.uri, 'audio', m.mimeType ?? 'audio/m4a')
            const dbPath = (m.trimStartMs !== undefined && m.trimEndMs !== undefined)
              ? `${path}?t=${m.trimStartMs},${m.trimEndMs}`
              : path
            const attached = await mediaService.attachMedia(entry.id, dbPath, 'audio', i, Math.round(m.durationMs / 1000))
            transcriptionService.transcribeMedia(attached.id).catch(err => console.error('[CreateEntry] transcribeMedia failed:', err))
          } else if (m.type === 'video') {
            const compressed = await mediaService.compressVideo(m.uri)
            const thumbPath = await mediaService.uploadFile(journal.id, entry.id, m.thumbnailUri, 'photo', 'image/jpeg')
            const videoPath = await mediaService.uploadFile(journal.id, entry.id, compressed, 'video', m.mimeType)
            await mediaService.attachMedia(entry.id, videoPath, 'video', i, m.durationS, m.aspectRatio, thumbPath)
          } else {
            const resizedUri = await mediaService.resizeForUpload(m.uri)
            const path = await mediaService.uploadFile(journal.id, entry.id, resizedUri, m.type, m.mimeType)
            const attached = await mediaService.attachMedia(entry.id, path, m.type, i, undefined, m.aspectRatio)
            if (profile?.photo_analysis_enabled) mediaService.tagPhoto(attached.id).catch(() => { })
          }
        }
        entryId = entry.id
      }
      // Save tags (replace all existing)
      await entriesService.removeTags(entryId)
      if (tags.length > 0) await entriesService.addTags(entryId, tags)
      // Sync shared journal cross-posts
      if (isEditing) {
        // currentSelected is empty if scope changed away from 'family'
        const currentSelected = sharingScope === 'family' ? selectedJournalIds : []
        const added = currentSelected.filter((id) => !originalJournalIds.includes(id))
        const removed = originalJournalIds.filter((id) => !currentSelected.includes(id))
        if (added.length > 0) await entriesService.shareToJournals(entryId, added)
        await Promise.all(removed.map((id) => entriesService.unshareFromJournal(entryId, id)))
      } else if (sharingScope === 'family' && selectedJournalIds.length > 0) {
        await entriesService.shareToJournals(entryId, selectedJournalIds)
      }
      const full = await entriesService.fetchEntry(entryId)
      upsertEntry(full)
      // If entry was written using a custom (Mine) prompt, delete that prompt now
      if (selectedPrompt?.isMine && selectedPrompt.id) {
        promptsService.deleteUserPrompt(selectedPrompt.id).catch(() => { })
      }
      if (sharingScope === 'family') {
        const currentSelected = selectedJournalIds
        const newlySharedIds = isEditing
          ? currentSelected.filter(id => !originalJournalIds.includes(id))
          : currentSelected

        for (const jId of newlySharedIds) {
          entriesService.notifyNewEntry(jId, user.id, title.trim() || null, entryId)
        }
      }
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      // Set feedMode so the feed lands on the right section
      if (sharingScope === 'family') {
        setFeedMode('shared')
        if (selectedJournalIds[0]) setActiveSharedJournalId(selectedJournalIds[0])
      } else if (sharingScope === 'private') {
        setFeedMode('personal')
      }
      const dest = sharingScope === 'extended' ? 'social' : 'feed'
      router.setParams({ entryId: '', returnTo: '', journalId: '' })
      router.navigate(`/(app)/${dest}` as any)
    } catch (err: any) {
      Alert.alert("Couldn't save", err?.message ?? 'Check your connection and try again.')
    } finally {
      clearTimeout(saveTimeout)
      setIsLoading(false)
    }
  }

  function handleScopeChange(scope: 'private' | 'family' | 'extended') {
    setSharingScope(scope)
    if (scope === 'family') {
      // Default-select the active shared journal when first switching to "Ours"
      if (selectedJournalIds.length === 0 && activeSharedJournalId) {
        setSelectedJournalIds([activeSharedJournalId])
      }
    } else {
      // Clear selection when leaving "Ours" so stale IDs don't interfere with save logic
      setSelectedJournalIds([])
    }
  }

  function toggleJournal(id: string) {
    setSelectedJournalIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }

  function commitTag() {
    const t = tagInput.trim().toLowerCase().replace(/[^a-z0-9-]/g, '')
    if (t && !tags.includes(t)) setTags((prev) => [...prev, t])
    setTagInput('')
  }

  function removeTag(t: string) {
    setTags((prev) => prev.filter((x) => x !== t))
  }

  function doDiscard() {
    setIsLoading(false)
    setTitle('')
    setBody('')
    setTags([])
    setTagInput('')
    setSharingScope('private')
    setMedia([])
    setExistingMedia([])
    setRemovedMediaIds([])
    setSelectedPrompt(null)
    setRecordedAt(new Date())
    setShowDatePicker(false)
    setPreviewUri(null)
    goBack()
  }

  function discard() {
    if (!hasContent) { doDiscard(); return }
    Alert.alert(
      'Discard memory?',
      'Your changes will be lost.',
      [
        { text: 'Keep editing', style: 'cancel' },
        { text: 'Discard', style: 'destructive', onPress: doDiscard },
      ]
    )
  }

  function confirmDelete() {
    Alert.alert('Delete memory?', 'We like to double check to be safe.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await entriesService.deleteEntry(params.entryId!)
            removeEntry(params.entryId!)
            goBack()
          } catch (err: any) {
            Alert.alert('Error', err?.message ?? 'Could not delete.')
          }
        },
      },
    ])
  }

  const dateLabel = recordedAt.toLocaleDateString('en-US', {
    month: 'long', day: 'numeric',
  })

  if (entryLimitReached && !params.entryId) {
    return (
      <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
        <View style={styles.navBar}>
          <TouchableOpacity onPress={goBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={22} color={colors.ink} />
          </TouchableOpacity>
          <View />
        </View>
        <View style={styles.limitGate}>
          <Text style={styles.limitGateHeading}>Entry limit reached.</Text>
          <Text style={styles.limitGateBody}>
            Free plan has a monthly limit of 10 entries.{'\n'}Upgrade to add more entries.
          </Text>
          <TouchableOpacity
            style={styles.limitGateBtn}
            onPress={() => router.push('/(app)/profile/settings/subscription' as any)}
            activeOpacity={0.85}
          >
            <Text style={styles.limitGateBtnLabel}>View Plans</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    )
  }

  function handleSave() {
    if (sharingScope === 'extended' && !isEditing) {
      Alert.alert(
        'Publish to Shared Feed?',
        'This entry will be visible to your connections.',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Publish', onPress: save },
        ]
      )
    } else {
      save()
    }
  }

  async function handlePreview() {
    if (!hasContent || !user || !journal) return
    // Prevent published entries from entering the draft path — they use save() instead
    if (isEditing && !isDraftEntry) return
    setIsLoading(true)
    const saveTimeout = setTimeout(() => {
      setIsLoading(false)
      Alert.alert('Save timed out', "Couldn't save draft. Check your connection and try again.")
    }, 30000)
    const savedLocationName = showLocationInput ? (locationInputText.trim() || null) : locationName
    const locationTextChanged = showLocationInput && locationInputText.trim() !== locationName
    const savedLocationLat = locationTextChanged ? null : locationLat
    const savedLocationLng = locationTextChanged ? null : locationLng
    try {
      let entryId: string

      const activeDraftId = params.entryId || currentDraftId
      if (isDraftEntry && activeDraftId) {
        // Update existing draft content
        await entriesService.updateDraft(activeDraftId, {
          title: title.trim() || null,
          body: body.trim() || null,
          recorded_at: recordedAt.toISOString(),
          location_name: savedLocationName,
          location_lat: savedLocationLat,
          location_lng: savedLocationLng,
        })
        // Sync media changes
        for (const id of removedMediaIds) {
          const m = existingMedia.find((e) => e.id === id)
          if (m) await mediaService.deleteMedia(id, m.storagePath, m.thumbnailPath ?? undefined)
        }
        let keepCount = 0
        for (const m of existingMedia) {
          if (!removedMediaIds.includes(m.id)) {
            await mediaService.updateMediaOrder(m.id, keepCount)
            keepCount++
          }
        }
        for (let i = 0; i < media.length; i++) {
          const m = media[i] as any
          if (m._isAudio) {
            const path = await mediaService.uploadFile(journal.id, activeDraftId, m.uri, 'audio', m.mimeType ?? 'audio/m4a')
            const dbPath = (m.trimStartMs !== undefined && m.trimEndMs !== undefined)
              ? `${path}?t=${m.trimStartMs},${m.trimEndMs}`
              : path
            const attached = await mediaService.attachMedia(activeDraftId, dbPath, 'audio', keepCount + i, Math.round(m.durationMs / 1000))
            transcriptionService.transcribeMedia(attached.id).catch(err => console.error('[CreateEntry] transcribeMedia failed:', err))
          } else if (m.type === 'video') {
            const compressed = await mediaService.compressVideo(m.uri)
            const thumbPath = await mediaService.uploadFile(journal.id, activeDraftId, m.thumbnailUri, 'photo', 'image/jpeg')
            const videoPath = await mediaService.uploadFile(journal.id, activeDraftId, compressed, 'video', m.mimeType)
            await mediaService.attachMedia(activeDraftId, videoPath, 'video', keepCount + i, m.durationS, m.aspectRatio, thumbPath)
          } else {
            const resizedUri = await mediaService.resizeForUpload(m.uri)
            const path = await mediaService.uploadFile(journal.id, activeDraftId, resizedUri, m.type, m.mimeType)
            const attached = await mediaService.attachMedia(activeDraftId, path, m.type, keepCount + i, undefined, m.aspectRatio)
            if (m.type === 'photo' && profile?.photo_analysis_enabled) mediaService.tagPhoto(attached.id).catch(() => { })
          }
        }
        entryId = activeDraftId
      } else {
        // Create new draft
        const entry = await entriesService.saveAsDraft({
          journal_id: journal.id,
          author_id: user.id,
          title: title.trim() || null,
          body: body.trim() || null,
          is_shared: false,
          sharing_scope: 'private',
          prompt_id: selectedPrompt?.id?.match(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i)
            ? selectedPrompt.id : null,
          location_name: savedLocationName,
          location_lat: savedLocationLat,
          location_lng: savedLocationLng,
          recorded_at: recordedAt.toISOString(),
        })
        for (let i = 0; i < media.length; i++) {
          const m = media[i] as any
          if (m._isAudio) {
            const path = await mediaService.uploadFile(journal.id, entry.id, m.uri, 'audio', m.mimeType ?? 'audio/m4a')
            const dbPath = (m.trimStartMs !== undefined && m.trimEndMs !== undefined)
              ? `${path}?t=${m.trimStartMs},${m.trimEndMs}`
              : path
            const attached = await mediaService.attachMedia(entry.id, dbPath, 'audio', i, Math.round(m.durationMs / 1000))
            transcriptionService.transcribeMedia(attached.id).catch(err => console.error('[CreateEntry] transcribeMedia failed:', err))
          } else if (m.type === 'video') {
            const compressed = await mediaService.compressVideo(m.uri)
            const thumbPath = await mediaService.uploadFile(journal.id, entry.id, m.thumbnailUri, 'photo', 'image/jpeg')
            const videoPath = await mediaService.uploadFile(journal.id, entry.id, compressed, 'video', m.mimeType)
            await mediaService.attachMedia(entry.id, videoPath, 'video', i, m.durationS, m.aspectRatio, thumbPath)
          } else {
            const resizedUri = await mediaService.resizeForUpload(m.uri)
            const path = await mediaService.uploadFile(journal.id, entry.id, resizedUri, m.type, m.mimeType)
            const attached = await mediaService.attachMedia(entry.id, path, m.type, i, undefined, m.aspectRatio)
            if (m.type === 'photo' && profile?.photo_analysis_enabled) mediaService.tagPhoto(attached.id).catch(() => { })
          }
        }
        entryId = entry.id
        setIsDraftEntry(true)
        setCurrentDraftId(entry.id)
      }

      await entriesService.removeTags(entryId)
      if (tags.length > 0) await entriesService.addTags(entryId, tags)

      const full = await entriesService.fetchEntry(entryId)
      upsertDraft(full)

      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light)
      router.push({ pathname: '/(app)/feed/[id]', params: { id: entryId, isDraft: 'true' } } as any)
    } catch (err: any) {
      Alert.alert("Couldn't save draft", err?.message ?? 'Check your connection and try again.')
    } finally {
      clearTimeout(saveTimeout)
      setIsLoading(false)
    }
  }

  const renderMediaItem = useCallback(({ item, drag, isDragging }: any) => {
    const isActive = isDragging
    if ('kind' in item && item.kind === 'existing') {
      const m = item
      return (
        <View style={{ paddingRight: 10 }}>
          <View style={[styles.thumb, isActive && styles.thumbDragging]}>
            {m.mediaType === 'audio' ? (
              <TouchableOpacity
                style={[styles.thumbImage, styles.audioThumb]}
                onPress={() => setAudioPlayerSource(m)}
                onLongPress={drag}
                delayLongPress={200}
                activeOpacity={0.8}
              >
                <View style={styles.audioThumbWave}>
                  {entryWaveform(m.id).slice(0, 12).map((h, wi) => (
                    <View key={wi} style={[styles.audioThumbBar, { height: Math.max(3, 18 * h) }]} />
                  ))}
                </View>
                {m.durationSeconds ? (
                  <Text style={styles.audioThumbDuration}>
                    {Math.floor(m.durationSeconds / 60)}:{String(Math.floor(m.durationSeconds % 60)).padStart(2, '0')}
                  </Text>
                ) : null}
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                onPress={() => m.signedUri && (m.mediaType === 'video' ? setPreviewVideoUri(m.signedUri) : setPreviewUri(m.signedUri))}
                onLongPress={drag}
                delayLongPress={200}
                style={StyleSheet.absoluteFill}>
                <Image
                  source={m.signedThumbnailUri || m.signedUri || undefined}
                  style={styles.thumbImage}
                  contentFit="cover"
                  recyclingKey={m.signedThumbnailUri || m.signedUri || m.id}
                  transition={0}
                />
                {m.mediaType === 'video' && (
                  <View style={styles.videoPlayOverlay} pointerEvents="none">
                    <Ionicons name="play-circle" size={28} color="rgba(255,255,255,0.85)" />
                  </View>
                )}
              </TouchableOpacity>
            )}
            <TouchableOpacity
              style={styles.thumbRemove}
              onPress={() => setRemovedMediaIds((prev) => [...prev, m.id])}
            >
              <Ionicons name="close-circle" size={20} color="#FFF" />
            </TouchableOpacity>
          </View>
        </View>
      )
    }

    // New (unsaved) media item
    const m = item
    const isAudio = (m as any)._isAudio
    const durationMs = (m as any).durationMs as number | undefined
    const waveform: number[] = (m as any)._waveform ?? [0.4, 0.7, 1.0, 0.6, 0.9, 0.5, 0.8, 0.4, 0.7, 0.5, 0.8, 0.6, 0.9, 0.4, 0.7, 0.5, 0.8, 0.4, 0.9, 0.6, 0.5, 0.7, 0.4, 0.8, 0.6, 0.9, 0.5, 0.7]
    const durationLabel = durationMs
      ? `${Math.floor(durationMs / 60000)}:${String(Math.floor((durationMs % 60000) / 1000)).padStart(2, '0')}`
      : null
    return (
      <View style={{ paddingRight: 10 }}>
        <View style={[styles.thumb, isActive && styles.thumbDragging]}>
          {isAudio ? (
            <TouchableOpacity
              style={[styles.thumbImage, styles.audioThumb]}
              activeOpacity={0.8}
              onLongPress={drag}
              delayLongPress={200}
              onPress={() => {
                const uri = (m as any).uri as string
                const dur = (m as any).durationMs as number ?? 0
                const origDur = (m as any).originalDurationMs as number ?? dur
                const tStart = (m as any).trimStartMs ?? 0
                const tEnd = (m as any).trimEndMs ?? origDur
                setVoicePreload({
                  uri: `${uri}${uri.includes('?') ? '&' : '?'}t=${tStart},${tEnd}`,
                  durationMs: origDur,
                  waveform,
                })
                setTrimModeOnOpen(true)
                setTrimReplacingId(`new-${uri}`)
                setShowVoiceRecorder(true)
              }}
            >
              <View style={styles.audioThumbWave}>
                {waveform.slice(0, 12).map((h, wi) => (
                  <View key={wi} style={[styles.audioThumbBar, { height: Math.max(3, 18 * h) }]} />
                ))}
              </View>
              {durationLabel ? (
                <Text style={styles.audioThumbDuration}>{durationLabel}</Text>
              ) : null}
            </TouchableOpacity>
          ) : m.type === 'video' ? (
            <TouchableOpacity
              onPress={() => setPreviewVideoUri((m as any).uri)}
              onLongPress={drag}
              delayLongPress={200}
              style={StyleSheet.absoluteFill}
              activeOpacity={0.9}>
              <Image
                source={(m as any).thumbnailUri || undefined}
                style={styles.thumbImage}
                contentFit="cover"
                recyclingKey={(m as any).thumbnailUri || (m as any).uri}
                transition={0}
              />
              <View style={styles.videoPlayOverlay} pointerEvents="none">
                <Ionicons name="play-circle" size={28} color="rgba(255,255,255,0.85)" />
              </View>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              onPress={() => setPreviewUri(m.uri)}
              onLongPress={drag}
              delayLongPress={200}
              style={StyleSheet.absoluteFill}>
              <Image
                source={m.uri || undefined}
                style={styles.thumbImage}
                contentFit="cover"
                recyclingKey={m.uri}
                transition={0}
              />
            </TouchableOpacity>
          )}
          <TouchableOpacity style={styles.thumbRemove} onPress={() => removeMediaByUri(m.uri)}>
            <Ionicons name="close-circle" size={20} color="#FFF" />
          </TouchableOpacity>
        </View>
      </View>
    )
  }, [removeMediaByUri])

  const mediaData = useMemo(() => [
    ...existingMedia.filter((m) => !removedMediaIds.includes(m.id)),
    ...media,
  ], [existingMedia, media, removedMediaIds])

  const keyExtractor = useCallback((item: any) => {
    if ('kind' in item && item.kind === 'existing') return item.id
    return `new-${item.uri}`
  }, [])

  const handleDragEnd = useCallback((newData: any[]) => {
    const newExisting: ExistingMedia[] = []
    const newMedia: PickedMedia[] = []
    newData.forEach((item: any) => {
      if ('kind' in item && item.kind === 'existing') newExisting.push(item)
      else newMedia.push(item)
    })

    setExistingMedia((prev) => {
      const removedItems = prev.filter(p => !newExisting.find(n => n.id === p.id))
      return [...newExisting, ...removedItems]
    })
    setMedia(newMedia)
  }, [])

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      {/* Nav bar */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={(isEditing && !isDraftEntry) ? goBack : isDraftEntry ? goBack : discard} hitSlop={12}>
          <Text style={styles.discard}>{(isEditing || isDraftEntry) ? 'Cancel.' : 'Discard.'}</Text>
        </TouchableOpacity>
        {isEditing && !isDraftEntry ? (
          <TouchableOpacity onPress={handleSave} disabled={!hasContent || isLoading} hitSlop={12}>
            <Text style={[styles.save, (!hasContent || isLoading) && styles.saveDim]}>{isLoading ? 'Saving.' : 'Save.'}</Text>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity onPress={handlePreview} disabled={!hasContent || isLoading} hitSlop={12}>
            <Text style={[styles.save, (!hasContent || isLoading) && styles.saveDim]}>{isLoading ? 'Saving…' : 'Save & Preview.'}</Text>
          </TouchableOpacity>
        )}
      </View>

      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {/* Compose area */}
        <ScrollView
          style={styles.flex}
          contentContainerStyle={styles.compose}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
        >
          {/* Entry header — date + meta row */}
          <View style={styles.entryHeader}>
            <TouchableOpacity onPress={() => setShowDatePicker(true)} hitSlop={4}>
              <Text style={styles.dateLabelCentered}>{dateLabel}</Text>
            </TouchableOpacity>

            {/* Location row */}
            {showLocationInput ? (
              <View style={styles.locationInputRow}>
                <TouchableOpacity onPress={fetchCurrentLocation} hitSlop={8} disabled={isFetchingLocation}>
                  <Ionicons name="navigate-outline" size={14} color={isFetchingLocation ? colors.border : colors.inkTertiary} />
                </TouchableOpacity>
                <TextInput
                  style={styles.locationTextInput}
                  value={locationInputText}
                  onChangeText={(text) => {
                    setLocationInputText(text)
                    setLocationLat(null)
                    setLocationLng(null)
                  }}
                  onBlur={() => {
                    setLocationName(locationInputText.trim() || null)
                    setShowLocationInput(false)
                  }}
                  onSubmitEditing={() => {
                    setLocationName(locationInputText.trim() || null)
                    setShowLocationInput(false)
                  }}
                  placeholder="Type a location…"
                  placeholderTextColor={colors.inkTertiary}
                  autoFocus
                  returnKeyType="done"
                />
                <TouchableOpacity onPress={clearLocation} hitSlop={8}>
                  <Ionicons name="close-circle" size={14} color={colors.inkTertiary} />
                </TouchableOpacity>
              </View>
            ) : locationName ? (
              <TouchableOpacity style={[styles.metaItem, { alignSelf: 'center', maxWidth: '70%' }]} onPress={() => setShowLocationInput(true)} hitSlop={8}>
                <Ionicons name="location-outline" size={11} color={colors.inkTertiary} />
                <Text style={styles.metaItemText} numberOfLines={1}>{locationName}</Text>
                <TouchableOpacity onPress={clearLocation} hitSlop={8}>
                  <Ionicons name="close-circle" size={12} color={colors.inkTertiary} />
                </TouchableOpacity>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.metaItem}
                onPress={() => {
                  setLocationInputText('')
                  setShowLocationInput(true)
                }}
                hitSlop={8}
              >
                <Ionicons name="location-outline" size={11} color={colors.inkTertiary} />
                <Text style={styles.metaItemText}>Add location</Text>
              </TouchableOpacity>
            )}

            <View style={styles.metaRow}>
              <TouchableOpacity style={styles.metaItem} onPress={() => setShowPromptPicker(true)} hitSlop={8}>
                <Ionicons name="sparkles-outline" size={11} color={colors.inkTertiary} />
                <Text style={styles.metaItemText}>Prompts</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.metaItem}
                onPress={canUseTags
                  ? () => setShowTagArea(true)
                  : () => Alert.alert(
                    'Plus Feature',
                    'Organize entries with custom tags on Echois Plus.',
                    [
                      { text: 'Not now', style: 'cancel' },
                      { text: 'Upgrade', onPress: () => router.push('/(app)/profile/settings/subscription' as any) },
                    ]
                  )
                }
                hitSlop={8}
              >
                <Ionicons name="pricetag-outline" size={11} color={showTagArea || tags.length > 0 ? colors.ink : colors.inkTertiary} />
                <Text style={[styles.metaItemText, (showTagArea || tags.length > 0) && { color: colors.ink }]}>Tags</Text>
              </TouchableOpacity>
            </View>
          </View>

          <TextInput
            style={styles.titleInput}
            placeholder="Give this moment a title."
            placeholderTextColor={colors.inkTertiary}
            value={title}
            onChangeText={(text) => setTitle(text.slice(0, 100))}
            maxLength={100}
            returnKeyType="next"
            onSubmitEditing={() => bodyRef.current?.focus()}
            blurOnSubmit={false}
          />


          {/* Prompt card — only when a prompt is selected, sits above body as writing reference */}
          {selectedPrompt && (
            <View style={styles.promptCard}>
              <Text style={styles.promptBody}>"{selectedPrompt.body}"</Text>
              <View style={styles.promptActions}>
                <TouchableOpacity onPress={() => setShowPromptPicker(true)} hitSlop={8} style={styles.promptAction}>
                  <Ionicons name="shuffle-outline" size={16} color={colors.inkTertiary} />
                  <Text style={styles.promptActionLabel}>Change prompt</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setSelectedPrompt(null)} hitSlop={8}>
                  <Ionicons name="close-outline" size={18} color={colors.inkTertiary} />
                </TouchableOpacity>
              </View>
            </View>
          )}

          <TextInput
            ref={bodyRef}
            style={styles.bodyInput}
            placeholder="Write what happened. Even a sentence is enough."
            placeholderTextColor={colors.inkTertiary}
            value={body}
            onChangeText={setBody}
            onFocus={() => setShowTagArea(false)}
            multiline
            scrollEnabled={false}
            textAlignVertical="top"
          />

          {/* Media thumbnails — draggable to reorder */}
          {mediaData.length > 0 && (
            <View style={styles.mediaRowWrapper}>
              <SortableRow<MediaItem>
                data={mediaData}
                keyExtractor={keyExtractor}
                onDragBegin={() => {
                  if (dragHintTimer.current) clearTimeout(dragHintTimer.current)
                  setShowDragHint(false)
                }}
                onReorder={handleDragEnd}
                contentContainerStyle={styles.mediaRow}
                renderItem={renderMediaItem}
              />
            </View>
          )}

          {/* Drag-to-reorder hint — shown when 2+ media items present */}
          {(existingMedia.filter(m => !removedMediaIds.includes(m.id)).length + media.length >= 2) && (
            <Text style={[styles.dragHint, { opacity: showDragHint ? 1 : 0 }]}>Hold to reorder</Text>
          )}

        </ScrollView>

        {/* Tag zone — pinned above toolbar */}
        {canUseTags && (showTagArea || tags.length > 0) && (
          <View style={styles.tagZone}>
            {tags.length > 0 && (
              <View style={styles.tagChips}>
                {tags.map((t) => (
                  <TouchableOpacity key={t} style={styles.tagChip} onPress={() => removeTag(t)} activeOpacity={0.7}>
                    <Text style={styles.tagChipLabel}>{t}</Text>
                    <Ionicons name="close" size={10} color={colors.inkTertiary} />
                  </TouchableOpacity>
                ))}
              </View>
            )}
            {showTagArea && tagSuggestions.length > 0 && (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={styles.tagSuggestRow}
                keyboardShouldPersistTaps="handled"
              >
                {tagSuggestions.map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={styles.tagSuggestion}
                    onPress={() => { setTags((prev) => [...prev, t]); setTagInput('') }}
                  >
                    <Text style={styles.tagSuggestionText}>{t}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>
            )}
            {showTagArea && (
              <View style={styles.tagInputRow}>
                <Ionicons name="pricetag-outline" size={14} color={colors.inkTertiary} />
                <TextInput
                  ref={tagInputRef}
                  style={styles.tagTextInput}
                  value={tagInput}
                  onChangeText={setTagInput}
                  onSubmitEditing={commitTag}
                  placeholder={tags.length === 0 ? 'Add tags…' : 'Add another…'}
                  placeholderTextColor={colors.inkTertiary}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  blurOnSubmit={false}
                />
              </View>
            )}
          </View>
        )}

        {/* Scope + journal picker — shown when editing a published entry */}
        {isEditing && !isDraftEntry && (
          <View style={styles.scopePicker}>
            <View style={styles.scopeSegControl}>
              {([
                { scope: 'private' as const, label: 'My Journal' },
                ...(memberJournals.length > 0 ? [{ scope: 'family' as const, label: 'Ours' }] : []),
                { scope: 'extended' as const, label: 'Feed' },
              ]).map(({ scope, label }) => {
                const active = sharingScope === scope
                return (
                  <TouchableOpacity
                    key={scope}
                    style={[styles.scopeSegBtn, active && styles.scopeSegBtnActive]}
                    onPress={() => {
                      handleScopeChange(scope)
                      setScopeDropdownOpen(scope === 'family')
                    }}
                    activeOpacity={0.7}
                  >
                    <Text style={[styles.scopeSegBtnLabel, active && styles.scopeSegBtnLabelActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                )
              })}
            </View>

            {sharingScope === 'family' && memberJournals.length > 0 && (() => {
              const selectedJournal = memberJournals.find(j => selectedJournalIds.includes(j.id))
              return (
                <View style={styles.scopeDropdownWrap}>
                  <TouchableOpacity
                    style={styles.scopeDropdownTrigger}
                    onPress={() => setScopeDropdownOpen(v => !v)}
                    activeOpacity={0.8}
                  >
                    <Text style={[styles.scopeDropdownTriggerText, !selectedJournal && { color: colors.inkTertiary }]}>
                      {selectedJournal ? selectedJournal.name : 'Select a journal…'}
                    </Text>
                    <Ionicons name={scopeDropdownOpen ? 'chevron-up' : 'chevron-down'} size={14} color={colors.inkTertiary} />
                  </TouchableOpacity>
                  {scopeDropdownOpen && memberJournals.map((j) => (
                    <TouchableOpacity
                      key={j.id}
                      style={[styles.scopeDropdownOption, selectedJournalIds.includes(j.id) && styles.scopeDropdownOptionSelected]}
                      onPress={() => { setSelectedJournalIds([j.id]); setScopeDropdownOpen(false) }}
                      activeOpacity={0.7}
                    >
                      <Text style={[styles.scopeDropdownOptionText, selectedJournalIds.includes(j.id) && styles.scopeDropdownOptionTextSelected]}>
                        {j.name}
                      </Text>
                      {selectedJournalIds.includes(j.id) && <Ionicons name="checkmark" size={16} color={colors.ink} />}
                    </TouchableOpacity>
                  ))}
                </View>
              )
            })()}
          </View>
        )}

        {/* Sticky delete button — shown when editing any entry */}
        {isEditing && (
          <TouchableOpacity onPress={confirmDelete} style={styles.stickyDelete} activeOpacity={0.7}>
            <Text style={styles.stickyDeleteText}>Delete memory.</Text>
          </TouchableOpacity>
        )}

        {/* Toolbar */}
        <View style={styles.toolbar}>
          <View style={styles.toolbarLeft}>
            <TouchableOpacity
              onPress={openCamera}
              hitSlop={8}
              disabled={isMediaLimitReached}
              accessibilityRole="button"
              accessibilityLabel="Camera"
            >
              <Ionicons name="camera-outline" size={24} color={isMediaLimitReached ? colors.inkTertiary : colors.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={pickFromGallery}
              hitSlop={8}
              disabled={isMediaLimitReached}
              accessibilityRole="button"
              accessibilityLabel="Photo or video library"
            >
              <Ionicons name="images-outline" size={24} color={isMediaLimitReached ? colors.inkTertiary : colors.ink} />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleMicPress}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={canUseVoice ? 'Record voice memo' : 'Voice memo, Plus feature'}
            >
              <Ionicons
                name="mic-outline"
                size={24}
                color={canUseVoice ? colors.ink : colors.inkTertiary}
              />
            </TouchableOpacity>
          </View>
          {(!isEditing || isDraftEntry) && (
            <TouchableOpacity onPress={() => setShowDraftPicker(true)} hitSlop={8}>
              <Text style={styles.draftsBtn}>
                {drafts.length > 0 ? `Drafts (${drafts.length})` : 'Drafts'}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </KeyboardAvoidingView>

      <DraftPickerSheet
        visible={showDraftPicker}
        onClose={() => setShowDraftPicker(false)}
        onSelect={(draftId) => {
          setShowDraftPicker(false)
          router.push({ pathname: '/(app)/create', params: { entryId: draftId } } as any)
        }}
      />

      {/* Fullscreen photo preview */}
      <Modal visible={!!previewUri} transparent animationType="fade">
        <View style={styles.previewOverlay}>
          <TouchableOpacity style={styles.previewClose} onPress={() => setPreviewUri(null)}>
            <Ionicons name="close" size={28} color="#FFF" />
          </TouchableOpacity>
          <Image
            source={previewUri ? { uri: previewUri } : undefined}
            style={styles.previewImage}
            contentFit="contain"
          />
        </View>
      </Modal>

      {/* Fullscreen video preview */}
      <Modal
        visible={!!previewVideoUri}
        transparent
        animationType="fade"
        onRequestClose={() => {
          previewVideoRef.current?.unloadAsync().catch(() => { })
          setPreviewVideoUri(null)
          setIsPreviewVideoFinished(false)
        }}
      >
        <View style={styles.previewOverlay}>
          <TouchableOpacity
            style={styles.previewClose}
            onPress={() => {
              previewVideoRef.current?.unloadAsync().catch(() => { })
              setPreviewVideoUri(null)
              setIsPreviewVideoFinished(false)
            }}
          >
            <Ionicons name="close" size={28} color="#FFF" />
          </TouchableOpacity>
          {previewVideoUri && (
            <Video
              ref={previewVideoRef}
              source={{ uri: previewVideoUri }}
              style={styles.previewImage}
              resizeMode={ResizeMode.CONTAIN}
              shouldPlay
              useNativeControls
              onPlaybackStatusUpdate={(status) => {
                if ('didJustFinish' in status && status.didJustFinish) {
                  setIsPreviewVideoFinished(true);
                }
              }}
            />
          )}
          {isPreviewVideoFinished && (
            <View style={styles.replayOverlay}>
              <TouchableOpacity
                onPress={() => {
                  setIsPreviewVideoFinished(false);
                  previewVideoRef.current?.playFromPositionAsync(0);
                }}
              >
                <Ionicons name="refresh-circle" size={80} color="rgba(255,255,255,0.9)" />
              </TouchableOpacity>
            </View>
          )}
        </View>
      </Modal>

      <VoiceRecorder
        visible={showVoiceRecorder}
        onClose={() => { setShowVoiceRecorder(false); setVoicePreload(null); setTrimReplacingId(null); setTrimModeOnOpen(false) }}
        onSave={handleVoiceSave}
        preloadUri={voicePreload?.uri}
        preloadDurationMs={voicePreload?.durationMs}
        preloadWaveform={voicePreload?.waveform}
        startInTrim={trimModeOnOpen}
      />

      {/* Audio playback modal for existing saved voice memos */}
      <Modal visible={!!audioPlayerSource} transparent animationType="slide" onRequestClose={() => setAudioPlayerSource(null)}>
        <View style={styles.audioPlayerOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setAudioPlayerSource(null)} />
          <View style={styles.audioPlayerSheet}>
            <View style={styles.audioPlayerHandle} />
            {audioPlayerSource && (
              <VoiceMemoPlayer media={{
                id: audioPlayerSource.id, entry_id: '', storage_path: audioPlayerSource.storagePath,
                duration_s: audioPlayerSource.durationSeconds, transcript: null,
                type: 'audio', sort_order: null, aspect_ratio: null, created_at: null,
              } as EntryMedia} />
            )}
            <View style={styles.audioPlayerActions}>
              <TouchableOpacity
                style={styles.audioPlayerActionBtn}
                onPress={() => {
                  if (!audioPlayerSource) return
                  Alert.alert('Delete voice memo?', 'This will remove the recording from this memory.', [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete', style: 'destructive',
                      onPress: () => {
                        setRemovedMediaIds((prev) => [...prev, audioPlayerSource.id])
                        setAudioPlayerSource(null)
                      },
                    },
                  ])
                }}
              >
                <Ionicons name="trash-outline" size={18} color={colors.inkTertiary} />
                <Text style={styles.audioPlayerActionLabel}>Delete</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.audioPlayerActionBtn}
                onPress={() => {
                  if (!audioPlayerSource?.signedUri) return
                  setTrimReplacingId(audioPlayerSource.id)
                  setVoicePreload({
                    uri: audioPlayerSource.signedUri,
                    durationMs: (audioPlayerSource.durationSeconds ?? 0) * 1000,
                    waveform: entryWaveform(audioPlayerSource.id),
                  })
                  setAudioPlayerSource(null)
                  setTrimModeOnOpen(true)
                  setShowVoiceRecorder(true)
                }}
              >
                <Ionicons name="cut-outline" size={18} color={colors.terracotta} />
                <Text style={[styles.audioPlayerActionLabel, { color: 'rgba(255,255,255,0.8)' }]}>Trim</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      <PromptPicker
        visible={showPromptPicker}
        onSelect={(p) => { setSelectedPrompt(p); setShowPromptPicker(false) }}
        onClose={() => setShowPromptPicker(false)}
      />

      {/* Date picker — fullscreen modal so toolbar doesn't obscure the calendar */}
      <Modal visible={showDatePicker} transparent animationType="slide" onRequestClose={() => setShowDatePicker(false)}>
        <View style={styles.datePickerOverlay}>
          <TouchableOpacity style={StyleSheet.absoluteFill} onPress={() => setShowDatePicker(false)} />
          <View style={styles.datePickerSheet}>
            <View style={styles.datePickerHeader}>
              <Text style={styles.datePickerTitle}>Select date</Text>
              <TouchableOpacity onPress={() => setShowDatePicker(false)} hitSlop={12}>
                <Text style={styles.datePickerDone}>Done</Text>
              </TouchableOpacity>
            </View>
            <DateTimePicker
              value={recordedAt}
              mode="date"
              display={Platform.OS === 'ios' ? 'inline' : 'default'}
              maximumDate={new Date()}
              onChange={(_, date) => {
                if (Platform.OS === 'android') setShowDatePicker(false)
                if (date) setRecordedAt(date)
              }}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  container: { flex: 1, backgroundColor: colors.bg },

  // Entry limit gate
  limitGate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 16,
    paddingBottom: 48,
  },
  limitGateHeading: {
    fontFamily: fonts.display,
    fontSize: 22,
    color: colors.ink,
    letterSpacing: -0.3,
    textAlign: 'center',
  },
  limitGateBody: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  limitGateBtn: {
    marginTop: 8,
    backgroundColor: colors.ink,
    paddingHorizontal: 28,
    paddingVertical: 12,
  },
  limitGateBtnLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 13,
    color: colors.bg,
    letterSpacing: 0.5,
  },

  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  discard: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkTertiary,
  },
  dragHint: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 1,
    textTransform: 'uppercase',
    textAlign: 'center',
    paddingBottom: 6,
  },

  stickyDelete: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.bg,
  },
  stickyDeleteText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.inkTertiary,
    textDecorationLine: 'underline',
  },
  save: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.terracotta,
  },
  saveDim: { opacity: 0.3 },

  compose: {
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 12,
    gap: 10,
  },
  titleInput: {
    fontFamily: fonts.display,
    fontSize: 26,
    color: colors.ink,
    lineHeight: 34,
    padding: 0,
    paddingBottom: 14,
    marginBottom: 10,
  },
  datePickerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  datePickerSheet: {
    backgroundColor: colors.bg,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingBottom: 40,
  },
  datePickerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 8,
  },
  datePickerTitle: {
    fontFamily: fonts.uiBold,
    fontSize: 16,
    color: colors.ink,
  },
  datePickerDone: {
    fontFamily: fonts.uiBold,
    fontSize: 15,
    color: colors.terracotta,
  },
  bodyInput: {
    fontFamily: fonts.body,
    fontSize: 19,
    color: colors.ink,
    lineHeight: 29,
    minHeight: 200,
    padding: 0,
  },

  mediaRowWrapper: {
    height: 144,
  },
  mediaRow: {
    paddingVertical: 12,
  },
  thumbDragging: {
    opacity: 0.85,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 8,
  },
  thumb: {
    width: 120,
    height: 120,
    borderRadius: 8,
    overflow: 'hidden',
  },
  thumbImage: { width: 120, height: 120 },
  videoPlayOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.2)',
  },
  audioThumb: {
    backgroundColor: '#1A1A1A',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  audioThumbWave: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  audioThumbBar: {
    width: 3,
    borderRadius: 2,
    backgroundColor: colors.terracotta,
  },
  audioThumbDuration: {
    fontFamily: fonts.body,
    fontSize: 10,
    color: 'rgba(255,255,255,0.55)',
  },
  thumbRemove: {
    position: 'absolute',
    top: 3,
    right: 3,
  },

  scopePicker: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 10,
    backgroundColor: colors.bg,
    gap: 8,
    zIndex: 10,
  },
  scopeSegControl: {
    flexDirection: 'row',
    backgroundColor: 'rgba(180,170,160,0.2)',
    borderRadius: 8,
    padding: 3,
    gap: 2,
  },
  scopeSegBtn: {
    flex: 1,
    paddingVertical: 7,
    borderRadius: 6,
    alignItems: 'center',
  },
  scopeSegBtnActive: {
    backgroundColor: colors.bg,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.12,
    shadowRadius: 2,
    elevation: 1,
  },
  scopeSegBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 13,
    color: colors.inkSecondary,
  },
  scopeSegBtnLabelActive: {
    fontFamily: fonts.uiBold,
    color: colors.ink,
  },
  scopeDropdownWrap: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 6,
    backgroundColor: colors.surface,
    overflow: 'hidden',
  },
  scopeDropdownTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  scopeDropdownTriggerText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  scopeDropdownOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  scopeDropdownOptionSelected: {
    backgroundColor: 'rgba(180,170,160,0.12)',
  },
  scopeDropdownOptionText: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.ink,
  },
  scopeDropdownOptionTextSelected: {
    fontFamily: fonts.uiBold,
  },

  toolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingVertical: 8,
    backgroundColor: colors.bg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  toolbarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
  },
  segControl: {
    flexDirection: 'row',
    borderWidth: 1,
    borderColor: 'rgba(26,26,22,0.18)',
  },
  segBtn: {
    paddingHorizontal: 9,
    paddingVertical: 5,
  },
  segBtnDivider: {
    borderRightWidth: 1,
    borderRightColor: 'rgba(26,26,22,0.18)',
  },
  segBtnActive: {
    backgroundColor: colors.ink,
  },
  segBtnLabel: {
    fontFamily: fonts.ui,
    fontSize: 9,
    color: colors.inkTertiary,
  },
  segBtnLabelActive: {
    color: colors.bg,
  },

  draftsBtn: {
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.inkSecondary,
    borderBottomWidth: 1,
    borderBottomColor: colors.inkTertiary,
    paddingBottom: 1,
  },

  entryHeader: {
    alignItems: 'center',
    gap: 10,
    paddingBottom: 4,
  },
  dateLabelCentered: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 2,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    width: '100%',
  },
  metaItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaItemText: {
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.inkTertiary,
  },
  locationInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
  },
  locationTextInput: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 11,
    color: colors.ink,
    padding: 0,
    textAlign: 'left',
  },

  promptCard: {
    borderLeftWidth: 2,
    borderLeftColor: colors.border,
    paddingLeft: 14,
    gap: 10,
  },
  promptBody: {
    fontFamily: fonts.serif,
    fontSize: 15,
    fontStyle: 'italic',
    color: colors.inkSecondary,
    lineHeight: 22,
  },
  promptActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  promptAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  promptActionLabel: {
    fontFamily: fonts.ui,
    fontSize: 12,
    color: colors.inkTertiary,
  },

  previewOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
  },
  previewClose: {
    position: 'absolute',
    top: 56,
    right: 20,
    zIndex: 10,
    padding: 8,
  },
  previewImage: {
    width: '100%',
    height: '80%',
  },
  replayOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' },

  tagZone: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 8,
    gap: 8,
    backgroundColor: colors.bg,
  },
  tagChips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  tagChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderWidth: 0.5,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  tagChipLabel: {
    fontFamily: fonts.meta,
    fontSize: 10,
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: colors.inkSecondary,
  },
  tagInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  tagTextInput: {
    flex: 1,
    fontFamily: fonts.ui,
    fontSize: 14,
    color: colors.ink,
    paddingVertical: 4,
  },

  audioPlayerOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  audioPlayerSheet: {
    backgroundColor: '#1A1A1A',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingTop: 12,
    paddingBottom: 32,
  },
  audioPlayerHandle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginBottom: 16,
  },
  audioPlayerActions: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 32,
    paddingTop: 8,
    paddingBottom: 8,
  },
  audioPlayerActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  audioPlayerActionLabel: {
    fontFamily: fonts.uiBold,
    fontSize: 14,
    color: colors.inkTertiary,
  },
  tagSuggestRow: {
    flexGrow: 0,
    marginBottom: 6,
  },
  tagSuggestion: {
    borderWidth: 0.5,
    borderColor: colors.terracotta,
    paddingHorizontal: 10,
    paddingVertical: 4,
    marginRight: 6,
    borderRadius: 2,
  },
  tagSuggestionText: {
    fontFamily: fonts.meta,
    fontSize: 11,
    color: colors.terracotta,
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
})
