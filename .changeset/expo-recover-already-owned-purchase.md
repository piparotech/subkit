---
'@piparotech/subkit-expo': patch
---

`purchasePackage` recovers an open Store purchase when the Store answers `already-owned`. A purchase whose verification was rejected stays unfinished at the Store, so the next purchase attempt failed with `already-owned` and Google Play refunded the purchase after about three days. The SDK now reverifies the open purchase of that product through a manual restore and returns `verified` once SubKit accepts it. A renewed rejection returns `failed` with `purchaseMayHaveCompleted: true`. Without a matching open purchase the Store error stays unchanged. No API change.
