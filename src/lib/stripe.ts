import { initStripe } from '@stripe/stripe-react-native'

export async function initializeStripe() {
  await initStripe({
    publishableKey: process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY!,
    merchantIdentifier: 'merchant.com.echois.app', // for Apple Pay (future)
  })
}
