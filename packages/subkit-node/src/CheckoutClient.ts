import type { ZodType } from 'zod'

import {
  type ServerDirectCheckoutOfferingRequest,
  type ServerDirectCheckoutOfferingResponse,
  type ServerDirectCheckoutOfferingWithItemsResponse,
  type ServerDirectCheckoutRecoveryRequest,
  type ServerDirectCheckoutResumeRequest,
  type ServerDirectCheckoutSessionRequest,
  type ServerDirectCheckoutSessionResponse,
  type ServerDirectCheckoutStatusRequest,
  type ServerDirectCheckoutStatusResponse,
  type ServerGuestCheckoutAssociationRequest,
  type ServerGuestCheckoutExpireRequest,
  type ServerGuestCheckoutResumeRequest,
  type ServerGuestCheckoutSessionRequest,
  type ServerGuestCheckoutStatusRequest,
  type ServerOrganizationAssociationRequest,
  type ServerOrganizationBillingPortalRequest,
  type ServerOrganizationPurchaseRequest,
  serverBillingPortalSessionResponseSchema,
  serverDirectCheckoutOfferingRequestSchema,
  serverDirectCheckoutOfferingResponseSchema,
  serverDirectCheckoutOfferingWithItemsResponseSchema,
  serverDirectCheckoutRecoveryRequestSchema,
  serverDirectCheckoutResumeRequestSchema,
  serverDirectCheckoutSessionResponseSchema,
  serverDirectCheckoutStatusRequestSchema,
  serverDirectCheckoutStatusResponseSchema,
  serverGuestCheckoutAssociationRequestSchema,
  serverGuestCheckoutAssociationResponseSchema,
  serverGuestCheckoutExpireRequestSchema,
  serverGuestCheckoutExpireResponseSchema,
  serverGuestCheckoutResumeRequestSchema,
  serverGuestCheckoutSessionRequestSchema,
  serverGuestCheckoutStatusRequestSchema,
  serverGuestCheckoutStatusResponseSchema,
  serverOrganizationAccessResponseSchema,
  serverOrganizationAssociationRequestSchema,
  serverOrganizationAssociationResponseSchema,
  serverOrganizationBillingPortalRequestSchema,
  serverOrganizationPurchaseRequestSchema,
  serverOrganizationSubscriptionResponseSchema,
} from '@piparotech/subkit-core'

import type { HttpClient } from './HttpClient.js'
import type { SubKitMutationOptions, SubKitRequestOptions } from './requestOptions.js'

export type CreateDirectCheckoutSessionInput = Omit<ServerDirectCheckoutSessionRequest, 'appId'> & {
  appId?: string
}

export type GetDirectCheckoutStatusInput = Omit<ServerDirectCheckoutStatusRequest, 'appId'> & {
  appId?: string
}

// The flag stays out of this type, so callers that type their input with it keep the price-only answer.
export type GetDirectCheckoutOfferingInput = Omit<
  ServerDirectCheckoutOfferingRequest,
  'appId' | 'includeItemPackages'
> & {
  appId?: string
}

interface CheckoutClientOptions {
  appId: string | undefined
  http: HttpClient
}

export class CheckoutClient {
  private readonly appId: string | undefined
  private readonly http: HttpClient

  constructor(options: CheckoutClientOptions) {
    this.appId = options.appId
    this.http = options.http
  }

  createGuestSession(
    input: Omit<ServerGuestCheckoutSessionRequest, 'appId'> & { appId?: string },
    options: SubKitMutationOptions,
  ) {
    return this.http.post('/api/server/guest-checkout/sessions', {
      ...options,
      body: serverGuestCheckoutSessionRequestSchema.parse({
        ...input,
        appId: resolveAppId(input.appId, this.appId),
      }),
      responseSchema: serverDirectCheckoutSessionResponseSchema,
    })
  }

  resumeGuestSession(
    input: Omit<ServerGuestCheckoutResumeRequest, 'appId' | 'action'> & { appId?: string },
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectCheckoutSessionResponse> {
    return this.http.post('/api/server/guest-checkout/sessions', {
      ...options,
      body: serverGuestCheckoutResumeRequestSchema.parse({
        ...input,
        action: 'resume',
        appId: resolveAppId(input.appId, this.appId),
      }),
      responseSchema: serverDirectCheckoutSessionResponseSchema,
    })
  }

  expireGuestSession(
    input: Omit<ServerGuestCheckoutExpireRequest, 'appId' | 'action'> & { appId?: string },
    options: SubKitMutationOptions,
  ) {
    return this.http.post('/api/server/guest-checkout/sessions', {
      ...options,
      body: serverGuestCheckoutExpireRequestSchema.parse({
        ...input,
        action: 'expire',
        appId: resolveAppId(input.appId, this.appId),
      }),
      responseSchema: serverGuestCheckoutExpireResponseSchema,
    })
  }

  getGuestStatus(
    input: Omit<ServerGuestCheckoutStatusRequest, 'appId'> & { appId?: string },
    options: SubKitRequestOptions = {},
  ) {
    return this.http.post('/api/server/guest-checkout/status', {
      ...options,
      body: serverGuestCheckoutStatusRequestSchema.parse({
        ...input,
        appId: resolveAppId(input.appId, this.appId),
      }),
      responseSchema: serverGuestCheckoutStatusResponseSchema,
    })
  }

  associateGuestPurchase(
    input: Omit<ServerGuestCheckoutAssociationRequest, 'appId'> & { appId?: string },
    options: SubKitMutationOptions,
  ) {
    const body = serverGuestCheckoutAssociationRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/guest-checkout/associate', {
      ...options,
      body,
      responseSchema: serverGuestCheckoutAssociationResponseSchema.refine(
        (value) =>
          value.subjectId === body.subjectId && value.purchaseReference === body.purchaseReference,
        { message: 'Guest association does not match request' },
      ),
    })
  }

  associateOrganizationGuestPurchase(
    input: Omit<ServerOrganizationAssociationRequest, 'appId'> & { appId?: string },
    options: SubKitMutationOptions,
  ) {
    const body = serverOrganizationAssociationRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/guest-checkout/organization-associate', {
      ...options,
      body,
      responseSchema: serverOrganizationAssociationResponseSchema.refine(
        (value) =>
          value.subjectId === body.subjectId && value.purchaseReference === body.purchaseReference,
        { message: 'Organization association does not match request' },
      ),
    })
  }

  getOrganizationGuestAccess(
    input: Omit<ServerOrganizationPurchaseRequest, 'appId'> & { appId?: string },
    options: SubKitRequestOptions = {},
  ) {
    const body = serverOrganizationPurchaseRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/guest-checkout/organization-access', {
      ...options,
      body,
      responseSchema: serverOrganizationAccessResponseSchema.refine(
        (value) =>
          value.appId === body.appId &&
          value.subjectId === body.subjectId &&
          value.purchaseReference === body.purchaseReference,
        { message: 'Organization access does not match request' },
      ),
    })
  }

  getOrganizationGuestSubscription(
    input: Omit<ServerOrganizationPurchaseRequest, 'appId'> & { appId?: string },
    options: SubKitRequestOptions = {},
  ) {
    const body = serverOrganizationPurchaseRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/guest-checkout/organization-subscription', {
      ...options,
      body,
      responseSchema: serverOrganizationSubscriptionResponseSchema.refine(
        (value) =>
          value.appId === body.appId &&
          value.subjectId === body.subjectId &&
          value.purchaseReference === body.purchaseReference,
        { message: 'Organization subscription does not match request' },
      ),
    })
  }

  /** Requires a SubKit service that supports the organization billing portal. */
  createOrganizationBillingPortalSession(
    input: Omit<ServerOrganizationBillingPortalRequest, 'appId'> & { appId?: string },
    options: SubKitMutationOptions,
  ) {
    return this.http.post('/api/server/guest-checkout/organization-billing-portal', {
      ...options,
      body: serverOrganizationBillingPortalRequestSchema.parse({
        ...input,
        appId: resolveAppId(input.appId, this.appId),
      }),
      responseSchema: serverBillingPortalSessionResponseSchema,
    })
  }

  /** `includeItemPackages: true` requires a SubKit service with flexible subscriptions. */
  getOffering(
    input: GetDirectCheckoutOfferingInput & { includeItemPackages: true },
    options?: SubKitRequestOptions,
  ): Promise<ServerDirectCheckoutOfferingWithItemsResponse>
  getOffering(
    input: GetDirectCheckoutOfferingInput & { includeItemPackages?: false },
    options?: SubKitRequestOptions,
  ): Promise<ServerDirectCheckoutOfferingResponse>
  getOffering(
    input: GetDirectCheckoutOfferingInput & { includeItemPackages?: boolean },
    options?: SubKitRequestOptions,
  ): Promise<ServerDirectCheckoutOfferingWithItemsResponse>
  // Never selected by a call, but ReturnType and Parameters read the last overload.
  getOffering(
    input: GetDirectCheckoutOfferingInput,
    options?: SubKitRequestOptions,
  ): Promise<ServerDirectCheckoutOfferingResponse>
  getOffering(
    input: GetDirectCheckoutOfferingInput & { includeItemPackages?: boolean },
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectCheckoutOfferingWithItemsResponse> {
    const body = serverDirectCheckoutOfferingRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    const responseSchema: ZodType<ServerDirectCheckoutOfferingWithItemsResponse> =
      body.includeItemPackages === true
        ? serverDirectCheckoutOfferingWithItemsResponseSchema
        : serverDirectCheckoutOfferingResponseSchema
    return this.http.post('/api/server/direct-checkout/offering', {
      ...options,
      body,
      responseSchema: responseSchema.refine(
        (offering) => offering.identifier === body.offeringIdentifier,
        { message: 'Checkout offering does not match the request' },
      ),
    })
  }

  getStatus(
    input: GetDirectCheckoutStatusInput,
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectCheckoutStatusResponse> {
    const body = serverDirectCheckoutStatusRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/direct-checkout/status', {
      ...options,
      body,
      responseSchema: serverDirectCheckoutStatusResponseSchema.refine(
        (status) => status.checkoutIntentId === body.checkoutIntentId,
        { message: 'Checkout status reference does not match the request' },
      ),
    })
  }

  recoverStatus(
    input: Omit<ServerDirectCheckoutRecoveryRequest, 'appId'> & { appId?: string },
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectCheckoutStatusResponse> {
    const body = serverDirectCheckoutRecoveryRequestSchema.parse({
      ...input,
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/direct-checkout/status', {
      ...options,
      body,
      responseSchema: serverDirectCheckoutStatusResponseSchema,
    })
  }

  resumeSession(
    input: Omit<ServerDirectCheckoutResumeRequest, 'appId' | 'action'> & { appId?: string },
    options: SubKitRequestOptions = {},
  ): Promise<ServerDirectCheckoutSessionResponse> {
    const body = serverDirectCheckoutResumeRequestSchema.parse({
      ...input,
      action: 'resume',
      appId: resolveAppId(input.appId, this.appId),
    })
    return this.http.post('/api/server/direct-checkout/sessions', {
      ...options,
      body,
      responseSchema: serverDirectCheckoutSessionResponseSchema.refine(
        (session) => session.checkoutIntentId === body.checkoutIntentId,
        { message: 'Resumed checkout reference does not match the request' },
      ),
    })
  }

  createSession(
    input: CreateDirectCheckoutSessionInput,
    options: SubKitMutationOptions,
  ): Promise<ServerDirectCheckoutSessionResponse> {
    return this.http.post('/api/server/direct-checkout/sessions', {
      ...options,
      body: {
        appId: resolveAppId(input.appId, this.appId),
        offeringIdentifier: input.offeringIdentifier,
        packageIdentifier: input.packageIdentifier,
        reason: input.reason,
        ...(input.returnTarget == null ? {} : { returnTarget: input.returnTarget }),
        subjectId: input.subjectId,
      },
      responseSchema: serverDirectCheckoutSessionResponseSchema,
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
