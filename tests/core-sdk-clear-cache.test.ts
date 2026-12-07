import { expect, it, vi } from 'vitest';
import { createTranslator, MemoryTranslationCacheStore } from '@sakutto/core';

it('does not restore cleared SDK cache entries after a hit', async () => {
  vi.useFakeTimers();
  try {
    const store = new MemoryTranslationCacheStore();
    const translator = createTranslator({
      runtime: {
        backend: 'cpu-wasm',
        threads: 1,
        parallel: 1,
        async complete({ onToken }) {
          onToken('こんにちは');
        },
        async dispose() {},
      },
      cache: { store, modelId: 'test-model' },
      defaults: { tgt: 'ja' },
    });

    await translator.translateText('Hello');
    await vi.advanceTimersByTimeAsync(3000);
    expect(store.size).toBe(1);
    await translator.translateText('Hello');
    await store.clear();
    await vi.advanceTimersByTimeAsync(3000);
    expect(store.size).toBe(0);
  } finally {
    vi.useRealTimers();
  }
});
