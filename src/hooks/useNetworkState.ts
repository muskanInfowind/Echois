import { useEffect, useState } from 'react'
import { AppState } from 'react-native'
import * as Network from 'expo-network'

export function useNetworkState() {
  const [isOnline, setIsOnline] = useState(true)

  useEffect(() => {
    let cancelled = false

    async function check() {
      try {
        const state = await Network.getNetworkStateAsync()
        if (!cancelled) {
          // isConnected: false = definitely offline
          // isInternetReachable: false = no internet even if connected (e.g., captive portal)
          const online = state.isConnected !== false && state.isInternetReachable !== false
          setIsOnline(online)
        }
      } catch {
        // Network check failed — assume online to avoid false positives
      }
    }

    check()

    // Poll every 3 seconds
    const interval = setInterval(check, 3000)

    // Also check immediately when app comes to foreground
    const appStateSub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') check()
    })

    return () => {
      cancelled = true
      clearInterval(interval)
      appStateSub.remove()
    }
  }, [])

  return { isOnline }
}
