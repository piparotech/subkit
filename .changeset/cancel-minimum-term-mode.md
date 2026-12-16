---
'@piparotech/subkit-core': minor
'@piparotech/subkit-node': minor
---

`cancel` and `previewCancel` accept the cancellation mode `minimumTerm`, which SubKit 0.36.0 and later answer for a renewal cancelled inside its minimum term. Earlier SDK versions rejected that answer with a parse error. Code that switches over every `mode` value must handle `minimumTerm`.
