---
'@piparotech/subkit-expo': patch
---

Recover on Android when Google Play drops the billing service while the app runs. Offerings, restores and purchases now open a new Store connection and try once more. Before, they failed until the app was restarted.
