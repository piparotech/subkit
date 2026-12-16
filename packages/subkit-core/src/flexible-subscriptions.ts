import { z } from 'zod'

import { directCheckoutItemKindSchema } from './checkout-offering.js'
import { serverDirectBillingReturnTargetSchema } from './server-contracts.js'

const microsSchema = z.number().int().nonnegative()
const selectionRevisionSchema = z.string().regex(/^[a-f0-9]{64}$/)
const currencyCodeSchema = z.string().regex(/^[A-Z]{3}$/)
const promotionCodeSchema = z.string().trim().min(1).max(64)
// Checkout stores the trimmed value, so the cancel routes must send it trimmed too.
const appReferenceSchema = z.string().trim().min(1).max(64)
const reasonSchema = z.string().trim().min(1)
const orderQuantitySchema = z.number().int().min(1).max(2_147_483_647)
const environmentSchema = z.enum(['sandbox', 'production'])

/** The `checkoutIntentId` of the first checkout of the subscription. */
export const serverDirectSubscriptionRefSchema = z
  .string()
  .regex(/^checkout-intent:[a-z0-9][a-z0-9_-]{0,127}$/)

/** `details.reason` of a `409 invalid_request` from a subscription route. */
export const serverDirectSubscriptionRefusalReasonSchema = z.enum([
  'cancellation_effective',
  'cancellation_standing',
  'change_forbidden',
  'change_open',
  'checkout_expired',
  'discount_pending',
  'discount_present',
  'discount_renewal_pending',
  'mixed_change',
  'no_change',
  'no_discount',
  'not_active',
  'not_cancelable',
  'not_cancelled',
  'not_running',
  'outside_period',
  'plan_change_unavailable',
  'pool_in_use',
  'preview_stale',
  'schedule_attached',
  'schedule_pending',
  'selection_changed',
  'too_late',
  'usage_exceeds_capacity',
])

/** `details.promotionRejection` of a refused promotion code. */
export const promotionRejectionSchema = z.enum([
  'invalid',
  'expired',
  'used',
  'ineligible',
  'unavailable',
])

export const serverDirectSubscriptionOrderItemsSchema = z
  .array(z.strictObject({ key: z.string().min(1), quantity: orderQuantitySchema }))
  .min(1)
  .max(50)
  .superRefine((items, context) => {
    if (new Set(items.map((item) => item.key)).size !== items.length) {
      context.addIssue({ code: 'custom', message: 'Duplicate items keys' })
    }
  })

export const serverDirectSubscriptionQuoteRequestSchema = z.strictObject({
  appId: z.string().min(1),
  buyerCountry: z.string().regex(/^[A-Z]{2}$/),
  items: serverDirectSubscriptionOrderItemsSchema,
  offeringIdentifier: z.string().min(1),
  packageIdentifier: z.string().min(1),
  promotionCode: promotionCodeSchema.optional(),
  selectionRevision: selectionRevisionSchema,
  subjectId: z.string().min(1).optional(),
})

const discountKindSchema = z.enum(['percentage_discount', 'fixed_discount'])
const discountDurationSchema = z.enum(['once', 'repeating', 'forever'])

export const serverDirectSubscriptionQuoteDiscountSchema = z.strictObject({
  amountMicros: microsSchema.nullable(),
  duration: discountDurationSchema,
  durationInMonths: z.number().int().positive().nullable(),
  firstInvoiceMicros: microsSchema,
  kind: discountKindSchema,
  percentageBasisPoints: z.number().int().nonnegative().nullable(),
  recurringMicros: microsSchema,
})

export const serverDirectSubscriptionQuoteResponseSchema = z.strictObject({
  billingPeriodIso: z.iso.duration(),
  currencyCode: currencyCodeSchema,
  discount: serverDirectSubscriptionQuoteDiscountSchema.optional(),
  environment: environmentSchema,
  firstInvoice: z.strictObject({
    subtotalMicros: microsSchema,
    taxCalculated: z.boolean(),
    taxMicros: microsSchema,
    totalMicros: microsSchema,
  }),
  lines: z.array(
    z.strictObject({
      amountMicros: microsSchema,
      key: z.string().min(1),
      kind: directCheckoutItemKindSchema,
      quantity: orderQuantitySchema,
      recurring: z.boolean(),
    }),
  ),
  packageIdentifier: z.string().min(1),
  recurring: z.strictObject({ subtotalMicros: microsSchema }),
  selectionRevision: selectionRevisionSchema,
})

export const serverDirectIndividualSubscriptionCheckoutRequestSchema = z.strictObject({
  appId: z.string().min(1),
  appReference: appReferenceSchema.optional(),
  items: serverDirectSubscriptionOrderItemsSchema,
  offeringIdentifier: z.string().min(1),
  packageIdentifier: z.string().min(1),
  promotionCode: promotionCodeSchema.optional(),
  reason: reasonSchema,
  returnTarget: serverDirectBillingReturnTargetSchema.optional(),
  selectionRevision: selectionRevisionSchema,
  subjectId: z.string().min(1),
})

/** The organization pays as a guest. `buyer` tells the two request shapes apart. */
export const serverDirectOrganizationSubscriptionCheckoutRequestSchema = z
  .strictObject({
    appId: z.string().min(1),
    appReference: appReferenceSchema.optional(),
    buyer: z.literal('organization'),
    items: serverDirectSubscriptionOrderItemsSchema,
    locale: z
      .string()
      .regex(/^[a-z]{2,3}(-[A-Za-z0-9]{2,4})?$/)
      .optional(),
    offeringIdentifier: z.string().min(1),
    organizationSubjectId: z.string().min(1).optional(),
    packageIdentifier: z.string().min(1),
    promotionCode: promotionCodeSchema.optional(),
    purchaseReference: z.uuid(),
    reason: reasonSchema,
    returnTarget: serverDirectBillingReturnTargetSchema.optional(),
    selectionRevision: selectionRevisionSchema,
  })
  .refine((request) => request.organizationSubjectId == null || request.promotionCode != null, {
    message: 'organizationSubjectId needs a promotionCode',
    path: ['organizationSubjectId'],
  })

export const serverDirectSubscriptionCheckoutRequestSchema = z.union([
  serverDirectIndividualSubscriptionCheckoutRequestSchema,
  serverDirectOrganizationSubscriptionCheckoutRequestSchema,
])

export const serverDirectSubscriptionDiscountSchema = z.strictObject({
  amountMicros: microsSchema.nullable(),
  duration: discountDurationSchema,
  durationInMonths: z.number().int().positive().nullable(),
  kind: discountKindSchema,
  percentageBasisPoints: z.number().int().nonnegative().nullable(),
})

export const serverDirectSubscriptionDiscountRequestSchema = z.strictObject({
  appId: z.string().min(1),
  promotionCode: promotionCodeSchema,
  reason: reasonSchema,
})

export const serverDirectSubscriptionDiscountResponseSchema = z.strictObject({
  discount: serverDirectSubscriptionDiscountSchema,
  subscriptionRef: z.string().min(1),
})

export const serverDirectSubscriptionStateResponseSchema = z.strictObject({
  cancelAtPeriodEnd: z.boolean(),
  currentPeriodEnd: z.iso.datetime().nullable(),
  currentPeriodStart: z.iso.datetime().nullable(),
  discount: serverDirectSubscriptionDiscountSchema.optional(),
  environment: environmentSchema,
  financialState: z.enum([
    'normal',
    'payment_failure',
    'refund_hold',
    'dispute_pending',
    'dispute_lost',
  ]),
  items: z.array(
    z.strictObject({
      key: z.string().min(1),
      kind: directCheckoutItemKindSchema,
      quantity: orderQuantitySchema,
    }),
  ),
  paymentGraceUntil: z.iso.datetime().nullable(),
  planVersion: z.strictObject({
    billingPeriodIso: z.iso.duration(),
    packageIdentifier: z.string().min(1).nullable(),
  }),
  pools: z.array(
    z.strictObject({
      capacity: z.number().int().nonnegative().nullable(),
      key: z.string().min(1),
    }),
  ),
  pricing: z.enum(['price', 'items']),
  status: z.enum([
    'pending',
    'trialing',
    'active',
    'past_due',
    'paused',
    'unpaid',
    'canceled',
    'incomplete',
    'incomplete_expired',
  ]),
  subscriptionRef: z.string().min(1),
})

export const serverDirectSubscriptionTargetPlanSchema = z.strictObject({
  offeringIdentifier: z.string().min(1),
  packageIdentifier: z.string().min(1),
  selectionRevision: selectionRevisionSchema,
})

const planChangeSchema = z.strictObject({
  oneTime: z.strictObject({ subtotalMicros: microsSchema }),
  toPackageIdentifier: z.string().min(1),
})

const changeDirectionSchema = z.enum(['increase', 'decrease'])
const changeEffectiveSchema = z.enum(['immediate', 'next_period'])

export const serverDirectSubscriptionChangeStateSchema = z.enum([
  'requested',
  'awaiting_payment',
  'scheduled',
  'applied',
  'expired',
  'failed',
  'canceled',
])

export const serverDirectSubscriptionChangePreviewRequestSchema = z.strictObject({
  appId: z.string().min(1),
  items: serverDirectSubscriptionOrderItemsSchema,
  targetPlan: serverDirectSubscriptionTargetPlanSchema.optional(),
})

export const serverDirectSubscriptionChangePreviewResponseSchema = z.strictObject({
  amountDue: z.strictObject({
    subtotalMicros: microsSchema,
    taxMicros: microsSchema,
    totalMicros: microsSchema,
  }),
  currencyCode: currencyCodeSchema,
  direction: changeDirectionSchema,
  effective: changeEffectiveSchema,
  effectiveAt: z.iso.datetime().nullable(),
  items: z.array(
    z.strictObject({
      fromQuantity: z.number().int().min(1).nullable(),
      key: z.string().min(1),
      toQuantity: z.number().int().nonnegative(),
    }),
  ),
  planChange: planChangeSchema.optional(),
  prorationDate: z.number().int().nullable(),
  recurring: z.strictObject({ subtotalMicros: microsSchema }),
  subscriptionRef: z.string().min(1),
})

export const serverDirectSubscriptionChangeRequestSchema = z.strictObject({
  appId: z.string().min(1),
  expectedTotalMicros: microsSchema,
  items: serverDirectSubscriptionOrderItemsSchema,
  prorationDate: z.number().int().nullable(),
  reason: reasonSchema,
  targetPlan: serverDirectSubscriptionTargetPlanSchema.optional(),
})

export const serverDirectSubscriptionChangeResponseSchema = z.strictObject({
  changeId: z.string().min(1),
  direction: changeDirectionSchema,
  effective: changeEffectiveSchema,
  effectiveAt: z.iso.datetime().nullable(),
  planChange: planChangeSchema.optional(),
  state: serverDirectSubscriptionChangeStateSchema,
  subscriptionRef: z.string().min(1),
})

export const serverDirectSubscriptionChangeCancelRequestSchema = z.strictObject({
  appId: z.string().min(1),
  reason: reasonSchema,
})

export const serverDirectSubscriptionChangeCancelResponseSchema = z.strictObject({
  cancelRequested: z.boolean(),
  changeId: z.string().min(1),
  state: serverDirectSubscriptionChangeStateSchema,
  subscriptionRef: z.string().min(1),
})

export const serverDirectSubscriptionCancelPreviewRequestSchema = z.strictObject({
  appId: z.string().min(1),
  appReference: appReferenceSchema,
})

export const serverDirectSubscriptionCancelRequestSchema = z.strictObject({
  appId: z.string().min(1),
  appReference: appReferenceSchema,
  reason: reasonSchema,
})

export const serverDirectSubscriptionCancelPreviewResponseSchema = z.strictObject({
  endsOn: z.iso.date(),
  mode: z.enum(['periodEnd', 'notice', 'immediate', 'minimumTerm']),
  /** `amount` is in the minor unit of `currency`, or `null` when SubKit cannot compute it. */
  refund: z
    .strictObject({
      amount: z.number().int().positive().nullable(),
      currency: z.string(),
      on: z.iso.date(),
    })
    .nullable(),
  subscriptionRef: z.string(),
})

export const serverDirectSubscriptionCancelResponseSchema = z.strictObject({
  ...serverDirectSubscriptionCancelPreviewResponseSchema.shape,
  cancelledAt: z.iso.datetime(),
})

export const serverDirectSubscriptionResumeResponseSchema = z.strictObject({
  autoRenew: z.literal(true),
  nextChargeOn: z.iso.date().nullable(),
  subscriptionRef: z.string(),
})

export type ServerDirectSubscriptionRefusalReason = z.infer<
  typeof serverDirectSubscriptionRefusalReasonSchema
>
export type PromotionRejection = z.infer<typeof promotionRejectionSchema>
export type ServerDirectSubscriptionCancelPreviewRequest = z.infer<
  typeof serverDirectSubscriptionCancelPreviewRequestSchema
>
export type ServerDirectSubscriptionCancelRequest = z.infer<
  typeof serverDirectSubscriptionCancelRequestSchema
>
export type ServerDirectSubscriptionCancelPreviewResponse = z.infer<
  typeof serverDirectSubscriptionCancelPreviewResponseSchema
>
export type ServerDirectSubscriptionCancelResponse = z.infer<
  typeof serverDirectSubscriptionCancelResponseSchema
>
export type ServerDirectSubscriptionResumeResponse = z.infer<
  typeof serverDirectSubscriptionResumeResponseSchema
>
export type ServerDirectSubscriptionOrderItems = z.infer<
  typeof serverDirectSubscriptionOrderItemsSchema
>
export type ServerDirectSubscriptionQuoteRequest = z.infer<
  typeof serverDirectSubscriptionQuoteRequestSchema
>
export type ServerDirectSubscriptionQuoteResponse = z.infer<
  typeof serverDirectSubscriptionQuoteResponseSchema
>
export type ServerDirectIndividualSubscriptionCheckoutRequest = z.infer<
  typeof serverDirectIndividualSubscriptionCheckoutRequestSchema
>
export type ServerDirectOrganizationSubscriptionCheckoutRequest = z.infer<
  typeof serverDirectOrganizationSubscriptionCheckoutRequestSchema
>
export type ServerDirectSubscriptionCheckoutRequest = z.infer<
  typeof serverDirectSubscriptionCheckoutRequestSchema
>
export type ServerDirectSubscriptionDiscount = z.infer<
  typeof serverDirectSubscriptionDiscountSchema
>
export type ServerDirectSubscriptionDiscountRequest = z.infer<
  typeof serverDirectSubscriptionDiscountRequestSchema
>
export type ServerDirectSubscriptionDiscountResponse = z.infer<
  typeof serverDirectSubscriptionDiscountResponseSchema
>
export type ServerDirectSubscriptionStateResponse = z.infer<
  typeof serverDirectSubscriptionStateResponseSchema
>
export type ServerDirectSubscriptionTargetPlan = z.infer<
  typeof serverDirectSubscriptionTargetPlanSchema
>
export type ServerDirectSubscriptionChangeState = z.infer<
  typeof serverDirectSubscriptionChangeStateSchema
>
export type ServerDirectSubscriptionChangePreviewRequest = z.infer<
  typeof serverDirectSubscriptionChangePreviewRequestSchema
>
export type ServerDirectSubscriptionChangePreviewResponse = z.infer<
  typeof serverDirectSubscriptionChangePreviewResponseSchema
>
export type ServerDirectSubscriptionChangeRequest = z.infer<
  typeof serverDirectSubscriptionChangeRequestSchema
>
export type ServerDirectSubscriptionChangeResponse = z.infer<
  typeof serverDirectSubscriptionChangeResponseSchema
>
export type ServerDirectSubscriptionChangeCancelRequest = z.infer<
  typeof serverDirectSubscriptionChangeCancelRequestSchema
>
export type ServerDirectSubscriptionChangeCancelResponse = z.infer<
  typeof serverDirectSubscriptionChangeCancelResponseSchema
>
