import { type ZodType, z } from 'zod'

import {
  type PromotionRejection,
  type ServerDirectCheckoutSessionResponse,
  type ServerDirectIndividualSubscriptionCheckoutRequest,
  type ServerDirectOrganizationSubscriptionCheckoutRequest,
  type ServerDirectSubscriptionCancelPreviewRequest,
  type ServerDirectSubscriptionCancelPreviewResponse,
  type ServerDirectSubscriptionCancelRequest,
  type ServerDirectSubscriptionCancelResponse,
  type ServerDirectSubscriptionChangeCancelRequest,
  type ServerDirectSubscriptionChangeCancelResponse,
  type ServerDirectSubscriptionChangePreviewRequest,
  type ServerDirectSubscriptionChangePreviewResponse,
  type ServerDirectSubscriptionChangeRequest,
  type ServerDirectSubscriptionChangeResponse,
  type ServerDirectSubscriptionDiscountRequest,
  type ServerDirectSubscriptionDiscountResponse,
  type ServerDirectSubscriptionQuoteRequest,
  type ServerDirectSubscriptionQuoteResponse,
  type ServerDirectSubscriptionRefusalReason,
  type ServerDirectSubscriptionResumeResponse,
  type ServerDirectSubscriptionStateResponse,
  promotionRejectionSchema,
  serverDirectCheckoutSessionResponseSchema,
  serverDirectSubscriptionCancelPreviewRequestSchema,
  serverDirectSubscriptionCancelPreviewResponseSchema,
  serverDirectSubscriptionCancelRequestSchema,
  serverDirectSubscriptionCancelResponseSchema,
  serverDirectSubscriptionChangeCancelRequestSchema,
  serverDirectSubscriptionChangeCancelResponseSchema,
  serverDirectSubscriptionChangePreviewRequestSchema,
  serverDirectSubscriptionChangePreviewResponseSchema,
  serverDirectSubscriptionChangeRequestSchema,
  serverDirectSubscriptionChangeResponseSchema,
  serverDirectSubscriptionCheckoutRequestSchema,
  serverDirectSubscriptionDiscountRequestSchema,
  serverDirectSubscriptionDiscountResponseSchema,
  serverDirectSubscriptionQuoteRequestSchema,
  serverDirectSubscriptionQuoteResponseSchema,
  serverDirectSubscriptionRefSchema,
  serverDirectSubscriptionRefusalReasonSchema,
  serverDirectSubscriptionResumeResponseSchema,
  serverDirectSubscriptionStateResponseSchema,
} from '@piparotech/subkit-core'

import type { HttpClient } from './HttpClient.js'
import { SubKitApiError } from './errors.js'
import {
  type SubKitMutationOptions,
  type SubKitRequestOptions,
  idempotencyKeySchema,
} from './requestOptions.js'

type WithOptionalAppId<Request extends { appId: string }> = Omit<Request, 'appId'> & {
  appId?: string
}

/** The `checkoutIntentId` that `createCheckout` returned, of the form `checkout-intent:<id>`. */
interface SubscriptionReference {
  subscriptionRef: string
}

export type QuoteSubscriptionInput = WithOptionalAppId<ServerDirectSubscriptionQuoteRequest>

export type CreateSubscriptionCheckoutInput =
  | WithOptionalAppId<ServerDirectIndividualSubscriptionCheckoutRequest>
  | WithOptionalAppId<ServerDirectOrganizationSubscriptionCheckoutRequest>

export type GetSubscriptionStateInput = SubscriptionReference & { appId?: string }

export type PreviewSubscriptionChangeInput = SubscriptionReference &
  WithOptionalAppId<ServerDirectSubscriptionChangePreviewRequest>

export type RequestSubscriptionChangeInput = SubscriptionReference &
  WithOptionalAppId<ServerDirectSubscriptionChangeRequest>

export type CancelSubscriptionChangeInput = SubscriptionReference & {
  changeId: string
} & WithOptionalAppId<ServerDirectSubscriptionChangeCancelRequest>

export type AddSubscriptionDiscountInput = SubscriptionReference &
  WithOptionalAppId<ServerDirectSubscriptionDiscountRequest>

export type PreviewSubscriptionCancelInput = SubscriptionReference &
  WithOptionalAppId<ServerDirectSubscriptionCancelPreviewRequest>

export type CancelSubscriptionInput = SubscriptionReference &
  WithOptionalAppId<ServerDirectSubscriptionCancelRequest>

export type ResumeSubscriptionInput = CancelSubscriptionInput

interface SubscriptionsClientOptions {
  appId: string | undefined
  http: HttpClient
}

// SubKit gives the keys of the decreases it restores this prefix.
const changeIdempotencyKeySchema = idempotencyKeySchema.refine(
  (key) => !key.startsWith('restore:'),
  { message: 'idempotencyKey must not start with restore:' },
)

/** Flexible subscriptions (item packages). Requires SubKit 0.34.0 or later. */
export class SubscriptionsClient {
  private readonly appId: string | undefined
  private readonly http: HttpClient

  constructor(options: SubscriptionsClientOptions) {
    this.appId = options.appId
    this.http = options.http
  }

  quote(
    input: QuoteSubscriptionInput,
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectSubscriptionQuoteResponse> {
    const body = serverDirectSubscriptionQuoteRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/direct-subscription-quotes', {
      ...options,
      body,
      responseSchema: serverDirectSubscriptionQuoteResponseSchema.refine(
        (quote) =>
          quote.packageIdentifier === body.packageIdentifier &&
          quote.selectionRevision === body.selectionRevision,
        { message: 'Subscription quote does not match the request' },
      ),
    })
  }

  /** The answer's `checkoutIntentId` is the `subscriptionRef` of all later calls. */
  createCheckout(
    input: CreateSubscriptionCheckoutInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectCheckoutSessionResponse> {
    idempotencyKeySchema.parse(options.idempotencyKey)
    return this.http.post('/api/server/direct-subscription-checkouts', {
      ...options,
      body: serverDirectSubscriptionCheckoutRequestSchema.parse({
        ...input,
        appId: resolveAppId(input.appId, this.appId),
      }),
      responseSchema: serverDirectCheckoutSessionResponseSchema,
    })
  }

  getState(
    input: GetSubscriptionStateInput,
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectSubscriptionStateResponse> {
    const path = subscriptionPath(input.subscriptionRef)
    const query = new URLSearchParams({ appId: resolveAppId(input.appId, this.appId) })
    return this.http.get(`${path}/state?${query}`, {
      ...options,
      responseSchema: matchingReference(
        serverDirectSubscriptionStateResponseSchema,
        input.subscriptionRef,
      ),
    })
  }

  previewChange(
    input: PreviewSubscriptionChangeInput,
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectSubscriptionChangePreviewResponse> {
    const { subscriptionRef, ...request } = input
    return this.http.post(`${subscriptionPath(subscriptionRef)}/changes/preview`, {
      ...options,
      body: serverDirectSubscriptionChangePreviewRequestSchema.parse({
        ...request,
        appId: resolveAppId(request.appId, this.appId),
      }),
      responseSchema: matchingReference(
        serverDirectSubscriptionChangePreviewResponseSchema,
        subscriptionRef,
      ),
    })
  }

  /** Answers `state: 'requested'`. `getState` shows the new quantities after SubKit applied it. */
  requestChange(
    input: RequestSubscriptionChangeInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectSubscriptionChangeResponse> {
    changeIdempotencyKeySchema.parse(options.idempotencyKey)
    const { subscriptionRef, ...request } = input
    return this.http.post(`${subscriptionPath(subscriptionRef)}/changes`, {
      ...options,
      body: serverDirectSubscriptionChangeRequestSchema.parse({
        ...request,
        appId: resolveAppId(request.appId, this.appId),
      }),
      responseSchema: matchingReference(
        serverDirectSubscriptionChangeResponseSchema,
        subscriptionRef,
      ),
    })
  }

  /**
   * Cancels an open decrease. The answer can carry another `changeId` than the request:
   * SubKit restores a released decrease as a new change, and then cancels that change.
   */
  cancelChange(
    input: CancelSubscriptionChangeInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectSubscriptionChangeCancelResponse> {
    idempotencyKeySchema.parse(options.idempotencyKey)
    const { changeId, subscriptionRef, ...request } = input
    if (changeId.trim() === '' || changeId.length > 200) {
      throw new Error('SubKit changeId must have 1 to 200 characters.')
    }
    const path = `${subscriptionPath(subscriptionRef)}/changes/${encodeURIComponent(changeId)}/cancel`
    return this.http.post(path, {
      ...options,
      body: serverDirectSubscriptionChangeCancelRequestSchema.parse({
        ...request,
        appId: resolveAppId(request.appId, this.appId),
      }),
      responseSchema: matchingReference(
        serverDirectSubscriptionChangeCancelResponseSchema,
        subscriptionRef,
      ),
    })
  }

  addDiscount(
    input: AddSubscriptionDiscountInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectSubscriptionDiscountResponse> {
    idempotencyKeySchema.parse(options.idempotencyKey)
    const { subscriptionRef, ...request } = input
    return this.http.post(`${subscriptionPath(subscriptionRef)}/discount`, {
      ...options,
      body: serverDirectSubscriptionDiscountRequestSchema.parse({
        ...request,
        appId: resolveAppId(request.appId, this.appId),
      }),
      responseSchema: matchingReference(
        serverDirectSubscriptionDiscountResponseSchema,
        subscriptionRef,
      ),
    })
  }

  /** Shows when the subscription would end and the refund. Changes nothing. */
  previewCancel(
    input: PreviewSubscriptionCancelInput,
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectSubscriptionCancelPreviewResponse> {
    const { subscriptionRef, ...request } = input
    return this.http.post(`${subscriptionPath(subscriptionRef)}/cancel/preview`, {
      ...options,
      body: serverDirectSubscriptionCancelPreviewRequestSchema.parse({
        ...request,
        appId: resolveAppId(request.appId, this.appId),
      }),
      responseSchema: matchingReference(
        serverDirectSubscriptionCancelPreviewResponseSchema,
        subscriptionRef,
      ),
    })
  }

  cancel(
    input: CancelSubscriptionInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectSubscriptionCancelResponse> {
    return this.cancellationMutation(
      'cancel',
      input,
      options,
      serverDirectSubscriptionCancelResponseSchema,
    )
  }

  /** Withdraws a cancellation, so the subscription renews again. */
  resume(
    input: ResumeSubscriptionInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectSubscriptionResumeResponse> {
    return this.cancellationMutation(
      'resume',
      input,
      options,
      serverDirectSubscriptionResumeResponseSchema,
    )
  }

  private cancellationMutation<Answer extends { subscriptionRef: string }>(
    action: 'cancel' | 'resume',
    input: CancelSubscriptionInput,
    options: SubKitMutationOptions,
    responseSchema: ZodType<Answer>,
  ): Promise<Answer> {
    idempotencyKeySchema.parse(options.idempotencyKey)
    const { subscriptionRef, ...request } = input
    return this.http.post(`${subscriptionPath(subscriptionRef)}/${action}`, {
      ...options,
      body: serverDirectSubscriptionCancelRequestSchema.parse({
        ...request,
        appId: resolveAppId(request.appId, this.appId),
      }),
      responseSchema: matchingReference(responseSchema, subscriptionRef),
    })
  }
}

const refusalDetailsSchema = z.object({ reason: serverDirectSubscriptionRefusalReasonSchema })
const promotionDetailsSchema = z.object({ promotionRejection: promotionRejectionSchema })

/** The `details.reason` of a refused subscription request, or `null` for any other error. */
export function subscriptionRefusalOf(
  error: unknown,
): ServerDirectSubscriptionRefusalReason | null {
  if (
    !(error instanceof SubKitApiError) ||
    error.status !== 409 ||
    error.code !== 'invalid_request'
  ) {
    return null
  }
  const details = refusalDetailsSchema.safeParse(error.details)
  return details.success ? details.data.reason : null
}

/**
 * The `details.promotionRejection` of a refused promotion code (`400 invalid_request`, or
 * `404 not_found` for an unknown code), or `null` for any other error.
 */
export function promotionRejectionOf(error: unknown): PromotionRejection | null {
  if (!(error instanceof SubKitApiError)) return null
  const refused = error.status === 400 && error.code === 'invalid_request'
  const unknown = error.status === 404 && error.code === 'not_found'
  if (!refused && !unknown) return null
  const details = promotionDetailsSchema.safeParse(error.details)
  return details.success ? details.data.promotionRejection : null
}

function subscriptionPath(subscriptionRef: string): string {
  if (!serverDirectSubscriptionRefSchema.safeParse(subscriptionRef).success) {
    throw new Error('SubKit subscriptionRef must have the form checkout-intent:<id>.')
  }
  return `/api/server/direct-subscriptions/${encodeURIComponent(subscriptionRef)}`
}

function matchingReference<Schema extends ZodType<{ subscriptionRef: string }>>(
  schema: Schema,
  subscriptionRef: string,
) {
  return schema.refine((value) => value.subscriptionRef === subscriptionRef, {
    message: 'Subscription reference does not match the request',
  })
}

function resolveAppId(inputAppId: string | undefined, defaultAppId: string | undefined): string {
  const appId = inputAppId ?? defaultAppId
  if (appId == null || appId.trim() === '') {
    throw new Error('SubKit appId is required. Pass appId to the client or to this request.')
  }
  return appId
}
