import type {
  ServerDirectCheckoutOfferingResponse,
  ServerDirectCheckoutOfferingWithItemsResponse,
} from '@piparotech/subkit-core'

import {
  type GetDirectCheckoutOfferingInput,
  type SubKit,
  isDirectCheckoutItemPackage,
} from '../src/index.js'

declare const subkit: SubKit
declare const typedInput: GetDirectCheckoutOfferingInput
declare const includeItemPackages: boolean

export async function offeringAnswers() {
  const priceOnly: ServerDirectCheckoutOfferingResponse =
    await subkit.checkout.getOffering(typedInput)
  const withoutFlag: ServerDirectCheckoutOfferingResponse = await subkit.checkout.getOffering({
    offeringIdentifier: 'default',
  })
  const withItems: ServerDirectCheckoutOfferingWithItemsResponse =
    await subkit.checkout.getOffering({ offeringIdentifier: 'default', includeItemPackages: true })
  const wideFlag: ServerDirectCheckoutOfferingWithItemsResponse = await subkit.checkout.getOffering(
    { ...typedInput, includeItemPackages },
  )
  // @ts-expect-error Item packages are possible when the flag can be true.
  const wideAsPriceOnly: ServerDirectCheckoutOfferingResponse = await subkit.checkout.getOffering({
    ...typedInput,
    includeItemPackages,
  })
  const falseFlag: ServerDirectCheckoutOfferingResponse = await subkit.checkout.getOffering({
    ...typedInput,
    includeItemPackages: false,
  })
  // @ts-expect-error Item packages are possible when the flag is true.
  const trueAsPriceOnly: ServerDirectCheckoutOfferingResponse = await subkit.checkout.getOffering({
    ...typedInput,
    includeItemPackages: true,
  })
  return [priceOnly, withoutFlag, withItems, wideFlag, wideAsPriceOnly, falseFlag, trueAsPriceOnly]
}

type DerivedOffering = Awaited<ReturnType<SubKit['checkout']['getOffering']>>
export const derivedAmount = (offering: DerivedOffering): number =>
  offering.packages[0]?.amountMicros ?? 0
export const derivedInput: Parameters<SubKit['checkout']['getOffering']>[0] = typedInput

export const packageAmounts = (offering: ServerDirectCheckoutOfferingWithItemsResponse): number[] =>
  offering.packages.map((checkoutPackage) =>
    isDirectCheckoutItemPackage(checkoutPackage)
      ? checkoutPackage.items.length
      : checkoutPackage.amountMicros,
  )
