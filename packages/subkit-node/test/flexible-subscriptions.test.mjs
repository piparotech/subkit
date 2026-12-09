import assert from 'node:assert/strict'
import test from 'node:test'

import {
  SubKit,
  SubKitApiError,
  promotionRejectionOf,
  subscriptionRefusalOf,
} from '../dist/index.js'

const revision = 'a'.repeat(64)
const subscriptionRef = 'checkout-intent:6f1c'
const encodedRef = encodeURIComponent(subscriptionRef)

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
  selectionRevision: revision,
  label: 'Team',
  pricing: 'items',
  currencyCode: 'EUR',
  billingPeriodIso: 'P1M',
  audience: 'individual',
  entitlements: [],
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
  ],
}

function createClient(respond) {
  const requests = []
  const subkit = new SubKit({
    apiBaseUrl: 'https://subkit.example.invalid',
    appId: 'app',
    secretKey: 'sk_srv_fixture',
    fetch: async (input, init) => {
      const url = new URL(String(input))
      const request = {
        method: init.method,
        path: url.pathname,
        search: url.search,
        body: init.body == null ? undefined : JSON.parse(String(init.body)),
        idempotencyKey: new Headers(init.headers).get('idempotency-key'),
      }
      requests.push(request)
      return Response.json(respond(request))
    },
  })
  return { requests, subkit }
}

test('offering read without the flag keeps the legacy request and contract', async () => {
  const { requests, subkit } = createClient(() => ({
    environment: 'sandbox',
    identifier: 'default',
    packages: [pricePackage, itemPackage],
  }))
  await assert.rejects(subkit.checkout.getOffering({ offeringIdentifier: 'default' }))
  assert.deepEqual(requests[0].body, { appId: 'app', offeringIdentifier: 'default' })
})

test('offering read with the flag sends it and parses item packages', async () => {
  const result = {
    environment: 'sandbox',
    identifier: 'default',
    packages: [pricePackage, itemPackage],
  }
  const { requests, subkit } = createClient(() => result)
  const offering = await subkit.checkout.getOffering({
    offeringIdentifier: 'default',
    includeItemPackages: true,
  })
  assert.deepEqual(offering, result)
  assert.deepEqual(requests[0].body, {
    appId: 'app',
    offeringIdentifier: 'default',
    includeItemPackages: true,
  })
})

test('subscription client sends each route with its body and idempotency key', async () => {
  const change = {
    subscriptionRef,
    changeId: 'dsc_1',
    direction: 'decrease',
    effective: 'next_period',
    effectiveAt: '2026-12-20T10:00:00.000Z',
    state: 'requested',
  }
  const responses = {
    'POST /api/server/direct-subscription-quotes': {
      environment: 'sandbox',
      packageIdentifier: 'team',
      selectionRevision: revision,
      currencyCode: 'EUR',
      billingPeriodIso: 'P1M',
      lines: [{ key: 'base', kind: 'base', quantity: 1, amountMicros: 5000000, recurring: true }],
      recurring: { subtotalMicros: 5000000 },
      firstInvoice: {
        subtotalMicros: 5000000,
        taxMicros: 0,
        totalMicros: 5000000,
        taxCalculated: false,
      },
    },
    'POST /api/server/direct-subscription-checkouts': {
      checkoutIntentId: 'checkout-intent:1',
      redirectUrl: 'https://checkout.stripe.com/c/pay/cs_test_1',
      redirectUrlExpiresAt: '2026-11-20T12:30:00.000Z',
    },
    [`GET /api/server/direct-subscriptions/${encodedRef}/state`]: {
      environment: 'sandbox',
      subscriptionRef,
      pricing: 'items',
      planVersion: { packageIdentifier: 'team', billingPeriodIso: 'P1M' },
      status: 'active',
      financialState: 'normal',
      currentPeriodStart: '2026-11-20T10:00:00.000Z',
      currentPeriodEnd: '2026-12-20T10:00:00.000Z',
      cancelAtPeriodEnd: false,
      paymentGraceUntil: null,
      items: [{ key: 'base', kind: 'base', quantity: 1 }],
      pools: [],
    },
    [`POST /api/server/direct-subscriptions/${encodedRef}/changes/preview`]: {
      subscriptionRef,
      direction: 'decrease',
      effective: 'next_period',
      effectiveAt: '2026-12-20T10:00:00.000Z',
      currencyCode: 'EUR',
      items: [{ key: 'seats', fromQuantity: 6, toQuantity: 4 }],
      recurring: { subtotalMicros: 21000000 },
      amountDue: { subtotalMicros: 0, taxMicros: 0, totalMicros: 0 },
      prorationDate: null,
    },
    [`POST /api/server/direct-subscriptions/${encodedRef}/changes`]: change,
    [`POST /api/server/direct-subscriptions/${encodedRef}/changes/dsc_1/cancel`]: {
      subscriptionRef,
      changeId: 'dsc_1',
      state: 'canceled',
      cancelRequested: false,
    },
    [`POST /api/server/direct-subscriptions/${encodedRef}/discount`]: {
      subscriptionRef,
      discount: {
        kind: 'percentage_discount',
        percentageBasisPoints: 2000,
        amountMicros: null,
        duration: 'once',
        durationInMonths: null,
      },
    },
  }
  const { requests, subkit } = createClient(({ method, path }) => responses[`${method} ${path}`])
  const order = {
    offeringIdentifier: 'default',
    packageIdentifier: 'team',
    selectionRevision: revision,
    items: [{ key: 'base', quantity: 1 }],
  }

  await subkit.subscriptions.quote({ ...order, buyerCountry: 'DE' })
  await subkit.subscriptions.createCheckout(
    { ...order, subjectId: 'user-1', reason: 'Customer chose Team' },
    { idempotencyKey: 'checkout-1' },
  )
  await subkit.subscriptions.getState({ subscriptionRef })
  const preview = await subkit.subscriptions.previewChange({
    subscriptionRef,
    items: [{ key: 'seats', quantity: 4 }],
  })
  await subkit.subscriptions.requestChange(
    {
      subscriptionRef,
      items: [{ key: 'seats', quantity: 4 }],
      reason: 'Fewer seats',
      prorationDate: preview.prorationDate,
      expectedTotalMicros: preview.amountDue.totalMicros,
    },
    { idempotencyKey: 'change-1' },
  )
  await subkit.subscriptions.cancelChange(
    { subscriptionRef, changeId: 'dsc_1', reason: 'Kept the seats' },
    { idempotencyKey: 'cancel-1' },
  )
  await subkit.subscriptions.addDiscount(
    { subscriptionRef, promotionCode: 'SPRING', reason: 'Goodwill' },
    { idempotencyKey: 'discount-1' },
  )

  assert.deepEqual(
    requests.map(({ method, path, search, idempotencyKey }) => [
      method,
      path,
      search,
      idempotencyKey,
    ]),
    [
      ['POST', '/api/server/direct-subscription-quotes', '', null],
      ['POST', '/api/server/direct-subscription-checkouts', '', 'checkout-1'],
      ['GET', `/api/server/direct-subscriptions/${encodedRef}/state`, '?appId=app', null],
      ['POST', `/api/server/direct-subscriptions/${encodedRef}/changes/preview`, '', null],
      ['POST', `/api/server/direct-subscriptions/${encodedRef}/changes`, '', 'change-1'],
      [
        'POST',
        `/api/server/direct-subscriptions/${encodedRef}/changes/dsc_1/cancel`,
        '',
        'cancel-1',
      ],
      ['POST', `/api/server/direct-subscriptions/${encodedRef}/discount`, '', 'discount-1'],
    ],
  )
  assert.equal(requests[2].body, undefined)
  assert.deepEqual(requests[3].body, { appId: 'app', items: [{ key: 'seats', quantity: 4 }] })
  assert.deepEqual(requests[4].body, {
    appId: 'app',
    items: [{ key: 'seats', quantity: 4 }],
    reason: 'Fewer seats',
    prorationDate: null,
    expectedTotalMicros: 0,
  })
  assert.deepEqual(requests[5].body, { appId: 'app', reason: 'Kept the seats' })
  assert.deepEqual(requests[6].body, { appId: 'app', promotionCode: 'SPRING', reason: 'Goodwill' })
})

test('organization checkout sends the guest shape', async () => {
  const { requests, subkit } = createClient(() => ({
    checkoutIntentId: 'checkout-intent:2',
    redirectUrl: 'https://checkout.stripe.com/c/pay/cs_test_2',
    redirectUrlExpiresAt: '2026-11-20T12:30:00.000Z',
  }))
  const order = {
    buyer: 'organization',
    purchaseReference: '6f1c0e7a-2d4b-4c8e-9a31-5b7d2e8f0a14',
    offeringIdentifier: 'default',
    packageIdentifier: 'club',
    selectionRevision: revision,
    reason: 'Club chose Team',
    items: [{ key: 'base', quantity: 1 }],
  }
  await subkit.subscriptions.createCheckout(order, { idempotencyKey: 'org-checkout-1' })
  assert.deepEqual(requests[0].body, { ...order, appId: 'app' })
  assert.throws(() =>
    subkit.subscriptions.createCheckout(
      { ...order, organizationSubjectId: 'org-1' },
      { idempotencyKey: 'org-checkout-2' },
    ),
  )
  assert.equal(requests.length, 1)
})

test('change cancel accepts the restored change and rejects another subscription', async () => {
  let answer
  const { requests, subkit } = createClient(() => answer)
  const cancel = (idempotencyKey) =>
    subkit.subscriptions.cancelChange(
      { subscriptionRef, changeId: 'dsc_1', reason: 'Kept the seats' },
      { idempotencyKey },
    )

  answer = {
    subscriptionRef: 'checkout-intent:other',
    changeId: 'dsc_1',
    state: 'canceled',
    cancelRequested: false,
  }
  await assert.rejects(cancel('cancel-1'))

  answer = { subscriptionRef, changeId: 'dsc_2', state: 'canceled', cancelRequested: false }
  assert.deepEqual(await cancel('cancel-2'), answer)

  answer = { subscriptionRef, changeId: 'dsc_1', state: 'scheduled', cancelRequested: true }
  assert.deepEqual(await cancel('cancel-3'), answer)
  for (const changeId of [' ', 'x'.repeat(201)]) {
    assert.throws(() =>
      subkit.subscriptions.cancelChange(
        { subscriptionRef, changeId, reason: 'Kept the seats' },
        { idempotencyKey: 'cancel-4' },
      ),
    )
  }
  assert.equal(requests.length, 3)
})

test('subscription client refuses a malformed reference, idempotency key or order before the request', () => {
  const { requests, subkit } = createClient(() => ({}))
  for (const ref of [' ', 'sub_1', 'checkout-intent:', 'checkout-intent:Upper']) {
    assert.throws(() => subkit.subscriptions.getState({ subscriptionRef: ref }))
  }
  const change = {
    subscriptionRef,
    items: [{ key: 'seats', quantity: 4 }],
    reason: 'Fewer seats',
    prorationDate: null,
    expectedTotalMicros: 0,
  }
  assert.throws(() => subkit.subscriptions.requestChange(change, { idempotencyKey: 'short' }))
  assert.throws(() =>
    subkit.subscriptions.requestChange(change, { idempotencyKey: 'restore:change-1' }),
  )
  assert.throws(() =>
    subkit.subscriptions.requestChange(change, { idempotencyKey: '  restore:change-1' }),
  )
  assert.throws(() =>
    subkit.subscriptions.addDiscount(
      { subscriptionRef, promotionCode: 'SPRING', reason: 'Goodwill' },
      { idempotencyKey: 'x'.repeat(201) },
    ),
  )
  assert.throws(() =>
    subkit.subscriptions.cancelChange(
      { subscriptionRef, changeId: ' ', reason: 'Kept the seats' },
      { idempotencyKey: 'cancel-1' },
    ),
  )
  const duplicateItems = [
    { key: 'seats', quantity: 4 },
    { key: 'seats', quantity: 6 },
  ]
  assert.throws(() =>
    subkit.subscriptions.quote({
      offeringIdentifier: 'default',
      packageIdentifier: 'team',
      selectionRevision: revision,
      buyerCountry: 'DE',
      items: duplicateItems,
    }),
  )
  assert.throws(() =>
    subkit.subscriptions.previewChange({ subscriptionRef, items: duplicateItems }),
  )
  assert.throws(() =>
    subkit.subscriptions.requestChange(
      { ...change, items: duplicateItems },
      { idempotencyKey: 'change-1' },
    ),
  )
  assert.equal(requests.length, 0)
})

test('cancel, cancel preview and resume send the app reference and check the answer', async () => {
  const outcome = {
    subscriptionRef,
    endsOn: '2026-12-20',
    mode: 'notice',
    refund: { amount: 1250, currency: 'EUR', on: '2026-12-20' },
  }
  const responses = {
    [`POST /api/server/direct-subscriptions/${encodedRef}/cancel/preview`]: outcome,
    [`POST /api/server/direct-subscriptions/${encodedRef}/cancel`]: {
      ...outcome,
      cancelledAt: '2026-12-01T10:00:00.000Z',
    },
    [`POST /api/server/direct-subscriptions/${encodedRef}/resume`]: {
      subscriptionRef,
      autoRenew: true,
      nextChargeOn: '2026-12-20',
    },
  }
  const { requests, subkit } = createClient(({ method, path }) => responses[`${method} ${path}`])

  assert.deepEqual(
    await subkit.subscriptions.previewCancel({ subscriptionRef, appReference: 'user-1' }),
    outcome,
  )
  const cancelled = await subkit.subscriptions.cancel(
    { subscriptionRef, appReference: 'user-1', reason: 'Customer canceled' },
    { idempotencyKey: 'subscription-cancel-1' },
  )
  assert.equal(cancelled.mode, 'notice')
  const resumed = await subkit.subscriptions.resume(
    { subscriptionRef, appReference: 'user-1', reason: 'Customer stayed' },
    { idempotencyKey: 'subscription-resume-1' },
  )
  assert.equal(resumed.autoRenew, true)

  assert.deepEqual(
    requests.map(({ path, idempotencyKey, body }) => [path, idempotencyKey, body]),
    [
      [
        `/api/server/direct-subscriptions/${encodedRef}/cancel/preview`,
        null,
        { appId: 'app', appReference: 'user-1' },
      ],
      [
        `/api/server/direct-subscriptions/${encodedRef}/cancel`,
        'subscription-cancel-1',
        { appId: 'app', appReference: 'user-1', reason: 'Customer canceled' },
      ],
      [
        `/api/server/direct-subscriptions/${encodedRef}/resume`,
        'subscription-resume-1',
        { appId: 'app', appReference: 'user-1', reason: 'Customer stayed' },
      ],
    ],
  )
  responses[`POST /api/server/direct-subscriptions/${encodedRef}/resume`] = {
    subscriptionRef: 'checkout-intent:other',
    autoRenew: true,
    nextChargeOn: null,
  }
  await assert.rejects(
    subkit.subscriptions.resume(
      { subscriptionRef, appReference: 'user-1', reason: 'Customer stayed' },
      { idempotencyKey: 'subscription-resume-2' },
    ),
  )
})

test('cancel, cancel preview and resume trim the app reference as checkout does', async () => {
  const outcome = { subscriptionRef, endsOn: '2026-12-20', mode: 'notice', refund: null }
  const responses = {
    [`POST /api/server/direct-subscriptions/${encodedRef}/cancel/preview`]: outcome,
    [`POST /api/server/direct-subscriptions/${encodedRef}/cancel`]: {
      ...outcome,
      cancelledAt: '2026-12-01T10:00:00.000Z',
    },
    [`POST /api/server/direct-subscriptions/${encodedRef}/resume`]: {
      subscriptionRef,
      autoRenew: true,
      nextChargeOn: null,
    },
  }
  const { requests, subkit } = createClient(({ method, path }) => responses[`${method} ${path}`])
  await subkit.subscriptions.previewCancel({ subscriptionRef, appReference: ' LIC-1 ' })
  await subkit.subscriptions.cancel(
    { subscriptionRef, appReference: ' LIC-1 ', reason: 'Customer canceled' },
    { idempotencyKey: 'subscription-cancel-trim' },
  )
  await subkit.subscriptions.resume(
    { subscriptionRef, appReference: ' LIC-1 ', reason: 'Customer stayed' },
    { idempotencyKey: 'subscription-resume-trim' },
  )
  assert.deepEqual(
    requests.map(({ body }) => body.appReference),
    ['LIC-1', 'LIC-1', 'LIC-1'],
  )
  for (const appReference of ['   ', 'x'.repeat(65)]) {
    assert.throws(() => subkit.subscriptions.previewCancel({ subscriptionRef, appReference }))
  }
  assert.equal(requests.length, 3)
})

test('refusal helpers read typed reasons and ignore everything else', async () => {
  let status
  let body
  const subkit = new SubKit({
    apiBaseUrl: 'https://subkit.example.invalid',
    appId: 'app',
    secretKey: 'sk_srv_fixture',
    fetch: async () => Response.json(body, { status }),
  })
  const failure = () =>
    subkit.subscriptions
      .addDiscount(
        { subscriptionRef, promotionCode: 'SPRING', reason: 'Goodwill' },
        { idempotencyKey: 'discount-1' },
      )
      .catch((error) => error)
  const apiError = (code, details) => ({ error: { code, message: 'Refused', details } })

  status = 409
  body = apiError('invalid_request', { reason: 'discount_present' })
  let error = await failure()
  assert.equal(subscriptionRefusalOf(error), 'discount_present')
  assert.equal(promotionRejectionOf(error), null)

  body = apiError('invalid_request', { reason: 'a_future_reason' })
  assert.equal(subscriptionRefusalOf(await failure()), null)

  body = apiError('already_owned')
  assert.equal(subscriptionRefusalOf(await failure()), null)

  status = 400
  body = apiError('invalid_request', { promotionRejection: 'expired' })
  error = await failure()
  assert.equal(promotionRejectionOf(error), 'expired')
  assert.equal(subscriptionRefusalOf(error), null)

  status = 404
  body = apiError('not_found', { promotionRejection: 'invalid' })
  assert.equal(promotionRejectionOf(await failure()), 'invalid')

  status = 409
  body = apiError('already_owned', { reason: 'discount_present', promotionRejection: 'used' })
  error = await failure()
  assert.equal(subscriptionRefusalOf(error), null)
  assert.equal(promotionRejectionOf(error), null)

  status = 400
  body = apiError('validation_failed', { promotionRejection: 'expired' })
  assert.equal(promotionRejectionOf(await failure()), null)

  assert.equal(subscriptionRefusalOf(new Error('boom')), null)
  assert.equal(promotionRejectionOf(undefined), null)
})

test('plan publish forwards the confirmed removed item keys', async () => {
  const { requests, subkit } = createClient(() => ({ planVersionId: 'pv_1', state: 'published' }))
  await subkit.products.updatePlanVersionLifecycle(
    {
      action: 'publish',
      planVersionId: 'pv_1',
      reason: 'Drop add-on',
      confirmRemovedItemKeys: ['addon'],
    },
    { idempotencyKey: 'publish-1' },
  )
  await subkit.products.updatePlanVersionLifecycle(
    { action: 'publish', planVersionId: 'pv_1', reason: 'Publish' },
    { idempotencyKey: 'publish-2' },
  )
  assert.deepEqual(requests[0].body, {
    action: 'publish',
    reason: 'Drop add-on',
    confirmRemovedItemKeys: ['addon'],
  })
  assert.deepEqual(requests[1].body, { action: 'publish', reason: 'Publish' })
  await assert.rejects(
    subkit.products.updatePlanVersionLifecycle(
      { action: 'retire', planVersionId: 'pv_1', reason: 'Retire', confirmRemovedItemKeys: [] },
      { idempotencyKey: 'retire-1' },
    ),
  )
  await assert.rejects(
    subkit.products.updatePlanVersionLifecycle(
      {
        action: 'publish',
        planVersionId: 'pv_1',
        reason: 'Drop add-ons',
        confirmRemovedItemKeys: Array.from({ length: 201 }, (_, index) => `addon_${index}`),
      },
      { idempotencyKey: 'publish-3' },
    ),
  )
  for (const key of ['Seat-1', '', '1seat', 'x'.repeat(65)]) {
    await assert.rejects(
      subkit.products.updatePlanVersionLifecycle(
        { action: 'publish', planVersionId: 'pv_1', reason: 'Drop', confirmRemovedItemKeys: [key] },
        { idempotencyKey: 'publish-4' },
      ),
    )
  }
  assert.equal(requests.length, 2)
})

test('plan publish leaves the idempotency key check to SubKit', async () => {
  const requests = []
  const subkit = new SubKit({
    apiBaseUrl: 'https://subkit.example.invalid',
    appId: 'app',
    secretKey: 'sk_srv_fixture',
    fetch: async (input, init) => {
      requests.push(new Headers(init.headers).get('idempotency-key'))
      return Response.json(
        { error: { code: 'validation_failed', message: 'Invalid Idempotency-Key' } },
        { status: 400 },
      )
    },
  })
  const result = subkit.products.updatePlanVersionLifecycle(
    { action: 'publish', planVersionId: 'pv_1', reason: 'Publish' },
    { idempotencyKey: 'short' },
  )
  assert.ok(result instanceof Promise)
  await assert.rejects(result, (error) => error instanceof SubKitApiError && error.status === 400)
  assert.deepEqual(requests, ['short'])
})

test('checkout sends a trimmed app reference on both buyer shapes', async () => {
  const { requests, subkit } = createClient(() => ({
    checkoutIntentId: 'checkout-intent:3',
    redirectUrl: 'https://checkout.stripe.com/c/pay/cs_test_3',
    redirectUrlExpiresAt: '2026-11-20T12:30:00.000Z',
  }))
  const order = {
    offeringIdentifier: 'default',
    packageIdentifier: 'team',
    selectionRevision: revision,
    reason: 'Customer chose Team',
    items: [{ key: 'base', quantity: 1 }],
  }
  await subkit.subscriptions.createCheckout(
    { ...order, subjectId: 'user-1', appReference: ' LIC-1 ' },
    { idempotencyKey: 'checkout-ref-1' },
  )
  await subkit.subscriptions.createCheckout(
    {
      ...order,
      buyer: 'organization',
      purchaseReference: '6f1c0e7a-2d4b-4c8e-9a31-5b7d2e8f0a14',
      appReference: 'LIC-2',
    },
    { idempotencyKey: 'checkout-ref-2' },
  )
  assert.equal(requests[0].body.appReference, 'LIC-1')
  assert.equal(requests[1].body.appReference, 'LIC-2')
  assert.throws(() =>
    subkit.subscriptions.createCheckout(
      { ...order, subjectId: 'user-1', appReference: 'x'.repeat(65) },
      { idempotencyKey: 'checkout-ref-3' },
    ),
  )
  assert.equal(requests.length, 2)
})
