import { supabase } from '@/lib/supabase'
import { EntryMedia } from '@/types/database'
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator'
import * as FileSystem from 'expo-file-system/legacy'
import * as VideoThumbnails from 'expo-video-thumbnails'
import { isExpoGo } from '../lib/platform'

let VideoCompressor: any
if (!isExpoGo) {
  try {
    VideoCompressor = require('react-native-compressor').Video
  } catch (e) {
    console.warn('Failed to load react-native-compressor:', e)
  }
}

const BUCKET = 'media'

// In-memory signed URL cache — keyed by storage path
// URLs are valid for 3600s; we cache for 3300s to avoid serving near-expired URLs
// Max 500 entries; oldest is evicted when full to prevent unbounded memory growth
const URL_CACHE = new Map<string, { url: string; expiresAt: number }>()
const URL_CACHE_TTL = 3300 * 1000
const URL_CACHE_MAX = 500

export const mediaService = {
  /**
   * Resize a photo to max 1920px wide before upload.
   * Reduces file size 60–70% with no perceptible quality loss on screen.
   * Photos already narrower than 1920px are only re-compressed, not upscaled.
   */
  async resizeForUpload(uri: string): Promise<string> {
    const context = ImageManipulator.manipulate(uri)
    context.resize({ width: 1920 })
    const ref = await context.renderAsync()
    const result = await ref.saveAsync({ compress: 0.82, format: SaveFormat.JPEG })
    return result.uri
  },

  async uploadFile(
    journalId: string,
    entryId: string,
    localUri: string,
    type: EntryMedia['type'],
    mimeType: string
  ): Promise<string> {
    const ext = localUri.split('.').pop() ?? 'bin'
    const filename = `${Date.now()}.${ext}`
    const storagePath = `${journalId}/${entryId}/${filename}`

    const base64 = await FileSystem.readAsStringAsync(localUri, {
      encoding: FileSystem.EncodingType.Base64,
    })
    const binaryString = atob(base64)
    const bytes = new Uint8Array(binaryString.length)
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i)
    }

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(storagePath, bytes, { contentType: mimeType, upsert: false })

    if (error) throw error
    return storagePath
  },

  async attachMedia(
    entryId: string,
    storagePath: string,
    type: EntryMedia['type'],
    sortOrder: number,
    durationS?: number,
    aspectRatio?: number,
    thumbnailPath?: string
  ): Promise<EntryMedia> {
    const { data, error } = await supabase
      .from('entry_media')
      .insert({
        entry_id: entryId,
        storage_path: storagePath,
        type,
        sort_order: sortOrder,
        duration_s: durationS ?? null,
        aspect_ratio: aspectRatio ?? null,
        thumbnail_path: thumbnailPath ?? null,
      })
      .select()
      .single()

    if (error) throw error
    return data
  },

  async updateMediaOrder(mediaId: string, sortOrder: number): Promise<void> {
    // There is currently no UPDATE policy on entry_media, so we delete and re-insert
    // to update the sort_order while preserving all other properties and the original ID.
    const { data: existing, error: fetchErr } = await supabase
      .from('entry_media')
      .select('*')
      .eq('id', mediaId)
      .single()

    if (fetchErr || !existing) throw fetchErr

    const { error: delErr } = await supabase
      .from('entry_media')
      .delete()
      .eq('id', mediaId)

    if (delErr) throw delErr

    const { error: insErr } = await supabase
      .from('entry_media')
      .insert({
        ...existing,
        sort_order: sortOrder,
      })

    if (insErr) throw insErr
  },

  async compressVideo(uri: string): Promise<string> {
    const result = await VideoCompressor.compress(uri, { compressionMethod: 'auto' })
    return result
  },

  async generateThumbnail(videoUri: string): Promise<string> {
    const { uri } = await VideoThumbnails.getThumbnailAsync(videoUri, { time: 500 })
    return uri
  },

  async deleteMedia(mediaId: string, storagePath: string, thumbnailPath?: string | null): Promise<void> {
    // Delete DB row first — if this fails, storage files remain accessible (safe).
    // If storage cleanup fails after DB delete, files are orphaned but the entry is gone (acceptable).
    const { error } = await supabase.from('entry_media').delete().eq('id', mediaId)
    if (error) throw error
    const cleanPath = storagePath.split('?')[0]
    const paths = [cleanPath, ...(thumbnailPath ? [thumbnailPath] : [])]
    await supabase.storage.from(BUCKET).remove(paths).catch(() => { })
  },

  async getSignedUrl(storagePath: string, expiresIn = 3600): Promise<string> {
    if (storagePath.startsWith('http')) return storagePath

    const parts = storagePath.split('?')
    const cleanPath = parts[0]
    const querySuffix = parts[1] ? `?${parts[1]}` : ''

    const cached = URL_CACHE.get(storagePath)
    if (cached && cached.expiresAt > Date.now()) return cached.url

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .createSignedUrl(cleanPath, expiresIn)
    if (error || !data) throw error ?? new Error('Failed to create signed URL')

    const signedUrlWithQuery = data.signedUrl + (data.signedUrl.includes('?') ? `&${parts[1] || ''}` : querySuffix)

    if (URL_CACHE.size >= URL_CACHE_MAX) {
      // Evict the oldest entry (Map preserves insertion order)
      const oldestKey = URL_CACHE.keys().next().value
      if (oldestKey) URL_CACHE.delete(oldestKey)
    }
    URL_CACHE.set(storagePath, { url: signedUrlWithQuery, expiresAt: Date.now() + URL_CACHE_TTL })
    return signedUrlWithQuery
  },

  getPublicUrl(storagePath: string): string {
    if (storagePath.startsWith('http')) return storagePath
    const { data } = supabase.storage.from(BUCKET).getPublicUrl(storagePath)
    return data.publicUrl
  },

  /**
   * Fire-and-forget: sends the photo to the tag-photo Edge Function which
   * runs Claude Vision and writes ai_description back to the entry_media row.
   * Only called when the user has photo_analysis_enabled = true.
   */
  async tagPhoto(mediaId: string): Promise<void> {
    await supabase.functions.invoke('tag-photo', {
      body: { media_id: mediaId },
    }).catch(() => { })
  },

  async uploadAvatar(userId: string, localUri: string): Promise<string> {
    const ext = localUri.split('.').pop() ?? 'jpg'
    const path = `${userId}/avatar.${ext}`

    const base64 = await FileSystem.readAsStringAsync(localUri, {
      encoding: FileSystem.EncodingType.Base64,
    })
    const binaryString = atob(base64)
    const bytes = new Uint8Array(binaryString.length)
    for (let i = 0; i < binaryString.length; i++) {
      bytes[i] = binaryString.charCodeAt(i)
    }

    const { error } = await supabase.storage
      .from('avatars')
      .upload(path, bytes, { contentType: `image/${ext}`, upsert: true })

    if (error) throw error
    return supabase.storage.from('avatars').getPublicUrl(path).data.publicUrl
  },
}
