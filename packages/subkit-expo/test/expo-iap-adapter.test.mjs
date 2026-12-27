import {
  dropStoreConnectionForTest,
  endConnection,
  initConnection,
  setAvailableProductsForTest,
  setAvailablePurchasesForTest,
  setStoreOutageForTest,
  takeRequestedPurchasesForTest,
} from 'expo-iap'
import { strict as assert } from 'node:assert'
import test, { describe } from 'node:test'
import { Platform } from 'react-native'

import { createExpoIapAdapter } from '../dist/expoIapAdapter.js'

test('preserves StoreKit environment values for server verification', async () => {
  setAvailablePurchasesForTest(
    ['Sandbox', 'Production', 'sandbox', 'production', 'Xcode', undefined].map(
      (environmentIOS) => ({
        environmentIOS,
        productId: 'pro_weekly',
        store: 'apple',
        transactionDate: 1,
        transactionId: 'transaction',
      }),
    ),
  )

  try {
    const purchases = await createExpoIapAdapter().iap.getAvailablePurchases()
    assert.deepEqual(
      purchases.map((purchase) => purchase.environment),
      ['sandbox', 'production', 'sandbox', 'production', 'unknown', 'unknown'],
    )
  } finally {
    setAvailablePurchasesForTest([])
  }
})

const googlePass = {
  displayPrice: '0,99 €',
  id: 'pass_evening',
  platform: 'android',
  type: 'in-app',
}
const purchaseOfPass = { productId: googlePass.id, productType: 'in-app' }

describe('after Google Play dropped the billing service', () => {
  test.beforeEach(() => {
    Platform.OS = 'android'
    setAvailableProductsForTest([googlePass])
    takeRequestedPurchasesForTest()
    dropStoreConnectionForTest()
  })

  test.afterEach(async () => {
    Platform.OS = 'ios'
    setStoreOutageForTest(false)
    setAvailableProductsForTest([])
    setAvailablePurchasesForTest([])
    await endConnection()
    await initConnection()
  })

  test('loads products through a new connection', async () => {
    const products = await createExpoIapAdapter().iap.fetchProducts({
      skus: [googlePass.id],
      type: 'in-app',
    })
    assert.deepEqual(
      products.map((product) => product.id),
      [googlePass.id],
    )
  })

  test('reads open purchases through a new connection', async () => {
    setAvailablePurchasesForTest([
      { productId: googlePass.id, store: 'google', transactionDate: 1, transactionId: 'order' },
    ])
    const purchases = await createExpoIapAdapter().iap.getAvailablePurchases()
    assert.equal(purchases.length, 1)
  })

  test('opens the Store dialog of a one-time product through a new connection', async () => {
    await createExpoIapAdapter().iap.requestPurchase(purchaseOfPass)
    assert.equal(takeRequestedPurchasesForTest().length, 1)
  })

  test('reports a Store that stays unavailable', async () => {
    setStoreOutageForTest(true)
    await assert.rejects(createExpoIapAdapter().iap.requestPurchase(purchaseOfPass), {
      code: 'init-connection',
    })
    assert.equal(takeRequestedPurchasesForTest().length, 0)
  })
})

test('keeps the connection on iOS', async () => {
  dropStoreConnectionForTest()
  try {
    await assert.rejects(
      createExpoIapAdapter().iap.fetchProducts({ skus: [googlePass.id], type: 'in-app' }),
      { code: 'query-product' },
    )
  } finally {
    await endConnection()
    await initConnection()
  }
})
