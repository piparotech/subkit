# Changelog

## 0.1.26

### Patch Changes

- d8d53e7: Recover on Android when Google Play drops the billing service while the app runs. Offerings, restores and purchases now open a new Store connection and try once more. Before, they failed until the app was restarted.

## 0.1.25

### Patch Changes

- 549b64a: `purchasePackage` recovers an open Store purchase when the Store answers `already-owned`. A purchase whose verification was rejected stays unfinished at the Store, so the next purchase attempt failed with `already-owned` and Google Play refunded the purchase after about three days. The SDK now reverifies the open purchase of that product through a manual restore and returns `verified` once SubKit accepts it. A renewed rejection returns `failed` with `purchaseMayHaveCompleted: true`. Without a matching open purchase the Store error stays unchanged. No API change.
- 7b398b2: A consumed Google Play one-time purchase, such as a pass, gives access again after its access context expired. Google Play never returns a consumed purchase from `getAvailablePurchases`, and the purchase queue dropped its token once the purchase was finished, so a restart after the 15-minute session left a verified pass without access. The queue now keeps the token of a finished Google consumable for 7 days and sends it again for reverification when no access context exists or on a manual restore. Other app users, other installations, subscriptions and rejected purchases never re-send a kept token. Custom `PurchaseQueueStore` implementations keep working: `markFinished` gains an optional second argument and `requeueRetainedPurchases` is optional.

## 0.1.24

### Patch Changes

- Updated dependencies [a25106a]
  - @piparotech/subkit-core@0.10.0

## 0.1.23

### Patch Changes

- Updated dependencies [192d98e]
  - @piparotech/subkit-core@0.9.0

## 0.1.22

### Patch Changes

- Updated dependencies [2c787da]
  - @piparotech/subkit-core@0.8.0

## 0.1.21

### Patch Changes

- 4b47e7a: `getOfferings` on iOS now finds the store product of a one-time package that App Store Connect sells as a non-renewing subscription. StoreKit reports those products as `subs`, so the previous `in-app` query left their package without a `storeProduct`, and a paywall that drops unpriced packages hid them. One-time packages on iOS are now queried with the `all` product type. Android keeps the `in-app` query.

  Custom adapters receive the new `SubKitIapProductQueryType` (`'in-app' | 'subs' | 'all'`) in `fetchProducts` and must return matching products of either type for `all`. The bundled expo-iap adapter forwards `all` to expo-iap, which supports it.

- 4dee2e8: A purchase that `purchasePackage` already verified no longer loses its access a moment later. expo-iap reports the same purchase through `purchaseUpdatedListener` too, and its replay ended in an empty reconcile without the signed access context, which overwrote the verified entitlement until the next restore or app start. Purchase events now refresh the existing access context after an empty reconcile, the same way `syncPurchases` already did. Fixes #6.
- Updated dependencies [c2ad2e3]
  - @piparotech/subkit-core@0.7.0

## 0.1.20

### Patch Changes

- Updated dependencies [84355ac]
  - @piparotech/subkit-core@0.6.0

## 0.1.19

### Patch Changes

- 5989a6f: Keep subscriptions with optional catalog trials purchasable at the explicitly configured Google base-plan price when the customer is not trial-eligible. Preserve strict matching for other promotional offers and base plans. No new service API capability or Core version is required; consumers must adopt the published Expo patch.

## 0.1.18

### Patch Changes

- e0cebde: Keep verified Store access when a sync finds no new transactions, and reverify previously finished purchases during restore or after the signed access context expires.

## 0.1.17

### Patch Changes

- 84b9915: Preserve StoreKit's Sandbox and Production environment values so TestFlight purchases are verified against the matching App Store Server API environment.

## 0.1.16

### Patch Changes

- Updated dependencies [4ce1c4e]
  - @piparotech/subkit-core@0.5.0

## 0.1.15

### Patch Changes

- Updated dependencies [d71de6b]
  - @piparotech/subkit-core@0.4.0

## 0.1.14

### Patch Changes

- Updated dependencies [ef1595f]
  - @piparotech/subkit-core@0.3.0

## 0.1.13

### Patch Changes

- **BREAKING:** Bind personal billing portal actions to the displayed billing account. Read the opaque `accountContext` from billing management discovery and pass that exact context to portal creation. Retain the original idempotency key and context after an uncertain outcome; refresh the displayed account after an authorization conflict rather than replaying the operation for another account. Subscription summaries expose their owned account context independently of effective access.

  **BREAKING:** Guest checkout creation requires the reviewed offering `selectionRevision`. Reservation claims require the exact reviewed reservation identity. Update consumers to retain these values from the corresponding read responses, rather than constructing replacements on retry.

  Add read-only checkout resumption and original-request recovery, reservation preview and recovery, original-operation cancellation, organization purchase contracts, neutral licensee and pool facts, subject filtering and license ordering discovery. These APIs require a service deployment supporting the corresponding capabilities; publish SDKs and upgrade consumers only as part of that coordinated rollout. Existing access credentials do not grant personal billing authority.

  Expo preserves pending purchase and reconciliation outcomes and requires accepted transaction evidence before reporting a successful purchase. Callers must handle pending outcomes without treating them as confirmed access.

- Updated dependencies
  - @piparotech/subkit-core@0.2.0

## 0.1.12 - client repository split

- Release the Expo client from the dedicated consumer repository.
- Accept the nullable and forward-compatible React Native AppState surface.

## 0.1.11 - published

- Add `client.getAccess()` and `client.hasAccess()`.
- Add `useSubKitAccess()` and fail-closed `useSubKitHasAccess()`.
- Add imperative Effective Access snapshots, refresh, and subscriptions.
- Separate access decisions from `unconfigured`, `loading`, `offline_unavailable`, and `error` lifecycle states.
- Remove `useSubKitEntitlement()` from the public integration path.
- Normalize network transport failures to the structured retryable `network` error code.
