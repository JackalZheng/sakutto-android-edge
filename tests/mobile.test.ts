import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOBILE_MODEL_ID,
  isAndroidEdgeRuntime,
  isAndroidEdgeUserAgent,
  isAndroidRuntime,
  isAndroidRuntimeUserAgent,
  isEdgeUserAgent,
  isMobileModelAllowed,
  warmBeforePageCommand,
} from '@/shared/mobile';
import { edgeCommands } from '@/shared/manifest';

const EDGE_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36 EdgA/140.0.0.0';
const DESKTOP_EDGE_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0';
const CHROME_ANDROID_UA =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Mobile Safari/537.36';

describe('Edge for Android mobile target', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('warms before a page command on a desktop runtime', () => {
    expect(warmBeforePageCommand()).toBe(true);
  });

  it('skips the warm-up on a coarse-pointer runtime', () => {
    vi.stubGlobal('window', {
      matchMedia: (query: string) => ({ matches: query === '(pointer: coarse)' }),
    });
    expect(warmBeforePageCommand()).toBe(false);
  });

  it('skips the warm-up in Edge for Android', () => {
    vi.stubGlobal('navigator', { userAgent: EDGE_ANDROID_UA });
    expect(warmBeforePageCommand()).toBe(false);
  });

  it('warms on a fine-pointer runtime', () => {
    vi.stubGlobal('window', {
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal('navigator', { userAgent: DESKTOP_EDGE_UA, maxTouchPoints: 0 });
    expect(warmBeforePageCommand()).toBe(true);
  });
  it('detects Edge on Android from the EdgA token', () => {
    expect(isAndroidEdgeUserAgent(EDGE_ANDROID_UA)).toBe(true);
    expect(isAndroidEdgeUserAgent(DESKTOP_EDGE_UA)).toBe(false);
    expect(isAndroidEdgeUserAgent(CHROME_ANDROID_UA)).toBe(false);
    expect(isEdgeUserAgent(DESKTOP_EDGE_UA)).toBe(true);
  });

  it('counts any Android browser (no EdgA, e.g. Quetta) as the Android runtime', () => {
    expect(isAndroidRuntimeUserAgent(CHROME_ANDROID_UA)).toBe(true);
    expect(isAndroidRuntimeUserAgent(EDGE_ANDROID_UA)).toBe(true);
    expect(isAndroidRuntimeUserAgent(DESKTOP_EDGE_UA)).toBe(false);
    expect(isAndroidRuntimeUserAgent(DESKTOP_EDGE_UA, { platform: 'Android' })).toBe(true);
    vi.stubGlobal('navigator', { userAgent: CHROME_ANDROID_UA });
    expect(isAndroidRuntime()).toBe(true);
    expect(isAndroidEdgeRuntime()).toBe(true);
    vi.stubGlobal('navigator', { userAgent: DESKTOP_EDGE_UA });
    expect(isAndroidRuntime()).toBe(false);
    expect(isAndroidEdgeRuntime()).toBe(false);
  });

  it('keeps 0.8B as the mobile default and allows every catalog model (1.3.0)', () => {
    expect(MOBILE_MODEL_ID).toBe('plamo-3-translate-0.8b-q4_k_m');
    expect(isMobileModelAllowed('plamo-3-translate-0.8b-q4_k_m')).toBe(true);
    expect(isMobileModelAllowed('plamo-3-translate-2b-q4_k_m')).toBe(true);
    expect(isMobileModelAllowed('hy-mt2-1.8b-q4_k_m')).toBe(true);
    expect(isMobileModelAllowed('qwen3-0.6b-q4_k_m')).toBe(true);
    expect(isMobileModelAllowed('nope' as never)).toBe(false);
  });

  it('declares Edge commands with the Chrome suggested keys', () => {
    const commands = edgeCommands();
    expect(Object.keys(commands).sort()).toEqual([
      'toggle-bilingual',
      'translate-compose',
      'translate-page',
      'translate-pdf',
      'translate-selection',
    ]);
    expect(commands['translate-page'].suggested_key).toEqual({ default: 'Alt+A', mac: 'Alt+A' });
    expect(commands['toggle-bilingual'].suggested_key).toEqual({ default: 'Alt+B', mac: 'Alt+B' });
    expect(commands['translate-selection'].suggested_key).toEqual({
      default: 'Alt+S',
      mac: 'Alt+S',
    });
    expect(commands['translate-compose'].suggested_key).toEqual({ default: 'Alt+T', mac: 'Alt+T' });
    for (const command of Object.values(commands)) {
      expect(typeof command.description).toBe('string');
    }
  });
});
