import { useEffect, useState, useCallback, useRef } from 'react'
import { Prompt, UserPrompt } from '@/types/database'
import { promptsService, SavedPromptWithBody } from '@/services/prompts.service'
import { useSubscription } from '@/hooks/useSubscription'
import { MOCK_PROMPTS } from '@/mocks/prompts'
import * as Notifications from 'expo-notifications'

// Onboarding subject → built-in prompt category (outside hook so it's never recreated)
const SUBJECT_TO_CATEGORY: Record<string, string> = {
  'Family': 'family',
  'Parenthood': 'family',
  'Creativity': 'creative',
}
const UNIVERSAL_CATEGORIES = new Set(['reflection', 'gratitude', 'milestone', 'today'])

export function usePromptLibrary() {
  const { isPlus } = useSubscription()
  const [builtIn, setBuiltIn] = useState<Prompt[]>(MOCK_PROMPTS)
  const [saved, setSaved] = useState<SavedPromptWithBody[]>([])
  const [mine, setMine] = useState<UserPrompt[]>([])
  const [aiPrompts, setAiPrompts] = useState<string[]>([])
  const [isLoadingAi, setIsLoadingAi] = useState(false)
  const [aiError, setAiError] = useState<string | null>(null)
  const aiInFlight = useRef(false)
  const [activeCategory, setActiveCategory] = useState<string | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [userSubjects, setUserSubjects] = useState<string[]>([])
  // user_prompts split by source
  const [custom, setCustom] = useState<UserPrompt[]>([])   // source='user'
  const [savedAi, setSavedAi] = useState<UserPrompt[]>([]) // source='ai'

  // Subjects are independent of subscription — fetch once on mount
  useEffect(() => {
    promptsService.fetchUserSubjects().then(setUserSubjects).catch(() => {})
  }, [])

  useEffect(() => {
    setIsLoading(true)
    const fetches: Promise<void>[] = [
      promptsService.fetchBuiltInPrompts(isPlus ? 'plus' : 'free')
        .then((data) => { if (data.length > 0) setBuiltIn(data) })
        .catch(() => {}),
    ]
    if (isPlus) {
      fetches.push(
        promptsService.fetchSavedPrompts().then(setSaved).catch(() => {}),
        promptsService.fetchUserPrompts().then((all) => {
          setCustom(all.filter((p) => (p as any).source !== 'ai'))
          setSavedAi(all.filter((p) => (p as any).source === 'ai'))
          setMine(all) // keep for backward compat
        }).catch(() => {}),
      )
    }
    Promise.all(fetches).finally(() => setIsLoading(false))
  }, [isPlus])

  const refreshAiPrompts = useCallback(async (currentPrompts?: string[]) => {
    if (aiInFlight.current) return
    aiInFlight.current = true
    setIsLoadingAi(true)
    setAiError(null)
    setAiPrompts([])
    const timeout = new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('Could not generate prompts. Try again.')), 15000)
    )
    try {
      // Re-fetch subjects so category pills reflect any profile changes made since mount
      const [generated] = await Promise.all([
        Promise.race([
          promptsService.generateAiPrompts(currentPrompts ?? []),
          timeout,
        ]),
        promptsService.fetchUserSubjects().then(setUserSubjects).catch(() => {}),
      ])
      if (generated.length === 0) {
        setAiError('Could not generate prompts. Try again.')
      } else {
        setAiPrompts(generated)
      }
    } catch (err: any) {
      setAiError(err?.message ?? 'Could not generate prompts. Try again.')
    } finally {
      setIsLoadingAi(false)
      aiInFlight.current = false
    }
  }, [])

  const allCategories = Array.from(
    new Set(builtIn.map((p) => p.category).filter(Boolean) as string[])
  )
  // Show universal categories always; subject-specific categories only if the user picked that subject
  const categories = allCategories.filter((cat) =>
    UNIVERSAL_CATEGORIES.has(cat) ||
    userSubjects.some((s) => SUBJECT_TO_CATEGORY[s] === cat)
  )

  const filteredBuiltIn = activeCategory
    ? builtIn.filter((p) => p.category === activeCategory)
    : builtIn

  function isSaved(promptId: string): boolean {
    return saved.some((s) => s.prompt_id === promptId)
  }

  async function toggleSave(promptId: string, prompt?: Prompt): Promise<void> {
    if (isSaved(promptId)) {
      setSaved((prev) => prev.filter((s) => s.prompt_id !== promptId))
      // Silently ignore failures (mock prompts have no DB rows)
      await promptsService.unsavePrompt(promptId).catch(() => {})
    } else {
      // Optimistic update so the Saved tab shows the prompt immediately
      if (prompt) {
        const optimistic: SavedPromptWithBody = {
          id: `opt-${promptId}`,
          prompt_id: promptId,
          user_id: '',
          created_at: new Date().toISOString(),
          prompts: { body: prompt.body, category: prompt.category },
        }
        setSaved((prev) => [...prev, optimistic])
      }
      // Attempt DB save — silently ignore failures (mock prompts have no DB rows)
      await promptsService.savePrompt(promptId).catch(() => {})
    }
  }

  function isSavedAi(body: string): boolean {
    return savedAi.some((p) => p.body === body)
  }

  async function saveAiPrompt(body: string): Promise<void> {
    if (isSavedAi(body)) return
    const created = await promptsService.createUserPrompt(body, { source: 'ai' })
    setSavedAi((prev) => [created, ...prev])
  }

  async function unsaveAiPrompt(id: string): Promise<void> {
    setSavedAi((prev) => prev.filter((p) => p.id !== id))
    await promptsService.deleteUserPrompt(id).catch(() => {})
  }

  const createUserPrompt = useCallback(async (
    body: string,
    opts?: {
      reminderType?: 'date' | 'frequency'
      reminderDate?: Date
      reminderFreq?: 'weekly' | 'monthly'
    }
  ): Promise<void> => {
    let notificationId: string | undefined

    if (opts?.reminderType === 'date' && opts.reminderDate) {
      try {
        notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: 'A memory is waiting for you',
            body,
            data: { promptBody: body },
          },
          trigger: { date: opts.reminderDate } as any,
        })
      } catch { /* non-fatal */ }
    } else if (opts?.reminderType === 'frequency' && opts.reminderFreq) {
      const seconds = opts.reminderFreq === 'weekly'
        ? 7 * 24 * 60 * 60
        : 30 * 24 * 60 * 60
      try {
        notificationId = await Notifications.scheduleNotificationAsync({
          content: {
            title: 'A memory is waiting for you',
            body,
            data: { promptBody: body },
          },
          trigger: { seconds, repeats: true } as any,
        })
      } catch { /* non-fatal */ }
    }

    const created = await promptsService.createUserPrompt(body, {
      reminderType: opts?.reminderType,
      reminderDate: opts?.reminderDate?.toISOString(),
      reminderFreq: opts?.reminderFreq,
      notificationId,
      source: 'user',
    })
    setCustom((prev) => [created, ...prev])
    setMine((prev) => [created, ...prev])
  }, [])

  async function deleteUserPrompt(id: string): Promise<void> {
    const prompt = mine.find((p) => p.id === id)
    if (prompt?.notification_id) {
      Notifications.cancelScheduledNotificationAsync(prompt.notification_id).catch(() => {})
    }
    setCustom((prev) => prev.filter((p) => p.id !== id))
    setMine((prev) => prev.filter((p) => p.id !== id))
    await promptsService.deleteUserPrompt(id).catch(() => {})
  }

  return {
    builtIn: filteredBuiltIn,
    allBuiltIn: builtIn,
    saved,
    savedAi,
    mine: custom,   // "custom" user-created prompts — tab is now called Custom
    aiPrompts,
    isLoadingAi,
    aiError,
    refreshAiPrompts,
    categories,
    activeCategory,
    setActiveCategory,
    isSaved,
    isSavedAi,
    toggleSave,
    saveAiPrompt,
    unsaveAiPrompt,
    createUserPrompt,
    deleteUserPrompt,
    isLoading,
    isPlus,
  }
}
