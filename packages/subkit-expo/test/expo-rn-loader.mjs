const reactNativeStub = `
export const Platform = { OS: 'ios' }
export const AppState = {
  currentState: 'active',
  addEventListener() {
    return { remove() {} }
  },
}
`

const asyncStorageStub = `
const values = new Map()
const storage = {
  async getItem(key) { return values.get(key) ?? null },
  async removeItem(key) { values.delete(key) },
  async setItem(key, value) { values.set(key, value) },
}
export default storage
`

const secureStoreStub = `
const values = new Map()
export const WHEN_UNLOCKED_THIS_DEVICE_ONLY = 1
export async function deleteItemAsync(key) { values.delete(key) }
export async function getItemAsync(key) { return values.get(key) ?? null }
export async function setItemAsync(key, value) { values.set(key, value) }
`

const expoIapStub = `
let availableProducts = []
export function setAvailableProductsForTest(products) { availableProducts = products }
let availablePurchases = []
export function setAvailablePurchasesForTest(purchases) { availablePurchases = purchases }
// Like expo-iap on Android: a dropped billing service leaves the connection marked as ready, so
// initConnection does nothing until endConnection resets it.
let markedReady = false
let serviceConnected = true
let storeOutage = false
export function setStoreOutageForTest(outage) { storeOutage = outage }
export function dropStoreConnectionForTest() {
  markedReady = true
  serviceConnected = false
}
function requireStoreConnection(code) {
  if (!serviceConnected) throw Object.assign(new Error('Billing client not ready'), { code })
}
let requestedPurchases = []
export function takeRequestedPurchasesForTest() {
  const requested = requestedPurchases
  requestedPurchases = []
  return requested
}
export async function endConnection() {
  markedReady = false
  serviceConnected = false
}
export async function fetchProducts() {
  requireStoreConnection('query-product')
  return availableProducts
}
export async function finishTransaction() {}
export async function getAppTransactionIOS() { return { environment: 'Production' } }
export async function getAvailablePurchases() {
  requireStoreConnection('service-unavailable')
  return availablePurchases
}
export async function initConnection() {
  if (markedReady) return true
  if (storeOutage) throw Object.assign(new Error('Store is down'), { code: 'init-connection' })
  serviceConnected = true
  markedReady = true
  return true
}
export function purchaseErrorListener() { return { remove() {} } }
export function purchaseUpdatedListener() { return { remove() {} } }
export async function requestPurchase(request) {
  if (serviceConnected) requestedPurchases.push(request)
  return []
}
export async function restorePurchases() {}
`

export async function resolve(specifier, context, nextResolve) {
  if (specifier === '@react-native-async-storage/async-storage') {
    return {
      shortCircuit: true,
      url: `data:text/javascript,${encodeURIComponent(asyncStorageStub)}`,
    }
  }
  if (specifier === 'react-native') {
    return {
      shortCircuit: true,
      url: `data:text/javascript,${encodeURIComponent(reactNativeStub)}`,
    }
  }
  if (specifier === 'expo-secure-store') {
    return {
      shortCircuit: true,
      url: `data:text/javascript,${encodeURIComponent(secureStoreStub)}`,
    }
  }
  if (specifier === 'expo-iap') {
    return {
      shortCircuit: true,
      url: `data:text/javascript,${encodeURIComponent(expoIapStub)}`,
    }
  }
  return nextResolve(specifier, context)
}
