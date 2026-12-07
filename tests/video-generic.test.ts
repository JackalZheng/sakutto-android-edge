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

  it('reads and masks a caption container that also holds a settings button', () => {
    document.body.innerHTML = `
      <div id="player">
        <video></video>
        <div class="captions">
          <span>The station opens at dawn.</span>
          <button aria-label="Settings" aria-haspopup="menu">…</button>
        </div>
      </div>
    `;
    expect(readGenericCaptionDom(document)).toBe('The station opens at dawn.');
    const video = document.querySelector('video') as HTMLVideoElement;
    maskGenericCaptionDom(document, video);
    const container = document.querySelector('.captions') as HTMLElement;
    const captionText = container.querySelector('span') as HTMLElement;
    const settings = container.querySelector('button') as HTMLElement;
    expect(captionText.hasAttribute('data-sakutto-native-caption')).toBe(true);
    expect(settings.hasAttribute('data-sakutto-native-caption')).toBe(false);
    // The container itself stays unmasked so the settings control is not hidden with it.
    expect(container.hasAttribute('data-sakutto-native-caption')).toBe(false);
  });

  it('leaves subtitle settings chrome inside the player unmasked', () => {
    document.body.innerHTML = `
      <div id="player">
        <video></video>
        <div class="captions">The station opens at dawn.</div>
        <div class="subtitle-settings-wrapper">
          <button class="subtitle-trigger" aria-haspopup="listbox">Subtitles</button>
          <ul class="subtitle-settings-menu" role="menu">
            <li class="subtitle-option" role="menuitem">Subtitles</li>
          </ul>
          <div class="caption-popup" role="listbox">
            <span class="subtitle-language">Japanese</span>
          </div>
        </div>
      </div>
    `;
    const video = document.querySelector('video') as HTMLVideoElement;
    maskGenericCaptionDom(document, video);
    expect(document.querySelector('.captions')?.hasAttribute('data-sakutto-native-caption')).toBe(
      true,
    );
    const menuNodes = document.querySelectorAll(
      '.subtitle-settings-wrapper, .subtitle-trigger, [role~="menu"], [role~="menuitem"], [role~="listbox"], .subtitle-language',
    );
    expect(menuNodes).toHaveLength(6);
    for (const node of menuNodes) {
      expect(node.hasAttribute('data-sakutto-native-caption')).toBe(false);
    }
    expect(document.querySelectorAll('[data-sakutto-native-caption]')).toHaveLength(1);
  });

  it('masks a caption under aria-haspopup="false"', () => {
    document.body.innerHTML = `
      <div id="player">
        <video></video>
        <div aria-haspopup="false">
          <div class="captions">The station opens at dawn.</div>
        </div>
      </div>
    `;
    const video = document.querySelector('video') as HTMLVideoElement;
    maskGenericCaptionDom(document, video);
    expect(document.querySelector('.captions')?.hasAttribute('data-sakutto-native-caption')).toBe(
      true,
    );
    expect(document.querySelectorAll('[data-sakutto-native-caption]')).toHaveLength(1);
  });

  it('reads the real caption when menu-like chrome comes first', () => {
    document.body.innerHTML = `
      <div class="subtitle-settings-wrapper">
        <ul class="subtitle-settings-menu" role="menu">
          <li class="subtitle-option" role="menuitem">Subtitles</li>
        </ul>
      </div>
      <div class="captions">The north window sells tickets.</div>
    `;
    expect(readGenericCaptionDom(document)).toBe('The north window sells tickets.');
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
