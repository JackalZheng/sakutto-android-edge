import { describe, expect, it } from 'vitest';
import {
  enforceGlossary,
  glossaryEntriesFor,
  GlossaryEnforcingEngine,
} from '@/engine/text/glossary-enforce';
import { placeholdersIntact } from '@/engine/cache/placeholder-check';
import { CachingEngine } from '@sakutto/core/engine/cache/caching-engine';
import { TranslationCache } from '@sakutto/core/engine/cache/cache';
import { MemoryTranslationCacheStore } from '@sakutto/core/engine/cache/store';
import type { GlossaryEntry, TranslateOptions } from '@sakutto/core/engine/types';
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

describe('enforceGlossary', () => {
  it('replaces an English term the answer kept untranslated', () => {
    const glossary = [{ source: 'Runner', target: 'ランナー機能' }];
    expect(enforceGlossary('Runnerを有効にします。', 'Enable the Runner.', glossary)).toBe(
      'ランナー機能を有効にします。',
    );
  });

  it('replaces a CJK term inside running text', () => {
    const glossary = [{ source: '東京都庁', target: 'Tokyo Metropolitan Government Building' }];
    expect(
      enforceGlossary('We met at 東京都庁 today.', '今日は東京都庁で会いました。', glossary),
    ).toBe('We met at Tokyo Metropolitan Government Building today.');
    expect(enforceGlossary('在東京都庁開會', '東京都庁で会議', glossary)).toBe(
      '在Tokyo Metropolitan Government Building開會',
    );
  });

  it('escapes regular expression characters in terms', () => {
    const glossary = [
      { source: 'C++', target: 'C++ 言語' },
      { source: '.NET', target: 'ドットネット' },
      { source: 'foo(bar)', target: 'フー関数' },
    ];
    const source = 'C++ and .NET call foo(bar).';
    expect(enforceGlossary('C++と.NETがfoo(bar)を呼びます。', source, glossary)).toBe(
      'C++ 言語とドットネットがフー関数を呼びます。',
    );
    // `.` is not a wildcard: `xNET` is not `.NET`.
    expect(enforceGlossary('xNETです', source, glossary)).toBe('xNETです');
  });

  it('prefers the longer of two overlapping terms', () => {
    const glossary = [
      { source: 'Visual Studio', target: 'ビジュアルスタジオ' },
      { source: 'Visual Studio Code', target: 'VS Code' },
      { source: 'Studio', target: 'スタジオ' },
    ];
    const source = 'Open Visual Studio Code or Visual Studio in the Studio.';
    expect(
      enforceGlossary('Visual Studio CodeかVisual StudioをStudioで開きます。', source, glossary),
    ).toBe('VS Codeかビジュアルスタジオをスタジオで開きます。');
  });

  it('does not replace a source term again inside a target that contains it', () => {
    const glossary = [{ source: 'Go', target: 'Go 言語' }];
    const source = 'Write it in Go.';
    expect(enforceGlossary('Go 言語で書きます。', source, glossary)).toBe('Go 言語で書きます。');
    expect(enforceGlossary('Goで書きます。', source, glossary)).toBe('Go 言語で書きます。');
    expect(
      enforceGlossary(enforceGlossary('Goで書きます。', source, glossary), source, glossary),
    ).toBe('Go 言語で書きます。');
  });

  it('matches Latin terms as whole words and keeps the case', () => {
    const glossary = [{ source: 'Go', target: 'Go 言語' }];
    const source = 'Go is used at Google.';
    expect(enforceGlossary('GoはGoogleで使われています。', source, glossary)).toBe(
      'Go 言語はGoogleで使われています。',
    );
    expect(enforceGlossary('go と GO', source, glossary)).toBe('go と GO');
    expect(enforceGlossary('使用Go開發', source, glossary)).toBe('使用Go 言語開發');
  });

  it('never touches placeholder tags, their ids or their pairs', () => {
    const glossary = [
      { source: 'i0', target: 'BROKEN' },
      { source: 'span', target: 'BROKEN' },
      { source: 'Runner', target: 'ランナー機能' },
    ];
    const source = 'Open <i0>Runner</i0> in the <span>Runner</span> span i0 panel.';
    const answer = '<i0>Runner</i0>を<span>Runner</span>パネル i0 span で開きます。';
    const enforced = enforceGlossary(answer, source, glossary);
    expect(enforced).toBe(
      '<i0>ランナー機能</i0>を<span>ランナー機能</span>パネル BROKEN BROKEN で開きます。',
    );
    expect(placeholdersIntact(source, enforced)).toBe(true);
    // A cut-short token stays as it is too.
    expect(enforceGlossary('<i1 Runner', 'Runner <i1>x</i1>', glossary)).toBe('<i1 ランナー機能');
  });

  it('leaves terms that hold tag characters to the model', () => {
    const glossary = [
      { source: '<i0>', target: '<i1>' },
      { source: 'a<b', target: 'x' },
    ];
    expect(glossaryEntriesFor('<i0>a<b</i0>', glossary)).toEqual([]);
    expect(enforceGlossary('<i0>a<b</i0>', '<i0>a<b</i0>', glossary)).toBe('<i0>a<b</i0>');
  });

  it('returns the answer itself when nothing applies', () => {
    const answer = 'ランナーを有効にします。';
    expect(enforceGlossary(answer, 'Enable the Runner.', undefined)).toBe(answer);
    expect(enforceGlossary(answer, 'Enable the Runner.', [])).toBe(answer);
    // The term is not in this segment's source.
    expect(
      enforceGlossary('Cacheを消す', 'Clear it.', [{ source: 'Cache', target: 'キャッシュ' }]),
    ).toBe('Cacheを消す');
    expect(glossaryEntriesFor('x', [{ source: 'same', target: 'same' }])).toEqual([]);
  });
});

describe('GlossaryEnforcingEngine', () => {
  const glossary: GlossaryEntry[] = [{ source: 'Runner', target: 'ランナー機能' }];

  it('rewrites finished answers and passes streamed text and errors through', async () => {
    const inner = fakeEngine('plamo', [
      { id: 'a', textDelta: 'Runner' },
      { id: 'a', final: 'Runnerを有効化', engine: 'plamo' },
      { id: 'b', final: 'Enable the Runner.', error: true },
    ]);
    const engine = new GlossaryEnforcingEngine(inner);
    expect(engine.kind).toBe('plamo');
    const chunks = await collectChunks(
      engine.translate(
        [
          { id: 'a', text: 'Enable Runner' },
          { id: 'b', text: 'Enable the Runner.' },
        ],
        options({ glossary }),
      ),
    );
    expect(chunks).toEqual([
      { id: 'a', textDelta: 'Runner' },
      { id: 'a', final: 'ランナー機能を有効化', engine: 'plamo' },
      { id: 'b', final: 'Enable the Runner.', error: true },
    ]);
  });

  it('passes every chunk through untouched without a glossary', async () => {
    const chunk = { id: 'a', final: 'Runnerを有効化', engine: 'plamo' as const };
    const engine = new GlossaryEnforcingEngine(fakeEngine('plamo', [chunk]));
    const chunks = await collectChunks(engine.translate([{ id: 'a', text: 'Runner' }], options()));
    expect(chunks[0]).toBe(chunk);
  });

  it('stores the enforced answer, checked after the replacement', async () => {
    const store = new MemoryTranslationCacheStore();
    const cache = new TranslationCache(store);
    const source = 'Enable <i0>Runner</i0>.';
    const inner = fakeEngine('plamo', [
      { id: 'a', final: '<i0>Runner</i0>を有効にします。', engine: 'plamo' },
    ]);
    const engine = new CachingEngine(
      new GlossaryEnforcingEngine(inner),
      cache,
      'plamo-0.8b',
      'webgpu',
      (text, original) => placeholdersIntact(original, text),
    );
    const first = await collectChunks(
      engine.translate([{ id: 'a', text: source }], options({ glossary })),
    );
    expect(first.at(-1)?.final).toBe('<i0>ランナー機能</i0>を有効にします。');
    const second = await collectChunks(
      engine.translate([{ id: 'a', text: source }], options({ glossary })),
    );
    expect(inner.calls).toBe(1);
    expect(second.at(-1)?.final).toBe('<i0>ランナー機能</i0>を有効にします。');
    await cache.flush();
    expect(store.size).toBe(1);
  });
});
