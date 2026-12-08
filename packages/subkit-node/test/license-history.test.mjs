import assert from 'node:assert/strict'
import test from 'node:test'

import { SubKit } from '../dist/index.js'

const historyPage = {
  appId: 'app',
  accessSourceId: 'source',
  items: [
    {
      id: 'audit:2',
      action: 'access.pools.suspend',
      target: { kind: 'pool', id: 'pool' },
      reason: 'club cancelled',
      actorKind: 'server_api_key',
      operatorDisplayName: 'Pat Admin',
      createdAt: '2026-12-06T10:15:00.000Z',
    },
    {
      id: 'audit:1',
      action: 'contracts.create',
      target: { kind: 'source', id: 'source' },
      reason: null,
      actorKind: 'system',
      operatorDisplayName: null,
      createdAt: '2026-12-01T08:00:00.000Z',
    },
  ],
  nextCursor: 'next-page',
}

function fixture(response) {
  const requests = []
  const client = new SubKit({
    secretKey: 'sk_srv_test_history',
    appId: 'app',
    apiBaseUrl: 'https://example.invalid',
    fetch: async (url, init) => {
      requests.push({
        url,
        method: init.method,
        key: new Headers(init.headers).get('idempotency-key'),
        body: init.body,
      })
      return Response.json(response)
    },
  })
  return { client, requests }
}

test('license history is read page by page for the exact app and license', async () => {
  const { client, requests } = fixture(historyPage)
  assert.deepEqual(
    await client.licenses.listHistory({ sourceId: 'source', limit: 2, cursor: 'c1' }),
    historyPage,
  )
  assert.deepEqual(requests, [
    {
      url: 'https://example.invalid/api/server/licenses/source/history?appId=app&limit=2&cursor=c1',
      method: 'GET',
      key: null,
      body: undefined,
    },
  ])

  const { client: encoded, requests: encodedRequests } = fixture({
    ...historyPage,
    appId: 'other-app',
    accessSourceId: 'access-source:a/b',
  })
  await encoded.licenses.listHistory({ appId: 'other-app', sourceId: 'access-source:a/b' })
  assert.equal(
    encodedRequests[0].url,
    'https://example.invalid/api/server/licenses/access-source%3Aa%2Fb/history?appId=other-app',
  )
})

test('license history rejects responses for another license, app or page and unknown fields', async () => {
  const [entry] = historyPage.items
  for (const response of [
    { ...historyPage, accessSourceId: 'other' },
    { ...historyPage, appId: 'other' },
    { ...historyPage, items: [entry, entry, entry] },
    { ...historyPage, items: [{ ...entry, operatorUserId: 'cms-user' }] },
    { ...historyPage, items: [{ ...entry, target: { kind: 'payment', id: 'p' } }] },
    { ...historyPage, items: [{ ...entry, actorKind: 'robot' }] },
    { ...historyPage, items: [{ ...entry, createdAt: 'yesterday' }] },
  ]) {
    const { client } = fixture(response)
    await assert.rejects(() => client.licenses.listHistory({ sourceId: 'source', limit: 2 }), {
      code: 'validation_failed',
    })
  }
  const { client } = fixture(historyPage)
  for (const limit of [0, 101, 1.5])
    await assert.rejects(async () => client.licenses.listHistory({ sourceId: 'source', limit }))
  await assert.rejects(async () => client.licenses.listHistory({ sourceId: ' ' }))
})
