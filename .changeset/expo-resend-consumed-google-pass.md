---
'@piparotech/subkit-expo': patch
---

A consumed Google Play one-time purchase, such as a pass, gives access again after its access context expired. Google Play never returns a consumed purchase from `getAvailablePurchases`, and the purchase queue dropped its token once the purchase was finished, so a restart after the 15-minute session left a verified pass without access. The queue now keeps the token of a finished Google consumable for 7 days and sends it again for reverification when no access context exists or on a manual restore. Other app users, other installations, subscriptions and rejected purchases never re-send a kept token. Custom `PurchaseQueueStore` implementations keep working: `markFinished` gains an optional second argument and `requeueRetainedPurchases` is optional.
