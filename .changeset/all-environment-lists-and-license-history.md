---
'@piparotech/subkit-core': minor
'@piparotech/subkit-node': minor
---

`access.listOrganizationPools` and `invitations.listForOrganization` accept `includeAllEnvironmentSources`. With `true`, a production key also receives the pools and invitations of sources valid in all environments, such as club contracts, and every item carries its source `environment` (`'sandbox'`, `'production'` or `null` for all environments); the response schemas parse this optional item field. Without the option requests and responses are unchanged. New `licenses.listHistory({ sourceId, limit, cursor })` reads a licence's change history newest first with `serverLicenseHistoryResponseSchema`: action, changed object, reason, actor kind, the operator display name the backend sent, and time. Both need SubKit 0.32.0 and `access:read`; the invitation list also needs `invitations:deliver`. Deploy the service first: older services reject the new list parameter with `400` and do not know the history route.
