import { useState, useEffect, useRef, useCallback } from 'react'
import { View, StyleSheet, Modal, TouchableOpacity, useWindowDimensions, Text, ScrollView, Platform, StatusBar } from 'react-native'
import { Gesture, GestureDetector, ScrollView as GestureScrollView, TouchableOpacity as GestureTouchable } from 'react-native-gesture-handler'
import Animated, { useSharedValue, useAnimatedStyle, withSpring, withTiming, clamp, runOnJS } from 'react-native-reanimated'
import { Image } from 'expo-image'
import { Video, ResizeMode } from 'expo-av'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { EntryMedia } from '@/types/database'
import { mediaService } from '@/services/media.service'
import { VoiceMemoPlayer } from './VoiceMemoPlayer'
import { colors, fonts } from '@/lib/theme'


interface MediaViewerProps {
  media: EntryMedia[]
  canEdit?: boolean
}

// ─── Zoomable image ────────────────────────────────────────────────────────────
// Pinch to zoom + pan when zoomed. Double-tap resets. Lives inside the lightbox.

function ZoomableImage({ url, width, height, onZoomed }: { url: string; width: number; height: number; onZoomed: (zoomed: boolean) => void }) {
  const [panEnabled, setPanEnabled] = useState(false)
  const scale = useSharedValue(1)
  const savedScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const savedX = useSharedValue(0)
  const savedY = useSharedValue(0)

  function setZoomed(zoomed: boolean) {
    setPanEnabled(zoomed)
    onZoomed(zoomed)
  }

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      const newScale = clamp(savedScale.value * e.scale, 1, 5)
      scale.value = newScale
      if (newScale > 1.05) runOnJS(setZoomed)(true)
    })
    .onEnd(() => {
      savedScale.value = scale.value
      if (scale.value < 1.05) {
        scale.value = withSpring(1)
        savedScale.value = 1
        translateX.value = withSpring(0)
        translateY.value = withSpring(0)
        savedX.value = 0
        savedY.value = 0
        runOnJS(setZoomed)(false)
      }
    })

  const pan = Gesture.Pan()
    .enabled(panEnabled)
    .averageTouches(true)
    .onUpdate((e) => {
      if (scale.value <= 1) return
      const maxX = (width * (scale.value - 1)) / 2
      const maxY = (height * (scale.value - 1)) / 2
      translateX.value = clamp(savedX.value + e.translationX, -maxX, maxX)
      translateY.value = clamp(savedY.value + e.translationY, -maxY, maxY)
    })
    .onEnd(() => {
      savedX.value = translateX.value
      savedY.value = translateY.value
    })

  const doubleTap = Gesture.Tap()
    .numberOfTaps(2)
    .onEnd(() => {
      scale.value = withTiming(1, { duration: 200 })
      savedScale.value = 1
      translateX.value = withTiming(0, { duration: 200 })
      translateY.value = withTiming(0, { duration: 200 })
      savedX.value = 0
      savedY.value = 0
      runOnJS(setZoomed)(false)
    })

  const composed = Gesture.Simultaneous(pinch, pan, doubleTap)

  const animStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: scale.value },
      { translateX: translateX.value },
      { translateY: translateY.value },
    ],
  }))

  return (
    <GestureDetector gesture={composed}>
      <Animated.View style={[{ width, height: height || undefined, flex: height ? undefined : 1 }, animStyle]}>
        <Image source={{ uri: url }} style={{ width, height: height || undefined, flex: height ? undefined : 1 }} contentFit="contain" />
      </Animated.View>
    </GestureDetector>
  )
}

// ─── Lightbox ─────────────────────────────────────────────────────────────────
// Horizontal paging between images; each page has pinch/pan/double-tap zoom.

function Lightbox({ urls, initialIndex, onClose }: { urls: string[]; initialIndex: number; onClose: () => void }) {
  const { width: screenWidth } = useWindowDimensions()
  const { top: topInset, bottom: bottomInset } = useSafeAreaInsets()
  const [currentIndex, setCurrentIndex] = useState(initialIndex)
  const [scrollEnabled, setScrollEnabled] = useState(true)
  const scrollRef = useRef<GestureScrollView>(null)
  const handleZoomed = useCallback((zoomed: boolean) => setScrollEnabled(!zoomed), [])

  useEffect(() => {
    if (initialIndex > 0) {
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ x: initialIndex * screenWidth, animated: false })
      })
    }
  }, [])

  return (
    <Modal visible animationType="fade" onRequestClose={onClose}>
      {/* Hide status bar for a true fullscreen media experience */}
      <StatusBar hidden />
      <View style={[styles.lightboxBg, { paddingBottom: bottomInset }]}>
        <GestureScrollView
          ref={scrollRef}
          horizontal
          pagingEnabled
          scrollEnabled={scrollEnabled}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          style={{ flex: 1 }}
          onMomentumScrollEnd={(e) =>
            setCurrentIndex(Math.round(e.nativeEvent.contentOffset.x / screenWidth))
          }
        >
          {urls.map((url, i) => (
            <View key={i} style={{ width: screenWidth, flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <ZoomableImage
                url={url}
                width={screenWidth}
                height={0}
                onZoomed={handleZoomed}
              />
            </View>
          ))}
        </GestureScrollView>

        <TouchableOpacity
          style={[styles.closeBtn, { top: Math.max(topInset, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 44) + 24 }]}
          onPress={onClose}
          hitSlop={16}
        >
          <Ionicons name="close" size={28} color="#fff" />
        </TouchableOpacity>

        {urls.length > 1 && (
          <View style={[styles.lightboxDots, { bottom: bottomInset + 24 }]} pointerEvents="none">
            {urls.map((_, i) => (
              <View key={i} style={[styles.dot, i === currentIndex && styles.dotActive]} />
            ))}
          </View>
        )}
      </View>
    </Modal>
  )
}

// ─── VideoPlayer ──────────────────────────────────────────────────────────────
// Inset-aware video player modal content.

function VideoPlayer({ url, screenWidth, screenHeight, onClose, videoRef }: {
  url: string
  screenWidth: number
  screenHeight: number
  onClose: () => void
  videoRef: React.RefObject<Video>
}) {
  const { top: topInset, bottom: bottomInset } = useSafeAreaInsets()
  const [isFinished, setIsFinished] = useState(false)

  return (
    <View style={[styles.videoBg, { paddingBottom: bottomInset }]}>
      <StatusBar hidden />
      <Video
        ref={videoRef}
        source={{ uri: url }}
        style={{ flex: 1, width: screenWidth }}
        resizeMode={ResizeMode.CONTAIN}
        shouldPlay
        useNativeControls
        onPlaybackStatusUpdate={(status) => {
          if ('didJustFinish' in status && status.didJustFinish) {
            setIsFinished(true);
          }
        }}
      />
      {isFinished && (
        <View style={styles.replayOverlay}>
          <TouchableOpacity
            onPress={() => {
              setIsFinished(false);
              videoRef.current?.playFromPositionAsync(0);
            }}
          >
            <Ionicons name="refresh-circle" size={80} color="rgba(255,255,255,0.9)" />
          </TouchableOpacity>
        </View>
      )}
      <TouchableOpacity
        style={[styles.closeBtn, { top: Math.max(topInset, Platform.OS === 'android' ? (StatusBar.currentHeight ?? 24) : 44) + 60 }]}
        onPress={onClose}
        hitSlop={16}
      >
        <Ionicons name="close" size={28} color="#fff" />
      </TouchableOpacity>
    </View>
  )
}

// ─── MediaViewer ──────────────────────────────────────────────────────────────
// Uses RNGH ScrollView — cooperates with the parent RNGH vertical scroll in the detail sheet.

export function MediaViewer({ media, canEdit = false }: MediaViewerProps) {
  const { width: screenWidth, height: screenHeight } = useWindowDimensions()
  const [photoIndex, setPhotoIndex] = useState(0)
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({})
  const [thumbnailUrls, setThumbnailUrls] = useState<Record<string, string>>({})
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null)
  const [playingVideoUrl, setPlayingVideoUrl] = useState<string | null>(null)
  const videoRef = useRef<Video>(null)

  const sorted = [...media].sort((a, b) => (a.sort_order ?? 0) - (b.sort_order ?? 0))
  const photos = sorted.filter((m) => m.type === 'photo' || m.type === 'video')
  const audioMedia = sorted.find((m) => m.type === 'audio') ?? null

  // Stable key derived from content — avoids re-fetching on parent re-renders
  const mediaKey = photos.map((m) => `${m.id}:${m.storage_path}:${m.thumbnail_path ?? ''}`).join(',')

  useEffect(() => {
    photos.forEach((m) => {
      mediaService.getSignedUrl(m.storage_path)
        .then((url) => setSignedUrls((prev) => ({ ...prev, [m.storage_path]: url })))
        .catch(() => { })
      if (m.type === 'video' && m.thumbnail_path) {
        mediaService.getSignedUrl(m.thumbnail_path)
          .then((url) => setThumbnailUrls((prev) => ({ ...prev, [m.thumbnail_path!]: url })))
          .catch(() => { })
      }
    })
  }, [mediaKey])

  if (!photos.length && !audioMedia) return null

  const aspectRatio = photos[0]?.aspect_ratio ?? (4 / 3)
  const viewerHeight = photos.length > 0
    ? Math.min(screenWidth / aspectRatio, screenWidth * 1.4)
    : 0

  // Only photos go into the lightbox — videos open the player modal instead
  const photoItems = photos.filter((m) => m.type === 'photo')
  const lightboxUrls = photoItems
    .map((m) => signedUrls[m.storage_path])
    .filter(Boolean) as string[]

  const currentPhoto = photos[photoIndex]
  const aiDescription = currentPhoto?.ai_description

  async function closeVideo() {
    await videoRef.current?.unloadAsync().catch(() => { })
    setPlayingVideoUrl(null)
  }

  return (
    <View>
      {photos.length > 0 && (
        <View style={[styles.container, { height: viewerHeight }]}>
          <GestureScrollView
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            style={{ width: screenWidth, height: viewerHeight }}
            onMomentumScrollEnd={(e) =>
              setPhotoIndex(Math.round(e.nativeEvent.contentOffset.x / screenWidth))
            }
          >
            {photos.map((m, i) => (
              <GestureTouchable
                key={m.id}
                style={{ width: screenWidth, height: viewerHeight }}
                onPress={() => {
                  if (m.type === 'video') {
                    if (signedUrls[m.storage_path]) setPlayingVideoUrl(signedUrls[m.storage_path])
                  } else {
                    const photoIdx = photoItems.findIndex((p) => p.id === m.id)
                    if (photoIdx >= 0 && signedUrls[m.storage_path]) setLightboxIndex(photoIdx)
                  }
                }}
                activeOpacity={0.95}
              >
                {m.type === 'photo' && (
                  <Image
                    source={signedUrls[m.storage_path] ? { uri: signedUrls[m.storage_path] } : undefined}
                    style={{ width: '100%', height: '100%' }}
                    contentFit="contain"
                    transition={200}
                  />
                )}
                {m.type === 'video' && (
                  <View style={[styles.media, styles.videoPlaceholder]}>
                    {m.thumbnail_path && thumbnailUrls[m.thumbnail_path] ? (
                      <Image
                        source={{ uri: thumbnailUrls[m.thumbnail_path] }}
                        style={{ width: '100%', height: '100%' }}
                        contentFit="cover"
                      />
                    ) : null}
                    <View style={styles.videoPlayOverlay}>
                      <Ionicons name="play-circle" size={64} color="rgba(255,255,255,0.9)" />
                    </View>
                  </View>
                )}
              </GestureTouchable>
            ))}
          </GestureScrollView>
          {photos.length > 1 && (
            <View style={styles.dotsRow} pointerEvents="none">
              {photos.map((_, i) => (
                <View key={i} style={[styles.dot, i === photoIndex && styles.dotActive]} />
              ))}
            </View>
          )}
        </View>
      )}

      {photos.length > 0 && aiDescription && (
        <View style={styles.transcriptContainer}>
          <View style={styles.transcriptReadRow}>
            <ScrollView style={styles.transcriptScroll} nestedScrollEnabled>
              <Text style={styles.transcript}>{aiDescription}</Text>
            </ScrollView>
          </View>
        </View>
      )}

      {audioMedia && <VoiceMemoPlayer media={audioMedia} canEdit={canEdit} />}

      {lightboxIndex !== null && lightboxUrls.length > 0 && (
        <Lightbox
          urls={lightboxUrls}
          initialIndex={Math.min(lightboxIndex, lightboxUrls.length - 1)}
          onClose={() => setLightboxIndex(null)}
        />
      )}

      {playingVideoUrl && (
        <Modal visible animationType="fade" onRequestClose={closeVideo}>
          <VideoPlayer
            url={playingVideoUrl}
            screenWidth={screenWidth}
            screenHeight={screenHeight}
            onClose={closeVideo}
            videoRef={videoRef}
          />
        </Modal>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  container: { width: '100%', backgroundColor: '#0D0D0D', overflow: 'hidden' },
  media: { width: '100%', height: '100%' },
  videoPlaceholder: { backgroundColor: '#1A1A1A', alignItems: 'center', justifyContent: 'center' },
  videoPlayOverlay: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    alignItems: 'center', justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.15)',
  },
  videoBg: { flex: 1, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' },
  replayOverlay: { position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.3)' },
  dotsRow: {
    position: 'absolute', bottom: 12, left: 0, right: 0,
    flexDirection: 'row', justifyContent: 'center', gap: 6,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.5)' },
  dotActive: { backgroundColor: '#FFFFFF' },

  transcriptContainer: {
    width: '100%',
    backgroundColor: '#1A1A1A',
    paddingVertical: 22,
    paddingHorizontal: 24,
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

  // Lightbox
  lightboxBg: { flex: 1, backgroundColor: '#000' },
  closeBtn: {
    position: 'absolute', right: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    borderRadius: 20,
    padding: 6,
    top: 20
  },
  lightboxDots: {
    position: 'absolute',
    left: 0, right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
  },
})
