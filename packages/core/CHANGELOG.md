# @sakutto/core

## 1.14.1

### Patch Changes

- 5aeaabe: Add a synchronous L1 translation cache with batched IndexedDB reads and non-blocking write-behind persistence. SDK runtime caches remain clearable through their supplied stores.
- 12e9981: Keep up to eight foreground bodies ahead of background work during staged scheduling.
- ba36145: Avoid tokenizer worker round trips for translation prompts that fit well inside the context window.

## 1.14.0

### Minor Changes

- 0749c52: Add an experimental Ollama local-server preset and use Ollama's raw generate API when the standard Ollama endpoint is detected.

## 1.13.0

- Initial version tracked by Changesets. Earlier releases are in the repository [CHANGELOG.md](../../CHANGELOG.md).
