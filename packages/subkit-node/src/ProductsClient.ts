import { z } from 'zod'

import {
  type ServerProductsRequest,
  type ServerProductsResponse,
  serverProductsResponseSchema,
} from '@piparotech/subkit-core'

import type { HttpClient } from './HttpClient.js'
import type { SubKitMutationOptions, SubKitRequestOptions } from './requestOptions.js'

const itemKeyPattern = /^[a-z][a-z0-9_]{0,63}$/

const planVersionLifecycleResultSchema = z.object({
  planVersionId: z.string(),
  state: z.enum(['published', 'retired']),
})

export type PlanVersionLifecycleResult = z.infer<typeof planVersionLifecycleResultSchema>

export interface UpdatePlanVersionLifecycleInput {
  action: 'publish' | 'retire'
  /**
   * Publish only: exactly the item keys that the draft removes from the last published or
   * retired version, at most 200. Requires SubKit 0.34.0 or later.
   */
  confirmRemovedItemKeys?: string[]
  planVersionId: string
  reason: string
}

interface ProductsClientOptions {
  appId: string | undefined
  http: HttpClient
}

export class ProductsClient {
  private readonly appId: string | undefined
  private readonly http: HttpClient

  constructor(options: ProductsClientOptions) {
    this.appId = options.appId
    this.http = options.http
  }

  // Async: callers of this released method handle every failure as a rejected promise.
  async updatePlanVersionLifecycle(
    input: UpdatePlanVersionLifecycleInput,
    options: SubKitMutationOptions,
  ): Promise<PlanVersionLifecycleResult> {
    const { planVersionId, ...body } = input
    if (body.confirmRemovedItemKeys != null) {
      if (body.action !== 'publish') {
        throw new Error('SubKit confirmRemovedItemKeys applies only to publish.')
      }
      if (body.confirmRemovedItemKeys.length > 200) {
        throw new Error('SubKit confirmRemovedItemKeys accepts at most 200 item keys.')
      }
      if (!body.confirmRemovedItemKeys.every((key) => itemKeyPattern.test(key))) {
        throw new Error('SubKit confirmRemovedItemKeys accepts only item keys such as seats_2.')
      }
    }
    return await this.http.patch(`/api/server/plan-versions/${encodeURIComponent(planVersionId)}`, {
      ...options,
      body,
      responseSchema: planVersionLifecycleResultSchema,
    })
  }

  list(
    input: Omit<ServerProductsRequest, 'appId'> & { appId?: string } = {},
    options: SubKitRequestOptions = {},
  ): Promise<ServerProductsResponse> {
    return this.http.post('/api/server/products', {
      ...options,
      body: {
        ...input,
        appId: resolveAppId(input.appId, this.appId),
      },
      responseSchema: serverProductsResponseSchema,
    })
  }
}

function resolveAppId(inputAppId: string | undefined, defaultAppId: string | undefined): string {
  const appId = inputAppId ?? defaultAppId
  if (appId == null || appId.trim() === '') {
    throw new Error('SubKit appId is required. Pass appId to the client or to this request.')
  }
  return appId
}
