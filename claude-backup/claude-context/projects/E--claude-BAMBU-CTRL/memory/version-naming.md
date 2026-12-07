---
name: version-naming
description: "Release tags and version labels are plain V-numbers with no upstream prefix; from V1.3.0 on, three parts (V1.3.0)"
metadata:
  node_type: memory
  type: feedback
  originSessionId: aa448e6c-480d-4450-90e2-e7b25cbbbec0
  modified: 2026-11-26T17:08:07.797Z
---

Name releases with a plain V-number: annotated git tag and commit subject both use it. No `v0.13.1-lcars.N` style prefixes.
- V1.2 was two-part; on 2026-11-27 the user asked for **V1.3.0**, so use three parts (VX.Y.Z) from then on unless told otherwise.

**Why:** the user asked on 2026-11-26 to drop the long prefix (v0.13.1-lcars.1 was the last old-style tag), then named the next one V1.3.0.

**How to apply:** when asked to commit a version, tag `V<major>.<minor>.<patch>`; vite.config.ts picks the latest tag via `git describe --tags` for the displayed build version. See [[commit-push-flow]].
