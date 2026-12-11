import { describe, expect, it } from 'vitest';
import { placeholdersIntact } from '@/engine/cache/placeholder-check';
import { CachingEngine, type CacheAccept } from '@sakutto/core/engine/cache/caching-engine';
import { TranslationCache } from '@sakutto/core/engine/cache/cache';
import { buildTranslationCacheKey } from '@sakutto/core/engine/cache/key';
import { MemoryTranslationCacheStore } from '@sakutto/core/engine/cache/store';
import type { TranslateOptions } from '@sakutto/core/engine/types';
import { collectChunks, fakeEngine } from './support/fakes';

function options(overrides: Partial<TranslateOptions> = {}): TranslateOptions {
  return {
    tgt: 'ja',
    form: 'polite',
    priority: 10,
    signal: new AbortController().signal,
    ...overrides,
  };
}

describe('placeholdersIntact', () => {
  const source = 'Read <i0>the guide</i0> and <i1>the FAQ</i1>.';

  it('accepts every tag once, nested as in the source, in any order', () => {
    expect(placeholdersIntact(source, '<i0>ガイド</i0>と<i1>FAQ</i1>を読んでください。')).toBe(
      true,
    );
    expect(placeholdersIntact(source, '<i1>FAQ</i1>と<i0>ガイド</i0>を読んでください。')).toBe(
      true,
    );
  });

  it('does not check a source without tags', () => {
    expect(placeholdersIntact('Sign in to continue', '続行するにはサインインしてください')).toBe(
      true,
    );
    expect(placeholdersIntact('Sign in', 'サインイン<i0>')).toBe(true);
  });

  it('does not check a source whose tags do not nest (page text that looks like a tag)', () => {
    expect(placeholdersIntact('Type <b> to bold', '太字にするには <b> と入力')).toBe(true);
  });

  it('rejects a missing tag', () => {
    expect(placeholdersIntact(source, '<i0>ガイド</i0>とFAQを読んでください。')).toBe(false);
  });

  it('rejects an extra or unknown tag', () => {
    expect(
      placeholdersIntact(source, '<i0>ガイド</i0>と<i1>FAQ</i1>を<i2>読んで</i2>ください。'),
    ).toBe(false);
    expect(placeholdersIntact(source, '<i0>ガイド</i0>と<i1>FAQ</i1>を<b>読んで</b>。')).toBe(
      false,
    );
  });

  it('rejects a tag used twice (duplicate id)', () => {
    expect(
      placeholdersIntact(source, '<i0>ガイド</i0>と<i1>FAQ</i1>、<i0>ガイド</i0>を読んで。'),
    ).toBe(false);
  });

  it('rejects misnested and unclosed tags', () => {
    expect(placeholdersIntact(source, '<i0>ガイド<i1>と</i0>FAQ</i1>を読んで。')).toBe(false);
    expect(placeholdersIntact(source, '<i0>ガイドと<i1>FAQ</i1>を読んで。')).toBe(false);
    expect(placeholdersIntact(source, '</i0>ガイド<i0>と<i1>FAQ</i1>。')).toBe(false);
  });

  it('rejects a cut-short placeholder token', () => {
    expect(placeholdersIntact(source, '<i0>ガイド</i0>と<i1>FAQ</i1>を<i2読んで。')).toBe(false);
    expect(placeholdersIntact(source, '<i0>ガイド</i0>と<i1>FAQ</i1 >を読んで。')).toBe(false);
  });

  it('checks the single-token aliases a compacted request uses', () => {
    const aliased = 'Press <b>Save</b> then <span>Close</span>.';
    expect(placeholdersIntact(aliased, '<b>保存</b>を押してから<span>閉じる</span>。')).toBe(true);
    expect(placeholdersIntact(aliased, '<b>保存</b>を押してから閉じる。')).toBe(false);
    expect(placeholdersIntact(aliased, '<b>保存</span>を押してから<span>閉じる</b>。')).toBe(false);
  });

  it('lets an answer leave out a tag that is empty in the source', () => {
    const kept = 'Photo <i0></i0> by <i1>Ann</i1>';
    expect(placeholdersIntact(kept, '<i1>Ann</i1>撮影の写真')).toBe(true);
    expect(placeholdersIntact(kept, '<i1>Ann</i1>撮影の写真<i0></i0>')).toBe(true);
    expect(placeholdersIntact(kept, 'Ann撮影の写真<i0></i0>')).toBe(false);
  });

  it('accepts a plain answer only when the engine is not asked for tags', () => {
    expect(placeholdersIntact(source, 'ガイドとFAQを読んでください。')).toBe(false);
    expect(placeholdersIntact(source, 'ガイドとFAQを読んでください。', { allowPlain: true })).toBe(
      true,
    );
    // allowPlain does not let a broken tag set through.
    expect(
      placeholdersIntact(source, '<i0>ガイド</i0>とFAQを読んでください。', { allowPlain: true }),
    ).toBe(false);
  });
});

describe('cache writes behind the placeholder check', () => {
  const source = 'Read <i0>the guide</i0> and <i1>the FAQ</i1>.';
  const accept: CacheAccept = (text, original) => placeholdersIntact(original, text);

  async function stored(final: string, text = source): Promise<number> {
    const store = new MemoryTranslationCacheStore();
    const cache = new TranslationCache(store);
    const inner = fakeEngine('plamo', [{ id: 'a', final, engine: 'plamo' }]);
    const engine = new CachingEngine(inner, cache, 'plamo-0.8b', 'webgpu', accept);
    const chunks = await collectChunks(engine.translate([{ id: 'a', text }], options()));
    // The answer still reaches the page, which retries a broken one without tags.
    expect(chunks.at(-1)?.final).toBe(final);
    await cache.flush();
    return store.size;
  }

  it.each([
    ['a missing tag', '<i0>ガイド</i0>とFAQを読んでください。'],
    ['an extra tag', '<i0>ガイド</i0>と<i1>FAQ</i1><i5>を</i5>読んで。'],
    ['misnested tags', '<i0>ガイド<i1>と</i0>FAQ</i1>を読んで。'],
    ['a repeated id', '<i0>ガイド</i0><i0>と</i0><i1>FAQ</i1>'],
  ])('does not store an answer with %s', async (_name, final) => {
    expect(await stored(final)).toBe(0);
  });

  it('stores an answer with every tag, and a plain segment', async () => {
    expect(await stored('<i0>ガイド</i0>と<i1>FAQ</i1>を読んでください。')).toBe(1);
    expect(await stored('続行するにはサインインしてください', 'Sign in to continue')).toBe(1);
  });

  it('asks the model again instead of serving a rejected answer', async () => {
    const store = new MemoryTranslationCacheStore();
    const cache = new TranslationCache(store);
    const inner = fakeEngine('plamo', [
      { id: 'a', final: '<i0>ガイド</i0>とFAQ', engine: 'plamo' },
    ]);
    const engine = new CachingEngine(inner, cache, 'plamo-0.8b', 'webgpu', accept);
    await collectChunks(engine.translate([{ id: 'a', text: source }], options()));
    await collectChunks(engine.translate([{ id: 'a', text: source }], options()));
    expect(inner.calls).toBe(2);
  });

  it('never reads an answer stored under the v2 key layout', async () => {
    const store = new MemoryTranslationCacheStore();
    const cache = new TranslationCache(store);
    const v3 = buildTranslationCacheKey({
      model: 'plamo-0.8b',
      backend: 'webgpu',
      tgt: 'ja',
      form: 'polite',
      text: source,
    });
    // The same entry as v2 wrote it, before answers were checked.
    const v2 = ['v2', ...v3.split('|').slice(2)].join('|');
    await cache.put(v2, '<i0>ガイド</i0>とFAQ', 'plamo');
    await cache.flush();

    const inner = fakeEngine('plamo', [
      { id: 'a', final: '<i0>ガイド</i0>と<i1>FAQ</i1>', engine: 'plamo' },
    ]);
    const engine = new CachingEngine(inner, cache, 'plamo-0.8b', 'webgpu', accept);
    const chunks = await collectChunks(engine.translate([{ id: 'a', text: source }], options()));
    expect(inner.calls).toBe(1);
    expect(chunks.at(-1)?.final).toBe('<i0>ガイド</i0>と<i1>FAQ</i1>');
  });
});
