import type {
  ServerDirectCheckoutOfferingResponse,
  ServerDirectCheckoutOfferingWithItemsResponse,
} from '@piparotech/subkit-core'

import type { GetDirectCheckoutOfferingInput, SubKit } from '../src/index.js'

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
  return [priceOnly, withoutFlag, withItems, wideFlag, wideAsPriceOnly]
}
