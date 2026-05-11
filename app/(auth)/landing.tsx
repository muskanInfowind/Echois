import { View, Text, StyleSheet } from 'react-native'
import { Image } from 'expo-image'
import { useRouter } from 'expo-router'
import { SafeAreaView } from 'react-native-safe-area-context'
import { LinearGradient } from 'expo-linear-gradient'
import { Button } from '@/components/ui/Button'
import { colors, fonts, spacing } from '@/lib/theme'

export default function LandingScreen() {
  const router = useRouter()

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <LinearGradient
        colors={['#EDE8DF', '#F5F0E8']}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.content} accessibilityViewIsModal={false}>

        <View style={styles.hero}>
          <Image source={require('../../assets/echois_logo_primary_transparent.png')} style={styles.logo} contentFit="contain" />
          <Text style={styles.description}>
            A journal for your moments worth keeping.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button label="Begin." onPress={() => router.push('/(auth)/signup')} />
          <Button label="Sign in." variant="ghost" onPress={() => router.push('/(auth)/login')} />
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
  hero: {
    gap: spacing.xs,
    marginTop: spacing.xxl,
  },
  logo: {
    width: 240,
    height: 240,
  },
  description: {
    fontFamily: fonts.serif,
    fontSize: 22,
    fontStyle: 'italic',
    color: colors.inkSecondary,
    lineHeight: 30,
  },
  actions: {
    gap: spacing.md,
  },
})
