---
'@piparotech/subkit-core': minor
'@piparotech/subkit-node': minor
---

Add flexible subscriptions (item packages with a base fee, per-unit items, add-ons and one-time items).

- Core exports the item package contracts and the contracts of the quote, checkout, state, quantity and plan change, change cancel, discount, cancel, cancel preview and resume routes. `serverDirectSubscriptionRefSchema` describes the subscription reference, `serverDirectSubscriptionRefusalReasonSchema` lists the `details.reason` values of a `409 invalid_request`, and `promotionRejectionSchema` lists the `details.promotionRejection` values of a refused promotion code.
- `checkout.getOffering({ includeItemPackages: true })` returns item packages next to the price packages. Without the flag the request and the answer are unchanged. `isDirectCheckoutItemPackage(checkoutPackage)` tells an item package from a price package.
- The new `subscriptions` client quotes an order, opens its checkout for an individual or an organization, reads the paid state, previews, requests and cancels a change, adds a discount to a running subscription, and previews, declares and withdraws a cancellation. The `checkoutIntentId` of the checkout is the `subscriptionRef` of all later calls. `cancelChange` can answer with the `changeId` of a restored change instead of the requested one.
- `subscriptions.createCheckout` accepts an optional `appReference` (1 to 64 characters, trimmed) for the individual and the organization buyer. `cancel`, `previewCancel` and `resume` trim it the same way and find the subscription by it from the first payment. The field needs SubKit 0.34.1 or later: SubKit 0.34.0 refuses it with `400 validation_failed`.
- The client refuses a malformed `subscriptionRef`, a `changeId` longer than 200 characters, an idempotency key outside 8 to 200 characters and an order that names an item key twice before it sends the request. `requestChange` also refuses keys that start with `restore:`.
- `subscriptionRefusalOf(error)` returns the `details.reason` of a `409 invalid_request`, and `promotionRejectionOf(error)` the `details.promotionRejection` of a `400 invalid_request` or a `404 not_found`. Both return `null` for any other error.
- `products.updatePlanVersionLifecycle` accepts the optional `confirmRemovedItemKeys` (at most 200 keys, `publish` only) to publish a draft that removes item keys. The returned promise rejects for a key that SubKit does not accept as an item key (`^[a-z][a-z0-9_]{0,63}$`). The idempotency key check stays with SubKit, as before.

Rollout: these calls need SubKit 0.34.0 or later, and `appReference` in `createCheckout` needs SubKit 0.34.1 or later. Deploy the service first. In SubKit 0.34.0 item packages sell in the sandbox only. Capabilities: `direct_billing:read` for the offering, quote, state, change preview and cancel preview, `direct_billing:write` for the other subscription calls, and `catalog:write` for the plan version publish. A client that uses none of them needs no change.
