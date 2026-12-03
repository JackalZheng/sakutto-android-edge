# @sakutto/core

Sakutto's optimized translation pipeline as a reusable TypeScript library.

This package contains the runtime-independent translation engine, PFML3 prompt handling,
glossary normalization, translation cache keys/stores, scheduling, and an OpenAI-compatible
local-server runtime. Use `@sakutto/models` and `@sakutto/runtime-wllama` for browser inference.

## Local server example

```ts
import { createLocalServerTranslator } from '@sakutto/core/server';

const translator = createLocalServerTranslator(
  {
    baseUrl: 'http://127.0.0.1:8080/v1',
    model: 'pfnet/plamo-3-translate-0.8b',
    apiKey: '',
    timeoutMs: 120_000,
    allowRemote: false,
    parallel: 8,
  },
  { tgt: 'en' },
);

const text = await translator.translateText('こんにちは');
```

`tgt` is the only required translation option. The defaults are `form: 'polite'`,
`priority: 0`, and a non-aborting signal. Use `translator.translate` when streaming deltas;
use `collectTranslation`/`translateText` when final text is enough. Error chunks reject
rather than returning source text as if it were a translation.

With `allowRemote: false`, use the server's final loopback URL: SDK completion requests reject
redirects instead of forwarding the prompt or credentials.

## Compatibility

The SDK's optional runtime cache can be cleared through its supplied store. Cache hits do not
write back or refresh eviction timestamps. SDK entries are also keyed by nonblank translation
context, so different contexts are cached separately.

Translation cache keys, IndexedDB names, and SHA-256 behavior are compatibility surfaces.
They are pinned by golden tests because existing extension data must keep working.
