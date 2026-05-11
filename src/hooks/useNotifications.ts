import { useCallback, useEffect, useState } from 'react'
import { notificationsService, AppNotification } from '../services/notifications.service'

export function useNotifications() {
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)

  const refresh = useCallback(async () => {
    try {
      const [items, count] = await Promise.all([
        notificationsService.fetch(),
        notificationsService.getUnreadCount(),
      ])
      setNotifications(items)
      setUnreadCount(count)
    } catch {
      // non-fatal — leave existing state
    }
  }, [])

  useEffect(() => {
    refresh()
  }, [refresh])

  const markAllRead = useCallback(async () => {
    try {
      await notificationsService.markAllRead()
      setUnreadCount(0)
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })))
    } catch {
      // non-fatal
    }
  }, [])

  return { notifications, unreadCount, refresh, markAllRead }
}
