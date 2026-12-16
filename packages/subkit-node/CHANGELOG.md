# Changelog

## 0.8.0

### Minor Changes

- a25106a: `cancel` and `previewCancel` accept the cancellation mode `minimumTerm`, which SubKit 0.36.0 and later answer for a renewal cancelled inside its minimum term. Earlier SDK versions rejected that answer with a parse error. Code that switches over every `mode` value must handle `minimumTerm`.

### Patch Changes

- Updated dependencies [a25106a]
  - @piparotech/subkit-core@0.10.0

## 0.7.0

### Minor Changes

- 192d98e: Add flexible subscriptions (item packages with a base fee, per-unit items, add-ons and one-time items).

  - Core exports the item package contracts and the contracts of the quote, checkout, state, quantity and plan change, change cancel, discount, cancel, cancel preview and resume routes. `serverDirectSubscriptionRefSchema` describes the subscription reference, `serverDirectSubscriptionRefusalReasonSchema` lists the `details.reason` values of a `409 invalid_request`, and `promotionRejectionSchema` lists the `details.promotionRejection` values of a refused promotion code.
  - `checkout.getOffering({ includeItemPackages: true })` returns item packages next to the price packages. Without the flag the request and the answer are unchanged. `isDirectCheckoutItemPackage(checkoutPackage)` tells an item package from a price package.
  - The new `subscriptions` client quotes an order, opens its checkout for an individual or an organization, reads the paid state, previews, requests and cancels a change, adds a discount to a running subscription, and previews, declares and withdraws a cancellation. The `checkoutIntentId` of the checkout is the `subscriptionRef` of all later calls. `cancelChange` can answer with the `changeId` of a restored change instead of the requested one.
  - `subscriptions.createCheckout` accepts an optional `appReference` (1 to 64 characters, trimmed) for the individual and the organization buyer. `cancel`, `previewCancel` and `resume` trim it the same way and find the subscription by it from the first payment. The field needs SubKit 0.34.1 or later: SubKit 0.34.0 refuses it with `400 validation_failed`.
  - The client refuses a malformed `subscriptionRef`, a `changeId` longer than 200 characters, an idempotency key outside 8 to 200 characters and an order that names an item key twice before it sends the request. `requestChange` also refuses keys that start with `restore:`.
  - `subscriptionRefusalOf(error)` returns the `details.reason` of a `409 invalid_request`, and `promotionRejectionOf(error)` the `details.promotionRejection` of a `400 invalid_request` or a `404 not_found`. Both return `null` for any other error.
  - `products.updatePlanVersionLifecycle` accepts the optional `confirmRemovedItemKeys` (at most 200 keys, `publish` only) to publish a draft that removes item keys. The returned promise rejects for a key that SubKit does not accept as an item key (`^[a-z][a-z0-9_]{0,63}$`). The idempotency key check stays with SubKit, as before.

  Rollout: these calls need SubKit 0.34.0 or later, and `appReference` in `createCheckout` needs SubKit 0.34.1 or later. Deploy the service first. In SubKit 0.34.0 item packages sell in the sandbox only. Capabilities: `direct_billing:read` for the offering, quote, state, change preview and cancel preview, `direct_billing:write` for the other subscription calls, and `catalog:write` for the plan version publish. A client that uses none of them needs no change.

### Patch Changes

- Updated dependencies [192d98e]
  - @piparotech/subkit-core@0.9.0

## 0.6.0

### Minor Changes

- 2c787da: `access.listOrganizationPools` and `invitations.listForOrganization` accept `includeAllEnvironmentSources`. With `true`, a production key also receives the pools and invitations of sources valid in all environments, such as club contracts, and every item carries its source `environment` (`'sandbox'`, `'production'` or `null` for all environments); the response schemas parse this optional item field. Without the option requests and responses are unchanged. New `licenses.listHistory({ sourceId, limit, cursor })` reads a licence's change history newest first with `serverLicenseHistoryResponseSchema`: action, changed object, reason, actor kind, the operator display name the backend sent, and time. Both need SubKit 0.32.0 and `access:read`; the invitation list also needs `invitations:deliver`. Deploy the service first: older services reject the new list parameter with `400` and do not know the history route.

### Patch Changes

- Updated dependencies [2c787da]
  - @piparotech/subkit-core@0.8.0

## 0.5.1

### Patch Changes

- Updated dependencies [c2ad2e3]
  - @piparotech/subkit-core@0.7.0

## 0.5.0

### Minor Changes

- 84355ac: Add typed, recipient-bound invitation codes with configurable formats, reviewed claims, exact-operation recovery, encrypted delivery support, and code rotation. Add paginated reads of an organization licensee's pools (`access.listOrganizationPools`) and managed invitations (`invitations.listForOrganization`), plus optional encrypted recipient display data on issuance. Managed claim rejections are limited to `expired`, `used` and `unavailable` outcomes of fully bound claims; `invitationRejectionOf` reads the same reason from a bound preview's `409` error. Previews name the inviting organization, and invitation list items name the claim allocation and its state. Delivery includes reserved quantity and the immutable issued-format revision. Issuance validates returned quantity, initial version and explicitly requested expiry. Preview requires a pending reservation with finite future expiry. Claim and recovery responses retain the reviewed code version; the client rejects a response for another version. Existing caller-generated reservation tokens remain supported.

  The new `invitations` client requires a service release implementing the managed invitation endpoints. Issuance and rotation require `access:write` plus `invitations:deliver`; delivery requires `invitations:deliver`; preview and claim-status reads require `access:read`; claiming requires `access:write`; format configuration uses `catalog:read` and `catalog:write`; organization pool reads require `access:read`; invitation lists require `access:read` plus `invitations:deliver`. Publishing these SDKs does not enable the service capability. Deploy the matching service before switching consumers. Minimum package and service versions must be recorded when preparing the coordinated release.

### Patch Changes

- Updated dependencies [84355ac]
  - @piparotech/subkit-core@0.6.0

## 0.4.0

### Minor Changes

- 4ce1c4e: Guest checkout accepts an optional `locale` for the checkout language, and the guest status can carry the payer name from checkout. Organization subscription reads can carry the package price and the billing name and address. The new `createOrganizationBillingPortalSession` opens the billing portal for the owner of an organization purchase.

  All new response fields are optional, so this SDK still parses responses from services that do not send them yet. Rollout order: adopt this SDK in every consumer before the service returns the new response fields; send `locale` and call the organization billing portal only after the service that supports them is deployed.

### Patch Changes

- Updated dependencies [4ce1c4e]
  - @piparotech/subkit-core@0.5.0

## 0.3.0

### Minor Changes

- d71de6b: Add checkout.expireGuestSession for safely ending an unpaid Sandbox checkout before changing a selection. Requires a service supporting the guest checkout expire action and direct_billing:write capability. Only the expired result permits a replacement; completed or unavailable results must preserve the original purchase. Publish the SDK first, deploy the matching service capability, then enable replacement flows in consumers.

### Patch Changes

- Updated dependencies [d71de6b]
  - @piparotech/subkit-core@0.4.0

## 0.2.1

### Patch Changes

- Updated dependencies [ef1595f]
  - @piparotech/subkit-core@0.3.0

## 0.2.0

### Minor Changes

- **BREAKING:** Bind personal billing portal actions to the displayed billing account. Read the opaque `accountContext` from billing management discovery and pass that exact context to portal creation. Retain the original idempotency key and context after an uncertain outcome; refresh the displayed account after an authorization conflict rather than replaying the operation for another account. Subscription summaries expose their owned account context independently of effective access.

  **BREAKING:** Guest checkout creation requires the reviewed offering `selectionRevision`. Reservation claims require the exact reviewed reservation identity. Update consumers to retain these values from the corresponding read responses, rather than constructing replacements on retry.

  Add read-only checkout resumption and original-request recovery, reservation preview and recovery, original-operation cancellation, organization purchase contracts, neutral licensee and pool facts, subject filtering and license ordering discovery. These APIs require a service deployment supporting the corresponding capabilities; publish SDKs and upgrade consumers only as part of that coordinated rollout. Existing access credentials do not grant personal billing authority.

  Expo preserves pending purchase and reconciliation outcomes and requires accepted transaction evidence before reporting a successful purchase. Callers must handle pending outcomes without treating them as confirmed access.

### Patch Changes

- Updated dependencies
  - @piparotech/subkit-core@0.2.0

## Unreleased - direct billing contract correction

- Resolve first-slice Individual Billing Account selection server-side from the authenticated active app-user Subject; direct billing requests no longer accept a Billing Account ID, email, or display name.
- Align the Node client with HTTPS redirects, canonical provider-state statuses, and SubKit-owned prefixed intent IDs.

## 0.1.11 - direct billing client surface

- Add `checkout.createSession()` for offering/package-driven hosted direct checkout.
- Add `billing.createPortalSession()` and `billing.getSummary()` with opaque redirects and canonical summary fields.

## 0.1.10 - client repository split

- Release the Node client from the dedicated consumer repository.
- Report the correct SDK version in the default User-Agent header.

## 0.1.9 - published

- Coordinate the Node release with Core `0.1.9` so clean consumers resolve the matching shared Effective Access contracts.
- No new Node client surface is introduced by M17.
