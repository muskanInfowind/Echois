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
    try {
      const { customerInfo } = await Purchases.purchasePackage(pkg)
      const isPlus = !!(customerInfo.entitlements.active['plus'] || customerInfo.entitlements.active['Echois Plus'])
      return { isPlus, customerInfo }
    } catch (err: any) {
      console.error("[paymentsService] Purchases.purchasePackage threw an error:", err)
      throw err
    }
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
