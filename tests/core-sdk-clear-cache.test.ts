import { expect, it, vi } from 'vitest';
import { createTranslator, MemoryTranslationCacheStore } from '@sakutto/core';

it('does not restore cleared SDK cache entries after a hit', async () => {
  vi.useFakeTimers();
  try {
    const store = new MemoryTranslationCacheStore();
    let calls = 0;
    const translator = createTranslator({
      runtime: {
        backend: 'cpu-wasm',
        threads: 1,
        parallel: 1,
        async complete({ onToken }) {
          calls += 1;
          onToken(calls === 1 ? 'こんにちは' : 'やあ');
        },
        async dispose() {},
      },
      cache: { store, modelId: 'test-model' },
      defaults: { tgt: 'ja' },
    });

    expect(await translator.translateText('Hello')).toBe('こんにちは');
    await vi.advanceTimersByTimeAsync(3000);
    expect(store.size).toBe(1);
    expect(await translator.translateText('Hello')).toBe('こんにちは');
    expect(calls).toBe(1);
    await store.clear();
    await vi.advanceTimersByTimeAsync(3000);
    expect(store.size).toBe(0);
    expect(await translator.translateText('Hello')).toBe('やあ');
    expect(calls).toBe(2);
  } finally {
    vi.useRealTimers();
  }
});
