import { Stack } from 'expo-router'

export default function AuthLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="landing" />
      <Stack.Screen name="login" />
      <Stack.Screen name="signup" />
      <Stack.Screen name="onboarding/welcome" />
      <Stack.Screen name="onboarding/thank-you" />
      <Stack.Screen name="onboarding/questions" />
      <Stack.Screen name="onboarding/permissions" />
      <Stack.Screen name="onboarding/first-entry" />
      <Stack.Screen name="onboarding/paywall" />
    </Stack>
  )
}
