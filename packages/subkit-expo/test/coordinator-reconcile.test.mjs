import { strict as assert } from 'node:assert'
import test from 'node:test'

import { SubKitRuntimeError } from '../dist/client.js'
import { createPurchaseSyncCoordinator } from '../dist/coordinator.js'
import { createMemoryPurchaseQueueStore } from '../dist/queue.js'

function googlePurchase() {
  return {
    environment: 'production',
    linkedPurchaseToken: undefined,
    orderId: undefined,
    originalTransactionId: undefined,
    ownershipType: undefined,
    platform: 'android',
    productId: 'com.acme.coach.monthly',
    purchaseTime: 1788999999000,
    purchaseToken: 'purchase-token-abc',
    quantity: 1,
    raw: undefined,
    receipt: undefined,
    store: 'google_play',
    transactionDate: 1788999999000,
    transactionId: undefined,
  }
}

function binding() {
  return { appUserId: 'user-1', identityGeneration: 0, installationId: 'install-1' }
}

function terminalResult() {
  return {
    acceptedPurchases: [],
    checkedAt: '2026-07-01T00:00:00.000Z',
    conflicts: [],
    customerInfo: {
      accessContext: null,
      appId: 'app_123',
      appUserId: 'user-1',
      checkedAt: '2026-07-01T00:00:00.000Z',
      entitlements: {},
      freshness: 'fresh',
      purchases: [],
      unclaimedPurchases: [],
    },
    finishableTransactions: [],
    rejectedPurchases: [],
    verificationStatus: 'failed',
  }
}

test('a retired (404) resumed job clears the stale reconcile id and re-verifies', async () => {
  const queue = createMemoryPurchaseQueueStore()
  const iap = {
    finishTransaction: async () => {},
    getAvailablePurchases: async () => [],
    initConnection: async () => {},
  }
  const reconcileCalls = []
  const pollCalls = []
  const runtime = {
    pollReconcile: async () => {
      pollCalls.push('poll')
      throw new SubKitRuntimeError({
        code: 'not_found',
        message: 'Reconcile job is unknown or has been retired',
        status: 404,
      })
    },
    reconcile: async (input) => {
      reconcileCalls.push(input.purchases.length)
      return terminalResult()
    },
  }

  const coordinator = createPurchaseSyncCoordinator({
    accessContext: () => undefined,
    appUserId: () => 'user-1',
    identityGeneration: () => 0,
    iap,
    installationId: 'install-1',
    logger: undefined,
    platform: 'android',
    queue,
    reason: undefined,
    runtime,
    sessionId: () => 'session-1',
    storeIdentityHints: () => undefined,
  })

  // Seed a pending queue item bound to a now-retired job id.
  const item = await queue.enqueue(googlePurchase(), binding())
  await queue.attachReconcileId(item.id, 'dead-job-id')

  const result = await coordinator.syncPurchases({ force: true, reason: 'foreground' })
  assert.ok(result, 'the sync resolves instead of rejecting on a retired job')

  // The stale id was cleared, and the items were re-verified via a fresh POST.
  const pending = await queue.listPending(binding())
  assert.equal(pending.length, 1)
  assert.equal(pending[0].reconcileId, null, 'reconcileId must be cleared on 404')
  assert.equal(pollCalls.length, 1, 'the retired job is polled exactly once')
  assert.equal(reconcileCalls.length, 1, 'the cleared items are re-POSTed once')
})

const DAY_MS = 24 * 60 * 60 * 1000

function verifiedPassResult(purchases) {
  return {
    ...terminalResult(),
    finishableTransactions: purchases.map((purchase) => ({
      isConsumable: true,
      purchaseId: 'pur_server_minted',
      store: 'google_play',
      transactionId: purchase.purchaseToken,
    })),
    verificationStatus: 'verified',
  }
}

function createPassHarness({ now = () => Date.now() } = {}) {
  const queue = createMemoryPurchaseQueueStore(now)
  const finishCalls = []
  const reconciledTokens = []
  let availablePurchases = [googlePurchase()]
  const iap = {
    finishTransaction: async (input) => {
      finishCalls.push(input)
    },
    getAvailablePurchases: async () => availablePurchases,
    initConnection: async () => {},
  }
  let respond = verifiedPassResult
  const runtime = {
    pollReconcile: async () => {
      throw new Error('unexpected poll')
    },
    reconcile: async (input) => {
      reconciledTokens.push(input.purchases.map((purchase) => purchase.purchaseToken))
      return respond(input.purchases)
    },
  }

  function coordinator({ accessContext, appUserId = 'user-1', identityGeneration = 0 } = {}) {
    return createPurchaseSyncCoordinator({
      accessContext: () => accessContext,
      appUserId: () => appUserId,
      identityGeneration: () => identityGeneration,
      iap,
      installationId: 'install-1',
      logger: undefined,
      platform: 'android',
      queue,
      reason: undefined,
      runtime,
      sessionId: () => 'session-1',
      storeIdentityHints: () => undefined,
    })
  }

  return {
    coordinator,
    finishCalls,
    queue,
    reconciledTokens,
    consumeInStore() {
      availablePurchases = []
    },
    respondWith(next) {
      respond = next
    },
  }
}

async function buyAndConsumePass(harness) {
  await harness.coordinator().syncPurchases({ force: true, reason: 'purchase_event' })
  harness.consumeInStore()
  assert.equal(harness.finishCalls.length, 1)
  assert.equal(harness.finishCalls[0].isConsumable, true)
}

test('a consumed Google pass is re-sent after a restart without an access context', async () => {
  const harness = createPassHarness()
  await buyAndConsumePass(harness)

  await harness
    .coordinator({ identityGeneration: 1 })
    .syncPurchases({ force: true, reason: 'app_start' })

  assert.deepEqual(harness.reconciledTokens, [['purchase-token-abc'], ['purchase-token-abc']])
  assert.equal(harness.finishCalls.length, 1, 'the consumed pass is never finished twice')
})

test('a consumed Google pass is not re-sent while a valid access context exists', async () => {
  const harness = createPassHarness()
  await buyAndConsumePass(harness)

  await harness
    .coordinator({ accessContext: 'context-token' })
    .syncPurchases({ force: true, reason: 'foreground' })
  await harness
    .coordinator({ accessContext: 'context-token' })
    .syncPurchases({ force: true, reason: 'manual_restore' })

  assert.deepEqual(harness.reconciledTokens, [['purchase-token-abc'], [], ['purchase-token-abc']])
})

test('a consumed Google pass is not re-sent for another app user', async () => {
  const harness = createPassHarness()
  await buyAndConsumePass(harness)

  await harness
    .coordinator({ appUserId: 'user-2', identityGeneration: 1 })
    .syncPurchases({ force: true, reason: 'app_start' })

  assert.deepEqual(harness.reconciledTokens, [['purchase-token-abc'], []])
})

test('a consumed Google pass is re-sent for seven days only', async () => {
  let clock = Date.parse('2026-12-01T12:00:00.000Z')
  const harness = createPassHarness({ now: () => clock })
  await buyAndConsumePass(harness)

  clock += 7 * DAY_MS - 1
  await harness
    .coordinator({ identityGeneration: 1 })
    .syncPurchases({ force: true, reason: 'app_start' })
  clock += 2
  await harness
    .coordinator({ identityGeneration: 2 })
    .syncPurchases({ force: true, reason: 'app_start' })

  assert.deepEqual(harness.reconciledTokens, [['purchase-token-abc'], ['purchase-token-abc'], []])
})

test('a rejected re-sent Google pass is not re-sent again', async () => {
  const harness = createPassHarness()
  await buyAndConsumePass(harness)
  harness.respondWith((purchases) => ({
    ...terminalResult(),
    rejectedPurchases: purchases.map((purchase) => ({
      code: 'validation_failed',
      message: 'Purchase was refunded',
      store: 'google_play',
      storeProductId: 'com.acme.coach.monthly',
      transactionId: purchase.purchaseToken,
    })),
  }))

  await harness
    .coordinator({ identityGeneration: 1 })
    .syncPurchases({ force: true, reason: 'app_start' })
  await harness
    .coordinator({ identityGeneration: 2 })
    .syncPurchases({ force: true, reason: 'app_start' })

  assert.deepEqual(harness.reconciledTokens, [['purchase-token-abc'], ['purchase-token-abc'], []])
})

test('a finished Google subscription is not kept for re-sending', async () => {
  const harness = createPassHarness()
  harness.respondWith((purchases) => ({
    ...verifiedPassResult(purchases),
    finishableTransactions: verifiedPassResult(purchases).finishableTransactions.map(
      (transaction) => ({ ...transaction, isConsumable: false }),
    ),
  }))
  await harness.coordinator().syncPurchases({ force: true, reason: 'purchase_event' })
  harness.consumeInStore()

  await harness
    .coordinator({ identityGeneration: 1 })
    .syncPurchases({ force: true, reason: 'app_start' })

  assert.deepEqual(harness.reconciledTokens, [['purchase-token-abc'], []])
})
