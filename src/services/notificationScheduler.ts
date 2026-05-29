import * as Notifications from 'expo-notifications'
import { Platform } from 'react-native'
import { isExpoGo } from '../lib/platform'

const REMINDER_ID = 'echois-journal-reminder'

const DAILY_PROMPTS = [
  "What happened today worth remembering?",
  "Take a moment - how'd today feel?",
  "Even one sentence. What do you want to keep about today?",
  "Share your day. A photo, a note, whatever feels right.",
  "A small moment is still a memory. Write something today.",
  "What's one thing you want to remember about today?",
  "The little moments count too. Document them."
]

function todayPrompt(): string {
  const day = new Date().getDay()
  return DAILY_PROMPTS[day % DAILY_PROMPTS.length]
}

export const notificationScheduler = {
  async scheduleReminders(freq: 'daily' | 'weekly' | 'none' | null) {
    if (Platform.OS === 'web' || isExpoGo) return

    // Always cancel existing reminder before rescheduling
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => { })

    if (!freq || freq === 'none') return

    const { status } = await Notifications.getPermissionsAsync()
    if (status !== 'granted') return

    if (freq === 'daily') {
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_ID,
        content: {
          title: 'Echois',
          body: todayPrompt(),
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DAILY,
          hour: 20,
          minute: 0,
        },
      })
    } else if (freq === 'weekly') {
      await Notifications.scheduleNotificationAsync({
        identifier: REMINDER_ID,
        content: {
          title: 'Echois',
          body: "Take a moment to capture this week.",
          sound: true,
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
          weekday: 1,
          hour: 10,
          minute: 0,
        },
      })
    }
  },

  async cancelReminders() {
    if (isExpoGo) return
    await Notifications.cancelScheduledNotificationAsync(REMINDER_ID).catch(() => { })
  },
}
