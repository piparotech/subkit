import { z } from 'zod'

import { runtimePlanEntitlementSchema, runtimePlanPoolSchema } from './schemas.js'

export const directCheckoutAudienceSchema = z.enum(['individual', 'organization'])

export const directCheckoutPackageSchema = z
  .strictObject({
    identifier: z.string().min(1),
    selectionRevision: z.string().regex(/^[a-f0-9]{64}$/),
    label: z.string().min(1),
    amountMicros: z.number().int().nonnegative(),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    billingPeriodIso: z.iso.duration(),
    audience: directCheckoutAudienceSchema,
    entitlements: z.array(runtimePlanEntitlementSchema),
    pools: z.array(runtimePlanPoolSchema),
  })
  .superRefine((value, context) => {
    for (const field of ['pools', 'entitlements'] as const) {
      if (new Set(value[field].map((item) => item.key)).size !== value[field].length) {
        context.addIssue({ code: 'custom', message: `Duplicate ${field} keys`, path: [field] })
      }
    }
  })

export const serverDirectCheckoutOfferingRequestSchema = z
  .object({
    appId: z.string().trim().min(1),
    offeringIdentifier: z.string().trim().min(1),
    includeItemPackages: z.boolean().optional(),
  })
  .strict()

const directCheckoutMicrosSchema = z.number().int().nonnegative()
const directCheckoutTaxBehaviorSchema = z.enum(['inclusive', 'exclusive'])

export const directCheckoutItemKindSchema = z.enum(['base', 'per_unit', 'addon', 'one_time'])

export const directCheckoutItemPriceSchema = z.discriminatedUnion('billingScheme', [
  z.strictObject({
    billingScheme: z.literal('per_unit'),
    taxBehavior: directCheckoutTaxBehaviorSchema,
    unitAmountMicros: directCheckoutMicrosSchema,
  }),
  z.strictObject({
    billingScheme: z.literal('tiered'),
    taxBehavior: directCheckoutTaxBehaviorSchema,
    tiers: z.array(
      z.strictObject({
        flatAmountMicros: directCheckoutMicrosSchema,
        unitAmountMicros: directCheckoutMicrosSchema,
        upTo: z.number().int().positive().nullable(),
      }),
    ),
    tiersMode: z.enum(['volume', 'graduated']),
  }),
])

export const directCheckoutItemSchema = z.strictObject({
  decreasePolicy: z.enum(['next_period', 'forbidden']),
  defaultQuantity: z.number().int().nonnegative(),
  increasePolicy: z.enum(['immediate', 'forbidden']),
  key: z.string().min(1),
  kind: directCheckoutItemKindSchema,
  label: z.string(),
  maxQuantity: z.number().int().nonnegative().nullable(),
  minQuantity: z.number().int().nonnegative(),
  poolKey: z.string().nullable(),
  price: directCheckoutItemPriceSchema,
  required: z.boolean(),
  unitsPerQuantity: z.number().int().positive().nullable(),
})

export const directCheckoutItemPackageSchema = z
  .strictObject({
    audience: directCheckoutAudienceSchema,
    billingPeriodIso: z.iso.duration(),
    currencyCode: z.string().regex(/^[A-Z]{3}$/),
    entitlements: z.array(runtimePlanEntitlementSchema),
    identifier: z.string().min(1),
    items: z.array(directCheckoutItemSchema).min(1),
    label: z.string().min(1),
    pools: z.array(runtimePlanPoolSchema),
    pricing: z.literal('items'),
    selectionRevision: z.string().regex(/^[a-f0-9]{64}$/),
  })
  .superRefine((value, context) => {
    for (const field of ['items', 'pools', 'entitlements'] as const) {
      if (new Set(value[field].map((item) => item.key)).size !== value[field].length) {
        context.addIssue({ code: 'custom', message: `Duplicate ${field} keys`, path: [field] })
      }
    }
  })

function rejectDuplicatePackageIdentifiers(
  value: { packages: ReadonlyArray<{ identifier: string }> },
  context: z.RefinementCtx,
): void {
  if (new Set(value.packages.map((item) => item.identifier)).size !== value.packages.length) {
    context.addIssue({
      code: 'custom',
      message: 'Duplicate checkout package identifiers',
      path: ['packages'],
    })
  }
}

export const serverDirectCheckoutOfferingResponseSchema = z
  .object({
    environment: z.enum(['sandbox', 'production']),
    identifier: z.string().min(1),
    packages: z.array(directCheckoutPackageSchema),
  })
  .strict()
  .superRefine(rejectDuplicatePackageIdentifiers)

/** The answer to a request with `includeItemPackages: true`. */
export const serverDirectCheckoutOfferingWithItemsResponseSchema = z
  .strictObject({
    environment: z.enum(['sandbox', 'production']),
    identifier: z.string().min(1),
    packages: z.array(z.union([directCheckoutPackageSchema, directCheckoutItemPackageSchema])),
  })
  .superRefine(rejectDuplicatePackageIdentifiers)

/** Tells an item package from a price package in an offering read with `includeItemPackages: true`. */
export function isDirectCheckoutItemPackage(
  checkoutPackage: ServerDirectCheckoutOfferingWithItemsResponse['packages'][number],
): checkoutPackage is DirectCheckoutItemPackage {
  return 'pricing' in checkoutPackage
}

export type ServerDirectCheckoutOfferingRequest = z.infer<
  typeof serverDirectCheckoutOfferingRequestSchema
>
export type ServerDirectCheckoutOfferingResponse = z.infer<
  typeof serverDirectCheckoutOfferingResponseSchema
>
export type ServerDirectCheckoutOfferingWithItemsResponse = z.infer<
  typeof serverDirectCheckoutOfferingWithItemsResponseSchema
>
export type DirectCheckoutItemKind = z.infer<typeof directCheckoutItemKindSchema>
export type DirectCheckoutItemPrice = z.infer<typeof directCheckoutItemPriceSchema>
export type DirectCheckoutItem = z.infer<typeof directCheckoutItemSchema>
export type DirectCheckoutItemPackage = z.infer<typeof directCheckoutItemPackageSchema>
