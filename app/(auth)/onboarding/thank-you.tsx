import { useEffect } from 'react'
import { View, Text, StyleSheet, TouchableOpacity, BackHandler, Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { Button } from '@/components/ui/Button'
import { colors, fonts, spacing } from '@/lib/theme'

export default function OnboardingThankYouScreen() {
  const router = useRouter()

  useEffect(() => {
    const onBackPress = () => {
      Alert.alert(
        'Exit App',
        'Are you sure you want to exit?',
        [
          { text: 'Cancel', style: 'cancel' },
          { text: 'Exit', style: 'destructive', onPress: () => BackHandler.exitApp() }
        ]
      )
      return true
    }
    const subscription = BackHandler.addEventListener('hardwareBackPress', onBackPress)
    return () => subscription.remove()
  }, [])

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <View style={styles.content}>

        <View style={styles.header}>
          <View style={styles.rule} />
          <Text style={styles.title}>Now we know you{'\n'}a little better.</Text>
          <Text style={styles.body}>
            The more we know about you, the better Echois can serve your story. You can always update these in Settings.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            label="Continue"
            onPress={() => router.push('/(auth)/onboarding/paywall' as any)}
          />
          <TouchableOpacity onPress={() => router.replace('/(auth)/onboarding/questions' as any)}>
            <Text style={styles.backLink}>Go back to questions</Text>
          </TouchableOpacity>
        </View>

      </View>
    </SafeAreaView>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.bg },
  content: {
    flex: 1,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xxl,
    justifyContent: 'space-between',
  },
  header: {
    gap: spacing.lg,
    marginTop: spacing.xl,
  },
  rule: {
    width: 40,
    height: 2,
    backgroundColor: colors.terracotta,
    marginBottom: spacing.sm,
  },
  title: {
    fontFamily: fonts.display,
    fontSize: 34,
    color: colors.ink,
    letterSpacing: -0.5,
    lineHeight: 42,
  },
  body: {
    fontFamily: fonts.body,
    fontSize: 16,
    color: colors.inkSecondary,
    lineHeight: 25,
  },
  actions: {
    gap: spacing.md,
    alignItems: 'center',
  },
  backLink: {
    fontFamily: fonts.body,
    fontSize: 15,
    color: colors.inkTertiary,
  },
})
