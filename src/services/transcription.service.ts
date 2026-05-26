import { supabase } from '@/lib/supabase'

export const transcriptionService = {
  /**
   * Triggers server-side Claude transcription for a recorded audio file.
   * The Edge Function fetches the audio from Storage, sends it to Claude,
   * and writes the transcript back to entry_media.transcript.
   */
  async transcribeMedia(mediaId: string): Promise<string> {
    console.log(`[TranscriptionService] Triggering transcribe for media_id: ${mediaId}`)
    const { data, error } = await supabase.functions.invoke('transcribe', {
      body: { media_id: mediaId },
    })
    if (error) {
      console.error('[TranscriptionService] Edge function threw HttpError:', error)
      throw error
    }
    if (data?.error) {
      console.error('[TranscriptionService] Edge function rejected with reason:', data.error)
      throw new Error(data.error)
    }
    console.log('[TranscriptionService] Edge function success. Transcript:', data?.transcript)
    return data?.transcript as string
  },

  async updateTranscript(mediaId: string, transcript: string): Promise<void> {
    const { error } = await supabase
      .from('entry_media')
      .update({ transcript })
      .eq('id', mediaId)
    if (error) throw error
  },

  /**
   * Polls entry_media until transcript is populated.
   * Use after calling transcribeMedia for UX feedback.
   */
  async waitForTranscript(
    mediaId: string,
    onUpdate: (transcript: string) => void,
    maxAttempts = 20
  ): Promise<void> {
    let attempts = 0
    // isDone prevents both Realtime and polling from calling onUpdate
    let isDone = false

    const finish = (transcript: string) => {
      if (isDone) return
      isDone = true
      clearInterval(interval)
      supabase.removeChannel(channel)
      onUpdate(transcript)
    }

    const channel = supabase
      .channel(`transcript-${mediaId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'entry_media', filter: `id=eq.${mediaId}` },
        (payload) => {
          const transcript = payload.new?.transcript
          if (transcript) finish(transcript)
        }
      )
      .subscribe()

    // Fallback polling in case Realtime misses the event
    const interval = setInterval(async () => {
      if (isDone) return
      attempts++
      if (attempts >= maxAttempts) {
        isDone = true
        clearInterval(interval)
        supabase.removeChannel(channel)
        return
      }

      const { data } = await supabase
        .from('entry_media')
        .select('transcript')
        .eq('id', mediaId)
        .single()

      if (data?.transcript) finish(data.transcript)
    }, 3000)
  },
}
