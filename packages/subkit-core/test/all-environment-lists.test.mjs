import assert from 'node:assert/strict'
import test from 'node:test'

import {
  serverLicenseHistoryRequestSchema,
  serverLicenseHistoryResponseSchema,
  serverOrganizationInvitationListRequestSchema,
  serverOrganizationInvitationListResponseSchema,
  serverOrganizationPoolListRequestSchema,
  serverOrganizationPoolListResponseSchema,
} from '../dist/index.js'

const pool = {
  accessSourceId: 'source',
  poolId: 'pool',
  poolKey: 'club_trainers',
  active: true,
  sourceState: 'active',
  sourceVerificationState: 'verified',
  sourceValidFrom: '2026-09-01T00:00:00.000Z',
  sourceValidUntil: null,
  poolState: 'active',
  poolValidFrom: '2026-09-01T00:00:00.000Z',
  poolValidUntil: null,
  entitlementKeys: ['smartcoach_access'],
  capacity: 7,
  used: 3,
  reserved: 1,
  available: 3,
}
const poolPage = {
  appId: 'app',
  organizationSubjectId: 'club',
  environment: 'production',
  checkedAt: '2026-12-06T00:00:00.000Z',
  items: [pool],
  nextCursor: null,
}
const invitation = {
  reservationId: 'reservation',
  poolId: 'pool',
  accessSourceId: 'source',
  state: 'pending',
  quantity: 1,
  codeVersion: 1,
  subjectId: null,
  claimedBySubjectId: null,
  allocationId: null,
  allocationState: null,
  recipientDisplay: null,
  reservedAt: '2026-12-01T00:00:00.000Z',
  expiresAt: '2026-12-15T00:00:00.000Z',
  claimedAt: null,
}
const invitationPage = { ...poolPage, items: [invitation] }

test('organization lists keep parsing responses without item environment', () => {
  assert.deepEqual(serverOrganizationPoolListResponseSchema.parse(poolPage), poolPage)
  assert.deepEqual(
    serverOrganizationInvitationListResponseSchema.parse(invitationPage),
    invitationPage,
  )
  for (const schema of [
    serverOrganizationPoolListRequestSchema,
    serverOrganizationInvitationListRequestSchema,
  ])
    assert.deepEqual(schema.parse({ appId: 'app', organizationSubjectId: 'club' }), {
      appId: 'app',
      organizationSubjectId: 'club',
    })
})

test('organization lists accept the opt-in and an environment per item', () => {
  for (const schema of [
    serverOrganizationPoolListRequestSchema,
    serverOrganizationInvitationListRequestSchema,
  ]) {
    for (const includeAllEnvironmentSources of [true, false])
      assert.equal(
        schema.safeParse({
          appId: 'app',
          organizationSubjectId: 'club',
          includeAllEnvironmentSources,
        }).success,
        true,
      )
    assert.equal(
      schema.safeParse({
        appId: 'app',
        organizationSubjectId: 'club',
        includeAllEnvironmentSources: 'true',
      }).success,
      false,
    )
  }
  for (const environment of [null, 'sandbox', 'production']) {
    assert.equal(
      serverOrganizationPoolListResponseSchema.safeParse({
        ...poolPage,
        items: [{ ...pool, environment }],
      }).success,
      true,
    )
    assert.equal(
      serverOrganizationInvitationListResponseSchema.safeParse({
        ...invitationPage,
        items: [{ ...invitation, environment }],
      }).success,
      true,
    )
  }
  assert.equal(
    serverOrganizationPoolListResponseSchema.safeParse({
      ...poolPage,
      items: [{ ...pool, environment: 'all' }],
    }).success,
    false,
  )
})

test('license history pages carry only the published entry fields', () => {
  const entry = {
    id: 'audit:1',
    action: 'access.pools.suspend',
    target: { kind: 'pool', id: 'pool' },
    reason: 'club cancelled',
    actorKind: 'server_api_key',
    operatorDisplayName: 'Pat Admin',
    createdAt: '2026-12-06T10:15:00.000Z',
  }
  const page = { appId: 'app', accessSourceId: 'source', items: [entry], nextCursor: 'next' }
  assert.deepEqual(serverLicenseHistoryResponseSchema.parse(page), page)
  for (const kind of ['source', 'licensee', 'pool', 'allocation', 'reservation'])
    assert.equal(
      serverLicenseHistoryResponseSchema.safeParse({
        ...page,
        items: [{ ...entry, target: { kind, id: 'x' } }],
      }).success,
      true,
    )
  for (const change of [
    { items: [{ ...entry, operatorUserId: 'cms-user' }] },
    { items: [{ ...entry, actorKind: 'robot' }] },
    { items: [{ ...entry, operatorDisplayName: '' }] },
    { items: [{ ...entry, createdAt: '2026-12-06' }] },
    { nextCursor: '' },
  ])
    assert.equal(
      serverLicenseHistoryResponseSchema.safeParse({ ...page, ...change }).success,
      false,
    )
  assert.equal(
    serverLicenseHistoryRequestSchema.safeParse({ appId: 'app', sourceId: 'source', limit: 100 })
      .success,
    true,
  )
  for (const limit of [0, 101, 2.5])
    assert.equal(
      serverLicenseHistoryRequestSchema.safeParse({ appId: 'app', sourceId: 'source', limit })
        .success,
      false,
    )
})
