import { AccessClient } from './AccessClient.js'
import { BillingClient } from './BillingClient.js'
import { CheckoutClient } from './CheckoutClient.js'
import { ContractsClient } from './ContractsClient.js'
import { CustomersClient } from './CustomersClient.js'
import { DevicesClient } from './DevicesClient.js'
import { EntitlementsClient } from './EntitlementsClient.js'
import { HttpClient, type OperatorContext } from './HttpClient.js'
import { InvitationsClient } from './InvitationsClient.js'
import { LicensesClient } from './LicensesClient.js'
import { OfferingsClient } from './OfferingsClient.js'
import { PaymentsClient } from './PaymentsClient.js'
import { ProductsClient } from './ProductsClient.js'
import { SubscriptionsClient } from './SubscriptionsClient.js'

export interface SubKitOptions {
  apiBaseUrl: string
  appId?: string
  fetch?: typeof fetch
  /**
   * Human operator behind this trusted key (for example a CMS admin). Forwarded
   * as audit evidence so SubKit distinguishes the technical key from the person.
   */
  operator?: OperatorContext
  secretKey: string
  timeoutMs?: number
  userAgent?: string
}

export class SubKit {
  readonly access: AccessClient
  readonly billing: BillingClient
  readonly checkout: CheckoutClient
  readonly contracts: ContractsClient
  readonly customers: CustomersClient
  readonly devices: DevicesClient
  readonly entitlements: EntitlementsClient
  readonly invitations: InvitationsClient
  readonly licenses: LicensesClient
  readonly offerings: OfferingsClient
  readonly payments: PaymentsClient
  readonly products: ProductsClient
  readonly subscriptions: SubscriptionsClient

  constructor(options: SubKitOptions) {
    const http = new HttpClient({
      apiBaseUrl: options.apiBaseUrl,
      fetchImpl: options.fetch ?? fetch,
      operator: options.operator,
      secretKey: options.secretKey,
      timeoutMs: options.timeoutMs ?? 10_000,
      userAgent: options.userAgent ?? '@piparotech/subkit-node/0.1.11',
    })

    this.access = new AccessClient({ appId: options.appId, http })
    this.billing = new BillingClient({ appId: options.appId, http })
    this.checkout = new CheckoutClient({ appId: options.appId, http })
    this.contracts = new ContractsClient({ appId: options.appId, http })
    this.customers = new CustomersClient({ appId: options.appId, http })
    this.devices = new DevicesClient({ appId: options.appId, http })
    this.entitlements = new EntitlementsClient({ appId: options.appId, http })
    this.invitations = new InvitationsClient({ appId: options.appId, http })
    this.licenses = new LicensesClient({ appId: options.appId, http })
    this.offerings = new OfferingsClient({ appId: options.appId, http })
    this.payments = new PaymentsClient({ appId: options.appId, http })
    this.products = new ProductsClient({ appId: options.appId, http })
    this.subscriptions = new SubscriptionsClient({ appId: options.appId, http })
  }
}
