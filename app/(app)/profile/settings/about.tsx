import { View, Text, StyleSheet, TouchableOpacity, Linking, Alert } from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { colors, fonts, spacing } from '@/lib/theme'

export default function AboutScreen() {
  const router = useRouter()

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <View style={styles.nav}>
        <TouchableOpacity onPress={() => router.back()} hitSlop={12} activeOpacity={0.7}>
          <Ionicons name="chevron-back" size={22} color={colors.ink} />
        </TouchableOpacity>
        <Text style={styles.navTitle}>About</Text>
        <View style={{ width: 22 }} />
      </View>

      <View style={styles.section}>
        <TouchableOpacity style={styles.row} onPress={() => Linking.openURL('https://echois.app/privacy').catch(() => Alert.alert('Error', 'Could not open link.'))} activeOpacity={0.7}>
          <Ionicons name="document-text-outline" size={20} color={colors.ink} />
          <Text style={styles.rowLabel}>Privacy Policy</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.inkTertiary} />
        </TouchableOpacity>
        <TouchableOpacity style={styles.row} onPress={() => Linking.openURL('https://echois.app/terms').catch(() => Alert.alert('Error', 'Could not open link.'))} activeOpacity={0.7}>
          <Ionicons name="shield-checkmark-outline" size={20} color={colors.ink} />
          <Text style={styles.rowLabel}>Terms of Service</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.inkTertiary} />
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },

  nav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  navTitle: {
    fontFamily: fonts.meta,
    fontSize: 8,
    color: colors.inkTertiary,
    letterSpacing: 3,
    textTransform: 'uppercase',
  },

  section: {
    marginTop: spacing.md,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 15,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowLabel: {
    flex: 1,
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.ink,
  },
})
