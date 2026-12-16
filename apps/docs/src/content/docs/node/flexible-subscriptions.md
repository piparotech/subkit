---
title: Flexible subscriptions
description: Quote, buy, change, discount and cancel item packages with a base fee, per-unit items, add-ons and one-time items.
---

An item package has priced items instead of one price: a base fee, per-unit
items, add-ons and one-time items. The `subscriptions` client needs SubKit
0.34.0 or later. In SubKit 0.34.0 item packages sell in the sandbox only.

`checkout.getOffering({ offeringIdentifier, includeItemPackages: true })`
returns item packages (`pricing: 'items'`) next to the price packages. Without
the flag nothing changes. Code against the item `key`, not its position.
`isDirectCheckoutItemPackage` tells the two kinds of package apart:

```ts compile
import { isDirectCheckoutItemPackage } from '@piparotech/subkit-node'

const offering = await subkit.checkout.getOffering({
  offeringIdentifier: 'default',
  includeItemPackages: true,
})
for (const checkoutPackage of offering.packages) {
  if (isDirectCheckoutItemPackage(checkoutPackage)) console.log(checkoutPackage.items.length)
  else console.log(checkoutPackage.amountMicros)
}
```

`checkout.createSession` refuses an item package with
`409 product_unavailable`.

| Method           | Purpose                                         | Key |
| ---------------- | ----------------------------------------------- | --- |
| `quote`          | Price an order                                  | No  |
| `createCheckout` | Open a checkout for a person or an organization | Yes |
| `getState`       | Read status, period and paid item quantities    | No  |
| `previewChange`  | Price a change of the quantities or of the plan | No  |
| `requestChange`  | Request the previewed change                    | Yes |
| `cancelChange`   | Cancel a decrease before it takes effect        | Yes |
| `addDiscount`    | Add a promotion code to a running subscription  | Yes |
| `previewCancel`  | Show when a cancellation would end it           | No  |
| `cancel`         | Cancel the renewal                              | Yes |
| `resume`         | Withdraw a cancellation                         | Yes |

## Quote and buy

`items` is the complete order of 1 to 50 items, inside the `minQuantity` and
`maxQuantity` of each item. Each item key occurs once. SubKit prices it from
the catalog.

```ts compile
const order = {
  offeringIdentifier: 'default',
  packageIdentifier: 'team',
  selectionRevision: 'a'.repeat(64),
  items: [
    { key: 'base', quantity: 1 },
    { key: 'seats', quantity: 6 },
  ],
}
const quote = await subkit.subscriptions.quote({ ...order, buyerCountry: 'DE' })
const checkout = await subkit.subscriptions.createCheckout(
  { ...order, reason: 'Customer chose Team', subjectId: 'subject_123', appReference: 'LIC-123' },
  { idempotencyKey: 'subscription-checkout:subject_123:team' },
)
// Store it: every later call names the subscription with it.
const subscriptionRef = checkout.checkoutIntentId
```

With `firstInvoice.taxCalculated: false` (for example `US`, `CA` or no
provider invoicing) the total has no tax. Do not show it as a gross price. An
optional `promotionCode` adds `discount` to the quote. A quote without
`subjectId` refuses codes with subject rules. The checkout reserves one use of
the code.

An organization buys with `buyer: 'organization'` and a UUID
`purchaseReference` instead of `subjectId`, pays as a guest and is bound with
`associateOrganizationGuestPurchase`. With a `promotionCode` it also needs
`organizationSubjectId`.

An item checkout cannot be resumed, but its form stays payable until
`redirectUrlExpiresAt`. To show the form again, repeat `createCheckout` with the
same key and body: SubKit answers with the same form. To replace an
organization checkout, call `checkout.expireGuestSession` first and open the
new checkout, with a new `purchaseReference` and key, only on
`state: 'expired'`. An individual checkout cannot be expired: open a new one
only after `redirectUrlExpiresAt`.

The optional `appReference` (1 to 64 characters, trimmed) names the purchase
for the cancel calls. The same key with another `appReference` is a conflict.

## Change

```ts compile
const subscriptionRef = 'checkout-intent:original-intent'
const items = [
  { key: 'base', quantity: 1 },
  { key: 'seats', quantity: 8 },
]
const preview = await subkit.subscriptions.previewChange({ subscriptionRef, items })
await subkit.subscriptions.requestChange(
  {
    subscriptionRef,
    items,
    reason: 'Customer added seats',
    prorationDate: preview.prorationDate,
    expectedTotalMicros: preview.amountDue.totalMicros,
  },
  { idempotencyKey: 'subscription-change:original-intent:8-seats' },
)
```

`items` is the complete recurring set. Read `direction`, `effective` and
`effectiveAt` from the preview. An increase applies at once with a prorated
invoice, and a decrease at the next renewal. A higher quantity that does not
raise the total applies at renewal as `decrease`. Raising one item while
lowering another, or adding an item that lowers the total, is `mixed_change`.
A plan change sends `targetPlan` in both calls, and `items` is then the full
order of the target plan.

`requestChange` answers `state: 'requested'`. `getState` shows the old
quantities until SubKit applied the change.

`cancelChange` cancels a decrease only. A `requested` one becomes `canceled`.
A `scheduled` one answers `cancelRequested: true` and becomes `canceled` later,
unless the renewal comes first. The answer can name another `changeId`: SubKit
restored the decrease as a new change and canceled that one.

## Discount, state and cancellation

A subscription has at most one discount. It applies from the next invoice. A
`once` discount blocks increases until its renewal.

`getState` answers `pricing: 'price'` and no items for a single-price
subscription. `items` holds the confirmed recurring items. A pool `capacity`
of `null` means no limit. `paymentGraceUntil` is the end of the grace period
after a failed renewal, or `null`.

`previewCancel`, `cancel` and `resume` find the subscription by its
`appReference`, otherwise they answer `404`. Send your own name for the
purchase, for example a license ID, as `appReference` in `createCheckout`
(SubKit 0.34.1 or later). Without it, the reference exists only after the app
answered a later app event of the subscription with one.
`cancel` answers `mode`, `endsOn` and `refund` (`amount` in the minor unit, or
`null` until known). `mode` is `periodEnd`, `notice`, `immediate`, or
`minimumTerm` when a renewal is cancelled inside its minimum term (SubKit 0.36.0
or later). `resume` answers `nextChargeOn`.

## Refusals and keys

A refusal is `409 invalid_request` with `details.reason`.
`subscriptionRefusalOf(error)` returns it, or `null`:

```ts compile
import { subscriptionRefusalOf } from '@piparotech/subkit-node'

try {
  await subkit.subscriptions.addDiscount(
    { subscriptionRef: 'checkout-intent:a1', promotionCode: 'SPRING', reason: 'Goodwill' },
    { idempotencyKey: 'subscription-discount:a1:spring' },
  )
} catch (error) {
  if (subscriptionRefusalOf(error) !== 'discount_present') throw error
}
```

- `selection_changed`: read the offering again.
- `checkout_expired`: start a new checkout with a new key.
- `preview_stale`: preview again. A preview is valid for 15 minutes.
- `no_change`, `mixed_change`, `change_forbidden`: correct the target.
- `usage_exceeds_capacity`, `pool_in_use`: free used or reserved units first.
- `change_open`, `discount_pending`, `schedule_pending`: retry later.
- `discount_renewal_pending`: increase after the renewal.
- `plan_change_unavailable`, `outside_period`, `not_active`,
  `cancellation_standing`, `too_late`, `not_cancelable`, `discount_present`,
  `schedule_attached`, `no_discount`, `not_running`, `not_cancelled`,
  `cancellation_effective`: read the state again and show it.

A refused promotion code is `400 invalid_request` with
`details.promotionRejection`, read with `promotionRejectionOf(error)`. An unknown
code is `404 not_found`, and the helper returns `invalid`. `409 already_owned`
means the subject already pays for the plan. A `502` on quote or change means
the payment provider failed or disagrees with the catalog. Retry it with backoff;
if it stays, fix the catalog price.

An idempotency key has 8 to 200 characters. `requestChange` refuses the prefix
`restore:`. The `subscriptions` client checks both before the request. Do not
share a key between sandbox and production.

`products.updatePlanVersionLifecycle` takes `confirmRemovedItemKeys`, exactly
the removed item keys (at most 200), to publish a draft. It applies only to
`publish`.
