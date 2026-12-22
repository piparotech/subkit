import { type QueuedPurchase, createPurchaseQueueId } from '@piparotech/subkit-core'

import type { SubKitIapPurchase } from './types.js'

export type QueueStatus = 'pending' | 'verified' | 'finish_failed' | 'finished' | 'failed'

export interface PurchaseQueueItem extends QueuedPurchase {
  /** A finished Store transaction being reverified without finishing it again. */
  alreadyFinished?: boolean
  /** Until when a finished Google one-time purchase keeps its token to restore access after its access context expired. */
  purchaseTokenRetainedUntil?: number
  status: QueueStatus
}

export interface MarkFinishedOptions {
  retainPurchaseToken?: boolean
}

export interface PurchaseQueueBinding {
  appUserId?: string
  identityGeneration: number
  installationId: string
}

export interface PurchaseQueueStore {
  enqueue(purchase: SubKitIapPurchase, binding: PurchaseQueueBinding): Promise<PurchaseQueueItem>
  enqueueMany(
    purchases: readonly SubKitIapPurchase[],
    binding: PurchaseQueueBinding,
    options?: { reverifyFinished?: boolean },
  ): Promise<PurchaseQueueItem[]>
  /** Persist the durable reconcile id once a 202 is received (crash-safe resume), or clear it (null) when the job is no longer pollable (404). */
  attachReconcileId(id: string, reconcileId: string | null): Promise<void>
  listPending(binding: PurchaseQueueBinding): Promise<PurchaseQueueItem[]>
  markFailed(id: string, error: string): Promise<void>
  markFinished(id: string, options?: MarkFinishedOptions): Promise<void>
  markRejected(id: string, error: string): Promise<void>
  markVerified(id: string): Promise<void>
  /** Return finished purchases with a retained token to the queue for reverification without finishing them again. */
  requeueRetainedPurchases?(binding: PurchaseQueueBinding): Promise<void>
}

const MAX_QUEUE_ATTEMPTS = 3
const PURCHASE_TOKEN_RETENTION_MS = 7 * 24 * 60 * 60 * 1000

export function buildPurchaseQueueItem(
  purchase: SubKitIapPurchase,
  existing: PurchaseQueueItem | undefined,
  binding: PurchaseQueueBinding,
  timestamp: number,
  options: { reverifyFinished?: boolean } = {},
): PurchaseQueueItem {
  const restoringFinished = options.reverifyFinished === true && existing?.status === 'finished'
  const previous = restoringFinished ? undefined : existing
  return {
    alreadyFinished: restoringFinished || previous?.alreadyFinished === true,
    anonymousId: undefined,
    attempts: previous?.status === 'failed' ? 0 : (previous?.attempts ?? 0),
    createdAt: previous?.createdAt ?? timestamp,
    environment: purchase.environment,
    id: createPurchaseQueueId(purchase),
    identityGeneration: previous?.identityGeneration ?? binding.identityGeneration,
    installationId: previous?.installationId ?? binding.installationId,
    lastError: previous?.lastError,
    linkedPurchaseToken: purchase.linkedPurchaseToken,
    orderId: purchase.orderId,
    originalTransactionId: purchase.originalTransactionId,
    ownershipType: purchase.ownershipType,
    platform: purchase.store === 'apple_app_store' ? 'ios' : 'android',
    productId: purchase.productId,
    purchaseTime: purchase.transactionDate,
    purchaseToken: purchase.purchaseToken,
    purchaseTokenRetainedUntil: existing?.purchaseTokenRetainedUntil,
    quantity: purchase.quantity,
    rawPurchase: purchase.raw,
    receipt: purchase.receipt,
    reconcileId: previous?.reconcileId,
    status: previous?.status === 'finished' ? 'finished' : 'pending',
    store: purchase.store,
    transactionId: purchase.transactionId,
    updatedAt: timestamp,
    userId: resolvePurchaseQueueUserId(previous, binding.appUserId),
  }
}

export function createMemoryPurchaseQueueStore(
  now: () => number = () => Date.now(),
): PurchaseQueueStore {
  const items = new Map<string, PurchaseQueueItem>()

  function upsert(
    purchase: SubKitIapPurchase,
    binding: PurchaseQueueBinding,
    timestamp: number,
  ): PurchaseQueueItem {
    const id = createPurchaseQueueId(purchase)
    const next = buildPurchaseQueueItem(purchase, items.get(id), binding, timestamp)
    items.set(id, next)
    return next
  }

  return {
    async enqueue(purchase, binding) {
      return upsert(purchase, binding, now())
    },
    async enqueueMany(purchases, binding, options) {
      const timestamp = now()
      return purchases.map((purchase) => {
        const id = createPurchaseQueueId(purchase)
        const next = buildPurchaseQueueItem(purchase, items.get(id), binding, timestamp, options)
        items.set(id, next)
        return next
      })
    },
    async listPending(binding) {
      const normalizedAppUserId = normalizeQueueAppUserId(binding.appUserId)
      return [...items.values()].filter(
        (item) =>
          isDrainedQueueStatus(item) &&
          purchaseQueueItemMatchesBinding(item, { ...binding, appUserId: normalizedAppUserId }),
      )
    },
    async markFailed(id, error) {
      const item = items.get(id)
      if (item == null) return
      const attempts = item.attempts + 1
      items.set(id, {
        ...item,
        attempts,
        lastError: error,
        status: attempts >= MAX_QUEUE_ATTEMPTS ? 'failed' : 'finish_failed',
        updatedAt: now(),
      })
    },
    async markFinished(id, options) {
      const item = items.get(id)
      if (item == null) return
      items.set(id, finishPurchaseQueueItem(item, now(), options))
    },
    async markRejected(id, error) {
      const item = items.get(id)
      if (item == null) return
      items.set(
        id,
        stripSensitiveFinishedFields({
          ...item,
          attempts: item.attempts + 1,
          lastError: error,
          status: 'failed',
          updatedAt: now(),
        }),
      )
    },
    async markVerified(id) {
      const item = items.get(id)
      if (item == null) return
      items.set(id, { ...item, status: 'verified', updatedAt: now() })
    },
    async attachReconcileId(id, reconcileId) {
      const item = items.get(id)
      if (item == null) return
      items.set(id, { ...item, reconcileId, updatedAt: now() })
    },
    async requeueRetainedPurchases(binding) {
      const timestamp = now()
      for (const item of items.values()) {
        items.set(item.id, requeueRetainedPurchaseQueueItem(item, binding, timestamp))
      }
    },
  }
}

export function finishPurchaseQueueItem(
  item: PurchaseQueueItem,
  timestamp: number,
  options: MarkFinishedOptions = {},
): PurchaseQueueItem {
  const finished: PurchaseQueueItem = { ...item, status: 'finished', updatedAt: timestamp }
  const retainedUntil = item.purchaseTokenRetainedUntil ?? timestamp + PURCHASE_TOKEN_RETENTION_MS
  if (
    options.retainPurchaseToken !== true ||
    item.purchaseToken == null ||
    retainedUntil <= timestamp
  ) {
    return stripSensitiveFinishedFields(finished)
  }
  return {
    ...finished,
    purchaseTokenRetainedUntil: retainedUntil,
    rawPurchase: undefined,
    receipt: undefined,
  }
}

export function requeueRetainedPurchaseQueueItem(
  item: PurchaseQueueItem,
  binding: PurchaseQueueBinding,
  timestamp: number,
): PurchaseQueueItem {
  if (item.status !== 'finished' || item.purchaseTokenRetainedUntil == null) return item
  if (item.purchaseTokenRetainedUntil <= timestamp) {
    return stripSensitiveFinishedFields({ ...item, updatedAt: timestamp })
  }
  if (
    item.installationId !== binding.installationId ||
    !purchaseQueueItemMatchesAppUser(item, binding.appUserId)
  ) {
    return item
  }
  return {
    ...item,
    alreadyFinished: true,
    attempts: 0,
    identityGeneration: binding.identityGeneration,
    lastError: undefined,
    reconcileId: undefined,
    status: 'pending',
    updatedAt: timestamp,
  }
}

export function resolvePurchaseQueueUserId(
  existing: PurchaseQueueItem | undefined,
  appUserId: string | undefined,
): string | undefined {
  const existingUserId = normalizeQueueAppUserId(existing?.userId)
  if (existingUserId != null) return existingUserId
  return normalizeQueueAppUserId(appUserId)
}

export function purchaseQueueItemMatchesBinding(
  item: PurchaseQueueItem,
  binding: PurchaseQueueBinding,
): boolean {
  const normalizedAppUserId = normalizeQueueAppUserId(binding.appUserId)
  const itemUserId = normalizeQueueAppUserId(item.userId)
  return (
    itemUserId === normalizedAppUserId &&
    item.identityGeneration === binding.identityGeneration &&
    item.installationId === binding.installationId
  )
}

export function purchaseQueueItemMatchesAppUser(
  item: PurchaseQueueItem,
  appUserId: string | undefined,
): boolean {
  const itemUserId = normalizeQueueAppUserId(item.userId)
  return itemUserId === normalizeQueueAppUserId(appUserId)
}

function normalizeQueueAppUserId(appUserId: string | undefined): string | undefined {
  if (appUserId == null) return undefined
  const trimmed = appUserId.trim()
  return trimmed === '' ? undefined : trimmed
}

function isDrainedQueueStatus(item: PurchaseQueueItem): boolean {
  return (
    item.status !== 'finished' && item.status !== 'failed' && item.attempts < MAX_QUEUE_ATTEMPTS
  )
}

export function stripSensitiveFinishedFields(item: PurchaseQueueItem): PurchaseQueueItem {
  return {
    ...item,
    purchaseToken: undefined,
    purchaseTokenRetainedUntil: undefined,
    rawPurchase: undefined,
    receipt: undefined,
  }
}

export { createPurchaseQueueId }
