// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageSession, preferencesFor, type PageEngine } from '@/dom/session';
import {
  TRANSLATION_REVEALS,
  createDefaultSettings,
  normalizeSettings,
  type TranslationReveal,
} from '@/shared/settings';

/**
 * `translationReveal` ("how page translations appear": sentence / smooth / stream) must
 * reach the page session unchanged, and each value must change what the page shows while
 * a block is still being decoded.
 */

const labels = new Proxy(
  {},
  { get: (_target, key) => (typeof key === 'string' && key.startsWith('bar') ? () => '' : '') },
) as never;

const FINAL = '第一文です。第二文です。第三文です。第四文です。';
/**
 * Three characters per token, 60 ms per token: a block is finished in about half a second,
 * well inside the time after which 'smooth' gives up holding the source back and streams
 * (`decodesSlowly` in src/dom/session.ts). Slower decoding is a documented fallback, not this test.
 */
const TOKEN_MS = 60;
const sessions: PageSession[] = [];

afterEach(() => {
  for (const session of sessions.splice(0)) session.dispose();
  document.body.innerHTML = '';
  vi.useRealTimers();
});

/** Runs one paragraph through the session and returns every text the page showed for it. */
async function pageWrites(
  reveal: TranslationReveal,
  y: number,
  tokenMs = TOKEN_MS,
): Promise<string[]> {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance', 'Date'] });
  document.documentElement.lang = 'en';
  document.body.innerHTML =
    '<p>One source sentence. Two source sentence. Three source sentence.</p>';
  const block = document.querySelector('p');
  if (!block) throw new Error('missing paragraph');
  block.getBoundingClientRect = () => new DOMRect(0, y, 300, 100);
  const engine: PageEngine = {
    translate: async function* (segments, options) {
      for (const segment of segments) {
        for (let at = 3; at < FINAL.length; at += 3) {
          await new Promise((resolve) => setTimeout(resolve, tokenMs));
          if (options.signal.aborted) return;
          yield { id: segment.id, textDelta: FINAL.slice(at - 3, at), engine: 'plamo' as const };
        }
        yield { id: segment.id, final: FINAL, engine: 'plamo' as const };
      }
    },
  };
  const settings = normalizeSettings(
    { ...createDefaultSettings('en'), targetLanguage: 'ja', translationReveal: reveal },
    'en',
  );
  const session = new PageSession(document, {
    engine,
    labels,
    preferences: preferencesFor(settings, { host: 'example.com', auto: 'ask' }, 'example.com'),
    scheduleFrame: (callback) => {
      setTimeout(callback, 16);
    },
    debounceMs: 20,
  });
  sessions.push(session);
  void session.translate();
  const writes: string[] = [];
  for (let elapsed = 0; elapsed < 60_000; elapsed += 50) {
    await vi.advanceTimersByTimeAsync(50);
    const text = block.textContent ?? '';
    if (!text.startsWith('One source') && writes.at(-1) !== text) writes.push(text);
    if (text === FINAL) break;
  }
  return writes;
}

describe('translationReveal setting', () => {
  it('keeps every stored value and hands it to the page session', () => {
    for (const reveal of TRANSLATION_REVEALS) {
      const settings = normalizeSettings(
        { ...createDefaultSettings('zh-TW'), translationReveal: reveal },
        'zh-TW',
      );
      expect(settings.translationReveal).toBe(reveal);
      expect(preferencesFor(settings, { host: 'a.example', auto: 'ask' }, 'a.example').reveal).toBe(
        reveal,
      );
    }
  });

  it('smooth: the block keeps its source and is swapped once, finished', async () => {
    const writes = await pageWrites('smooth', 0);
    expect(writes).toEqual([FINAL]);
  });

  it('stream: text grows with every decoded chunk', async () => {
    const writes = await pageWrites('stream', 0);
    expect(writes.length).toBeGreaterThan(3);
    expect(writes.slice(0, -1).some((text) => !text.endsWith('。'))).toBe(true);
    expect(writes.at(-1)).toBe(FINAL);
  });

  it('sentence: below the fold only whole sentences are written', async () => {
    const writes = await pageWrites('sentence', 1500);
    expect(writes.length).toBeGreaterThan(1);
    for (const text of writes) expect(text.endsWith('。')).toBe(true);
    expect(writes.at(-1)).toBe(FINAL);
  });

  it('smooth streams like stream mode when decoding is slow (by design)', async () => {
    // Past the slow-decode limit the reader would see no sign of progress, so 'smooth'
    // writes the decoded text. On a slow CPU or phone every block takes this path.
    const writes = await pageWrites('smooth', 0, 1500);
    expect(writes.length).toBeGreaterThan(3);
  });

  it('the three modes are told apart by what the page shows', async () => {
    const shown = {
      smooth: await pageWrites('smooth', 1500),
      sentence: await pageWrites('sentence', 1500),
      stream: await pageWrites('stream', 1500),
    };
    const counts = [shown.smooth.length, shown.sentence.length, shown.stream.length];
    // smooth < sentence < stream
    expect(counts[0]).toBeLessThan(counts[1]!);
    expect(counts[1]).toBeLessThan(counts[2]!);
  });
});
