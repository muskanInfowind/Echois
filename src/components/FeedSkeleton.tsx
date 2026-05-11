import { useEffect, useRef } from 'react'
import { View, StyleSheet, Animated } from 'react-native'
import { colors } from '@/lib/theme'

function SkeletonBlock({ width, height, style }: { width: number | string; height: number; style?: object }) {
  const opacity = useRef(new Animated.Value(0.4)).current

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 1, duration: 800, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 0.4, duration: 800, useNativeDriver: true }),
      ])
    )
    pulse.start()
    return () => pulse.stop()
  }, [])

  return (
    <Animated.View
      style={[{ width, height, backgroundColor: colors.border, borderRadius: 2 }, style, { opacity }]}
    />
  )
}

function SkeletonCard({ hasImage }: { hasImage: boolean }) {
  return (
    <View style={styles.card}>
      {hasImage && <SkeletonBlock width="100%" height={220} />}
      <View style={styles.textBlock}>
        <View style={styles.ruleRow}>
          <SkeletonBlock width={2} height={52} />
          <View style={styles.lines}>
            <SkeletonBlock width="55%" height={10} />
            <SkeletonBlock width="85%" height={18} style={{ marginTop: 8 }} />
            <SkeletonBlock width="70%" height={18} style={{ marginTop: 4 }} />
          </View>
        </View>
      </View>
    </View>
  )
}

export function FeedSkeleton() {
  return (
    <View>
      <SkeletonCard hasImage />
      <SkeletonCard hasImage={false} />
      <SkeletonCard hasImage />
      <SkeletonCard hasImage={false} />
    </View>
  )
}

const styles = StyleSheet.create({
  card: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  textBlock: {
    paddingHorizontal: 24,
    paddingVertical: 18,
  },
  ruleRow: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  lines: {
    flex: 1,
  },
})
