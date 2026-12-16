import assert from 'node:assert/strict'
import test from 'node:test'

import {
  isDirectCheckoutItemPackage,
  promotionRejectionSchema,
  serverDirectCheckoutOfferingRequestSchema,
  serverDirectCheckoutOfferingResponseSchema,
  serverDirectCheckoutOfferingWithItemsResponseSchema,
  serverDirectSubscriptionCancelPreviewRequestSchema,
  serverDirectSubscriptionCancelRequestSchema,
  serverDirectSubscriptionCancelResponseSchema,
  serverDirectSubscriptionChangeCancelResponseSchema,
  serverDirectSubscriptionChangePreviewResponseSchema,
  serverDirectSubscriptionChangeRequestSchema,
  serverDirectSubscriptionCheckoutRequestSchema,
  serverDirectSubscriptionQuoteRequestSchema,
  serverDirectSubscriptionQuoteResponseSchema,
  serverDirectSubscriptionRefSchema,
  serverDirectSubscriptionRefusalReasonSchema,
  serverDirectSubscriptionResumeResponseSchema,
  serverDirectSubscriptionStateResponseSchema,
} from '../dist/index.js'

const revision = 'a'.repeat(64)

const pricePackage = {
  selectionRevision: revision,
  audience: 'individual',
  pools: [],
  entitlements: [],
  identifier: 'monthly',
  label: 'Monthly',
  amountMicros: 5990000,
  currencyCode: 'EUR',
  billingPeriodIso: 'P1M',
}

const itemPackage = {
  identifier: 'team',
  selectionRevision: 'b'.repeat(64),
  label: 'Team',
  pricing: 'items',
  currencyCode: 'EUR',
  billingPeriodIso: 'P1M',
  audience: 'individual',
  entitlements: [{ key: 'smartcoach_access', grantMode: 'while_source_active', durationIso: null }],
  pools: [],
  items: [
    {
      key: 'base',
      kind: 'base',
      label: 'Base',
      required: true,
      minQuantity: 1,
      maxQuantity: 1,
      defaultQuantity: 1,
      increasePolicy: 'forbidden',
      decreasePolicy: 'forbidden',
      poolKey: null,
      unitsPerQuantity: null,
      price: { billingScheme: 'per_unit', unitAmountMicros: 5000000, taxBehavior: 'exclusive' },
    },
    {
      key: 'seats',
      kind: 'per_unit',
      label: 'Seats',
      required: false,
      minQuantity: 1,
      maxQuantity: null,
      defaultQuantity: 1,
      increasePolicy: 'immediate',
      decreasePolicy: 'next_period',
      poolKey: 'seats',
      unitsPerQuantity: 1,
      price: {
        billingScheme: 'tiered',
        tiersMode: 'graduated',
        tiers: [
          { upTo: 10, unitAmountMicros: 4000000, flatAmountMicros: 0 },
          { upTo: null, unitAmountMicros: 3000000, flatAmountMicros: 1000000 },
        ],
        taxBehavior: 'exclusive',
      },
    },
  ],
}

const offering = (packages) => ({ environment: 'sandbox', identifier: 'default', packages })

test('offering request accepts the optional item package flag', () => {
  const request = { appId: 'app', offeringIdentifier: 'default' }
  assert.deepEqual(serverDirectCheckoutOfferingRequestSchema.parse(request), request)
  assert.equal(
    serverDirectCheckoutOfferingRequestSchema.parse({ ...request, includeItemPackages: true })
      .includeItemPackages,
    true,
  )
  assert.equal(
    serverDirectCheckoutOfferingRequestSchema.safeParse({ ...request, includeItemPackages: 'yes' })
      .success,
    false,
  )
})

test('the legacy offering contract still rejects item packages', () => {
  assert.equal(
    serverDirectCheckoutOfferingResponseSchema.safeParse(offering([pricePackage])).success,
    true,
  )
  assert.equal(
    serverDirectCheckoutOfferingResponseSchema.safeParse(offering([pricePackage, itemPackage]))
      .success,
    false,
  )
})

test('the item offering contract parses price and item packages side by side', () => {
  const payload = offering([pricePackage, itemPackage])
  assert.deepEqual(serverDirectCheckoutOfferingWithItemsResponseSchema.parse(payload), payload)
  const parse = (change) =>
    serverDirectCheckoutOfferingWithItemsResponseSchema.safeParse(
      offering([{ ...itemPackage, ...change }]),
    ).success
  assert.equal(parse({ items: [] }), false)
  assert.equal(parse({ items: [itemPackage.items[0], itemPackage.items[0]] }), false)
  assert.equal(parse({ amountMicros: 1 }), false)
  assert.equal(parse({ pricing: 'price' }), false)
  assert.equal(
    parse({ items: [{ ...itemPackage.items[0], price: { billingScheme: 'flat' } }] }),
    false,
  )
  assert.equal(
    serverDirectCheckoutOfferingWithItemsResponseSchema.safeParse(
      offering([itemPackage, { ...pricePackage, identifier: 'team' }]),
    ).success,
    false,
  )
})

test('the item package guard tells item packages from price packages', () => {
  const { packages } = serverDirectCheckoutOfferingWithItemsResponseSchema.parse(
    offering([pricePackage, itemPackage]),
  )
  assert.deepEqual(packages.map(isDirectCheckoutItemPackage), [false, true])
})

test('order requests bound items and quantities', () => {
  const quote = {
    appId: 'app',
    offeringIdentifier: 'default',
    packageIdentifier: 'team',
    selectionRevision: revision,
    buyerCountry: 'DE',
    items: [{ key: 'base', quantity: 1 }],
  }
  const parse = (change) =>
    serverDirectSubscriptionQuoteRequestSchema.safeParse({ ...quote, ...change }).success
  assert.equal(parse({}), true)
  assert.equal(parse({ promotionCode: 'SPRING', subjectId: 'user-1' }), true)
  assert.equal(parse({ items: [] }), false)
  assert.equal(parse({ items: [{ key: 'base', quantity: 0 }] }), false)
  assert.equal(parse({ items: [{ key: 'base', quantity: 2_147_483_648 }] }), false)
  assert.equal(
    parse({ items: Array.from({ length: 51 }, (_, index) => ({ key: `k${index}`, quantity: 1 })) }),
    false,
  )
  assert.equal(
    parse({
      items: [
        { key: 'seats', quantity: 4 },
        { key: 'seats', quantity: 6 },
      ],
    }),
    false,
  )
  assert.equal(parse({ buyerCountry: 'de' }), false)
  assert.equal(parse({ amountMicros: 1 }), false)
})

test('checkout request tells the individual and the organization shape apart', () => {
  const base = {
    appId: 'app',
    offeringIdentifier: 'default',
    packageIdentifier: 'team',
    reason: 'Customer chose Team',
    selectionRevision: revision,
    items: [{ key: 'base', quantity: 1 }],
  }
  const organization = {
    ...base,
    buyer: 'organization',
    purchaseReference: '6f1c0e7a-2d4b-4c8e-9a31-5b7d2e8f0a14',
  }
  const parse = (value) => serverDirectSubscriptionCheckoutRequestSchema.safeParse(value).success
  assert.equal(parse({ ...base, subjectId: 'user-1' }), true)
  assert.equal(parse({ ...base, subjectId: 'user-1', buyer: 'organization' }), false)
  assert.equal(parse(organization), true)
  assert.equal(parse({ ...organization, organizationSubjectId: 'org-1' }), false)
  assert.equal(
    parse({ ...organization, organizationSubjectId: 'org-1', promotionCode: 'CLUB' }),
    true,
  )
  assert.equal(parse({ ...organization, purchaseReference: 'not-a-uuid' }), false)
})

test('quote, state and change answers parse the published service shapes', () => {
  const quote = {
    environment: 'sandbox',
    packageIdentifier: 'team',
    selectionRevision: revision,
    currencyCode: 'EUR',
    billingPeriodIso: 'P1M',
    lines: [{ key: 'base', kind: 'base', quantity: 1, amountMicros: 5000000, recurring: true }],
    recurring: { subtotalMicros: 5000000 },
    firstInvoice: {
      subtotalMicros: 5000000,
      taxMicros: 950000,
      totalMicros: 5950000,
      taxCalculated: true,
    },
  }
  assert.deepEqual(serverDirectSubscriptionQuoteResponseSchema.parse(quote), quote)
  assert.equal(
    serverDirectSubscriptionQuoteResponseSchema.safeParse({ ...quote, customerId: 'x' }).success,
    false,
  )

  const state = {
    environment: 'sandbox',
    subscriptionRef: 'checkout-intent:1',
    pricing: 'items',
    planVersion: { packageIdentifier: 'team', billingPeriodIso: 'P1M' },
    status: 'active',
    financialState: 'normal',
    currentPeriodStart: '2026-11-20T10:00:00.000Z',
    currentPeriodEnd: '2026-12-20T10:00:00.000Z',
    cancelAtPeriodEnd: false,
    paymentGraceUntil: null,
    items: [{ key: 'seats', kind: 'per_unit', quantity: 6 }],
    pools: [{ key: 'seats', capacity: 6 }],
  }
  assert.deepEqual(serverDirectSubscriptionStateResponseSchema.parse(state), state)
  const priced = { ...state, pricing: 'price', items: [], pools: [] }
  assert.equal(serverDirectSubscriptionStateResponseSchema.safeParse(priced).success, true)

  const preview = {
    subscriptionRef: 'checkout-intent:1',
    direction: 'increase',
    effective: 'immediate',
    effectiveAt: null,
    currencyCode: 'EUR',
    items: [{ key: 'seats', fromQuantity: 6, toQuantity: 8 }],
    recurring: { subtotalMicros: 37000000 },
    amountDue: { subtotalMicros: 4000000, taxMicros: 760000, totalMicros: 4760000 },
    prorationDate: 1763640000,
    planChange: { toPackageIdentifier: 'club', oneTime: { subtotalMicros: 0 } },
  }
  assert.deepEqual(serverDirectSubscriptionChangePreviewResponseSchema.parse(preview), preview)
  assert.equal(
    serverDirectSubscriptionChangeCancelResponseSchema.safeParse({
      subscriptionRef: 'checkout-intent:1',
      changeId: 'dsc_1',
      state: 'paused',
      cancelRequested: true,
    }).success,
    false,
  )
})

test('a decrease request carries no proration date and a zero total', () => {
  const request = {
    appId: 'app',
    items: [{ key: 'seats', quantity: 4 }],
    reason: 'Fewer seats',
    prorationDate: null,
    expectedTotalMicros: 0,
  }
  assert.deepEqual(serverDirectSubscriptionChangeRequestSchema.parse(request), request)
  assert.equal(
    serverDirectSubscriptionChangeRequestSchema.safeParse({ ...request, reason: ' ' }).success,
    false,
  )
})

test('subscription references follow the checkout intent form of the service', () => {
  for (const ref of ['checkout-intent:6f1c', 'checkout-intent:a_b-c']) {
    assert.equal(serverDirectSubscriptionRefSchema.safeParse(ref).success, true)
  }
  for (const ref of ['checkout-intent:', 'checkout-intent:Abc', 'checkout-intent:-a', 'sub_1']) {
    assert.equal(serverDirectSubscriptionRefSchema.safeParse(ref).success, false)
  }
  assert.equal(
    serverDirectSubscriptionRefSchema.safeParse(`checkout-intent:${'a'.repeat(129)}`).success,
    false,
  )
})

test('refusal reasons and promotion rejections are closed lists', () => {
  assert.equal(serverDirectSubscriptionRefusalReasonSchema.safeParse('preview_stale').success, true)
  assert.equal(serverDirectSubscriptionRefusalReasonSchema.safeParse('not_running').success, true)
  assert.equal(serverDirectSubscriptionRefusalReasonSchema.safeParse('currency').success, false)
  assert.equal(promotionRejectionSchema.safeParse('ineligible').success, true)
})

test('cancel and resume answers parse the service shapes', () => {
  const cancelled = {
    subscriptionRef: 'checkout-intent:1',
    cancelledAt: '2026-12-01T10:00:00.000Z',
    endsOn: '2026-12-20',
    mode: 'periodEnd',
    refund: null,
  }
  assert.deepEqual(serverDirectSubscriptionCancelResponseSchema.parse(cancelled), cancelled)
  // SubKit 0.36.0 answers `minimumTerm` for a cancellation inside the minimum term of a renewal.
  const withinTerm = { ...cancelled, mode: 'minimumTerm' }
  assert.deepEqual(serverDirectSubscriptionCancelResponseSchema.parse(withinTerm), withinTerm)
  assert.equal(
    serverDirectSubscriptionCancelResponseSchema.safeParse({ ...cancelled, mode: 'other' }).success,
    false,
  )
  assert.equal(
    serverDirectSubscriptionCancelResponseSchema.safeParse({
      ...cancelled,
      refund: { amount: 0, currency: 'EUR', on: '2026-12-20' },
    }).success,
    false,
  )
  const resumed = { subscriptionRef: 'checkout-intent:1', autoRenew: true, nextChargeOn: null }
  assert.deepEqual(serverDirectSubscriptionResumeResponseSchema.parse(resumed), resumed)
  assert.equal(
    serverDirectSubscriptionCancelPreviewRequestSchema.safeParse({
      appId: 'app',
      appReference: 'user-1',
      reason: 'not part of a preview',
    }).success,
    false,
  )
})

test('cancel requests trim the app reference as checkout does', () => {
  assert.deepEqual(
    serverDirectSubscriptionCancelPreviewRequestSchema.parse({
      appId: 'app',
      appReference: ' LIC-1 ',
    }),
    { appId: 'app', appReference: 'LIC-1' },
  )
  assert.equal(
    serverDirectSubscriptionCancelRequestSchema.parse({
      appId: 'app',
      appReference: ' LIC-1 ',
      reason: 'Customer canceled',
    }).appReference,
    'LIC-1',
  )
  for (const appReference of ['   ', 'x'.repeat(65)]) {
    assert.equal(
      serverDirectSubscriptionCancelRequestSchema.safeParse({
        appId: 'app',
        appReference,
        reason: 'Customer canceled',
      }).success,
      false,
    )
  }
})

test('checkout requests take an optional trimmed app reference', () => {
  const request = {
    appId: 'app',
    items: [{ key: 'base', quantity: 1 }],
    offeringIdentifier: 'default',
    packageIdentifier: 'team',
    reason: 'Customer chose Team',
    selectionRevision: revision,
    subjectId: 'user-1',
  }
  assert.deepEqual(serverDirectSubscriptionCheckoutRequestSchema.parse(request), request)
  assert.equal(
    serverDirectSubscriptionCheckoutRequestSchema.parse({ ...request, appReference: ' LIC-1 ' })
      .appReference,
    'LIC-1',
  )
  for (const appReference of ['   ', 'x'.repeat(65)]) {
    assert.equal(
      serverDirectSubscriptionCheckoutRequestSchema.safeParse({ ...request, appReference }).success,
      false,
    )
  }
})
