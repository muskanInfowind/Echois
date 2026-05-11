import { View, Text, StyleSheet } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useNetworkState } from '@/hooks/useNetworkState'
import { colors, fonts } from '@/lib/theme'

export function OfflineBanner() {
  const { isOnline } = useNetworkState()
  const insets = useSafeAreaInsets()
  if (isOnline) return null

  return (
    <View style={[styles.banner, { paddingTop: insets.top + 8 }]}>
      <Text style={styles.text}>No connection — changes will not save.</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  banner: {
    backgroundColor: colors.ink,
    paddingBottom: 8,
    paddingHorizontal: 16,
    alignItems: 'center',
  },
  text: {
    fontFamily: fonts.body,
    fontSize: 12,
    color: colors.bg,
    letterSpacing: 0.2,
  },
})
