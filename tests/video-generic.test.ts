// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { maskGenericCaptionDom, readGenericCaptionDom } from '@/captions/generic';

describe('generic caption DOM', () => {
  afterEach(() => {
    document.documentElement.innerHTML = '<head></head><body></body>';
  });

  it('returns one caption-like node and never joins a neighbour', () => {
    document.body.innerHTML = `
      <video></video>
      <div class="captions">The north window sells tickets.</div>
      <div class="subtitles">a red train waits at platform two.</div>
    `;
    expect(readGenericCaptionDom(document)).toBe('The north window sells tickets.');
  });

  it('drops target-language text so Japanese cannot leak into the source', () => {
    document.body.innerHTML = `
      <div class="caption">北側窓口では予約不要の切符を売っています。</div>
      <div class="captions">The north window sells tickets.</div>
    `;
    expect(readGenericCaptionDom(document, { targetLanguage: 'ja' })).toBe(
      'The north window sells tickets.',
    );
    expect(readGenericCaptionDom(document, { targetLanguage: 'ja' })).not.toMatch(/北側|切符|予約/);
  });

  it('leaves a subtitle settings menu inside the player unmasked', () => {
    document.body.innerHTML = `
      <div id="player">
        <video></video>
        <div class="captions">The station opens at dawn.</div>
        <ul class="subtitle-settings-menu" role="menu">
          <li class="subtitle-option" role="menuitem">Subtitles</li>
        </ul>
        <div class="caption-listbox" role="listbox">
          <div class="caption-option">English</div>
        </div>
        <div class="caption-popup" aria-haspopup="listbox">
          <span class="subtitle-language">Japanese</span>
        </div>
      </div>
    `;
    const video = document.querySelector('video') as HTMLVideoElement;
    maskGenericCaptionDom(document, video);
    expect(document.querySelector('.captions')?.hasAttribute('data-sakutto-native-caption')).toBe(
      true,
    );
    const menuNodes = document.querySelectorAll(
      '[role="menu"], [role="menuitem"], [role="listbox"], [aria-haspopup], .subtitle-language',
    );
    expect(menuNodes).toHaveLength(5);
    for (const node of menuNodes) {
      expect(node.hasAttribute('data-sakutto-native-caption')).toBe(false);
    }
    expect(document.querySelectorAll('[data-sakutto-native-caption]')).toHaveLength(1);
  });

  it('ignores the overlay host and player controls', () => {
    document.body.innerHTML = `
      <sakutto-captions class="caption">駅は夜明けに開きます。</sakutto-captions>
      <button class="subtitle">CC</button>
      <div class="captions">The station opens at dawn.</div>
    `;
    expect(readGenericCaptionDom(document, { targetLanguage: 'ja' })).toBe(
      'The station opens at dawn.',
    );
  });
});
