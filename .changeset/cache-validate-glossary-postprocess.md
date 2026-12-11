---
'@sakutto/core': patch
---

Move translation cache keys to `v3` with a result policy segment (`pv1.ge1`: placeholder validator 1, glossary enforcement 1), so answers stored by `v2` before tags were checked and glossary terms were enforced are no longer read.
