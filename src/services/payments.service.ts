import Purchases, { PurchasesOfferings, PurchasesPackage } from 'react-native-purchases'
import { isExpoGo } from '../lib/platform'

export const paymentsService = {
  async getOfferings(): Promise<PurchasesOfferings | null> {
    if (isExpoGo) return null
    return Purchases.getOfferings()
  },

  async purchase(pkg: PurchasesPackage) {
    if (isExpoGo) {
      throw new Error('Purchases are not available in Expo Go. Please use a development build.')
    }
    const { customerInfo } = await Purchases.purchasePackage(pkg)
    const isPlus = !!customerInfo.entitlements.active['plus']
    return { isPlus, customerInfo }
  },

  async restorePurchases() {
    if (isExpoGo) return null
    return Purchases.restorePurchases()
  },

  async getCustomerInfo() {
    if (isExpoGo) return null
    return Purchases.getCustomerInfo()
  },
}
