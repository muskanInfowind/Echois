import { useEffect, useState } from 'react'
import { Prompt } from '@/types/database'
import { entriesService } from '@/services/entries.service'
import { useSubscription } from '@/hooks/useSubscription'
import { MOCK_PROMPTS } from '@/mocks/prompts'

export function usePrompts() {
  const { isPlus } = useSubscription()
  const [prompts, setPrompts] = useState<Prompt[]>(MOCK_PROMPTS)

  useEffect(() => {
    entriesService.fetchPrompts(isPlus ? 'plus' : 'free')
      .then((data) => { if (data?.length) setPrompts(data) })
      .catch(() => {}) // fall back to mocks silently
  }, [isPlus])

  return prompts
}
