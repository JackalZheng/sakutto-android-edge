// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('wxt/browser', () => ({
  browser: {
    i18n: {
      getMessage: () => '',
    },
  },
}));
import {
  ComposeController,
  composeShadow,
  type ComposeLabels,
  type ComposePreferences,
} from '@/dom/compose';
import { FloatingActionButton, FAB_DRAG_PX } from '@/dom/fab';
import { FLOATING_CONTROL_OPACITY_CSS, SAKUTTO_FAB_REST_OPACITY } from '@/dom/floating-opacity';
import { PageOverlay, uiShadow, type OverlayLabels } from '@/dom/overlay';
import type { PageEngine } from '@/dom/session';

function pointer(type: string, init: PointerEventInit): PointerEvent {
  return new window.PointerEvent(type, {
    bubbles: true,
    cancelable: true,
    button: 0,
    pointerId: 7,
    ...init,
  });
}

const overlayLabels: OverlayLabels = {
  original: 'Original',
  chromeNote: 'Built-in',
  machine: 'Machine translation.',
  selectionPending: 'Translating…',
  selectionFailed: 'Could not translate this selection.',
  selectionTitle: 'Selected text',
  selectionIcon: 'Translate the selection',
  selectionResize: 'Resize',
  selectionCopy: 'Copy',
  selectionCopied: 'Copied',
  selectionCopyFailed: 'Could not copy.',
  close: 'Close',
  barHide: 'Hide',
  barHidden: 'Hidden',
  bilingualOn: 'Bilingual',
  replaceOn: 'Replace',
  barLabel: 'Progress',
  barProgress: (done, total) => `${String(done)} / ${String(total)}`,
  barRate: (tokens, segments) => `${tokens} ${segments}`,
  barDone: 'Done',
  barPartial: (blocks) => String(blocks),
  barOriginal: 'Original',
  barAlways: 'Always',
  barAlwaysOn: 'Always on',
};

const composeLabels: ComposeLabels = {
  title: 'Input translation',
  icon: 'Translate what you are writing',
  replace: 'Replace',
  undo: 'Restore',
  close: 'Close',
  pending: 'Translating…',
  failed: 'Could not translate.',
  empty: 'Type something.',
  tooLong: 'Too long.',
  swap: 'Switch direction',
  replaced: 'Replaced.',
  stale: 'Paused.',
  setup: 'Not ready.',
  loading: 'Loading.',
  ineligible: 'Cannot translate this field.',
  openSetup: 'Open setup',
  target: 'Target',
  autoSource: 'Auto',
  replaceHint: (compose, enter) => `${compose} / ${enter}`,
  langPair: (source, target) => `${source} → ${target}`,
  into: (language) => language,
  chromeOnly: (language) => language,
  placementMenu: 'Position',
  placementSite: 'This site',
  placementFollowSettings: 'All sites',
  placementReset: 'Reset',
  placementHandle: 'Drag',
  placementLabel: () => 'Above',
};

const composePrefs: ComposePreferences = {
  targetLanguage: 'ja',
  form: 'polite',
  enabled: true,
  uiLanguage: 'en',
  showIcon: true,
  readiness: 'ready',
  explicitTarget: false,
  instantReplace: false,
  replaceShortcut: 'Alt+T',
  placement: 'above',
  sitePlacement: null,
  freePoint: null,
};

function immediate(): PageEngine {
  return {
    async *translate(segments) {
      for (const segment of segments) {
        yield { id: segment.id, final: `訳:${segment.text}`, engine: 'plamo' };
      }
    },
  };
}

describe('floating control opacity', () => {
  const cleanups: Array<() => void> = [];

  afterEach(() => {
    for (const cleanup of cleanups) cleanup();
    cleanups.length = 0;
    document.body.innerHTML = '';
    vi.useRealTimers();
  });

  it('rests at 60% and drops the fade when motion is reduced', () => {
    expect(SAKUTTO_FAB_REST_OPACITY).toBe(0.6);
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('--sakutto-fab-rest-opacity: 0.6');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('opacity 150ms ease');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('prefers-reduced-motion: reduce');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('transition: none');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('button.is-pressed');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('button.is-dragging');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('button.is-open');
    expect(FLOATING_CONTROL_OPACITY_CSS).toContain('@media (hover: hover)');
    expect(FLOATING_CONTROL_OPACITY_CSS).toMatch(
      /@media \(forced-colors: active\) \{\s*button \{ opacity: 1; \}\s*\}/,
    );
    const hoverOnly = FLOATING_CONTROL_OPACITY_CSS.match(
      /@media \(hover: hover\) \{([\s\S]*?)\n\}/,
    );
    expect(hoverOnly?.[1]).toContain('button:hover');
    expect(hoverOnly?.[1]).toContain(':host(:hover) button');
    expect(hoverOnly?.[1]).not.toContain(':focus');
    expect(hoverOnly?.[1]).not.toContain(':active');
    expect(hoverOnly?.[1]).not.toContain('is-pressed');
  });

  it('marks the floating button pressed, dragged, and open', () => {
    vi.useFakeTimers();
    const fab = new FloatingActionButton(document, 'Translate', {
      onTap: () => undefined,
      onLongPress: () => undefined,
    });
    cleanups.push(() => fab.destroy());
    const button = uiShadow(document.querySelector('sakutto-fab'))?.querySelector('button');
    if (!(button instanceof HTMLButtonElement)) throw new Error('missing fab button');
    const style = uiShadow(document.querySelector('sakutto-fab'))?.querySelector('style');
    expect(style?.textContent).toContain('--sakutto-fab-rest-opacity: 0.6');
    expect(style?.textContent).toContain('prefers-reduced-motion: reduce');

    button.dispatchEvent(pointer('pointerdown', { clientX: 20, clientY: 20 }));
    expect(button.classList.contains('is-pressed')).toBe(true);
    button.dispatchEvent(pointer('pointermove', { clientX: 20 + FAB_DRAG_PX + 4, clientY: 20 }));
    expect(button.classList.contains('is-dragging')).toBe(true);
    button.dispatchEvent(pointer('pointerup', { clientX: 40, clientY: 20 }));
    expect(button.classList.contains('is-pressed')).toBe(false);
    expect(button.classList.contains('is-dragging')).toBe(false);

    fab.setMenuOpen(true);
    expect(button.classList.contains('is-open')).toBe(true);
    fab.setMenuOpen(false);
    expect(button.classList.contains('is-open')).toBe(false);
  });

  it('marks the selection icon pressed and open while its popup is showing', () => {
    const overlay = new PageOverlay(document, overlayLabels);
    cleanups.push(() => overlay.destroy());
    const button = uiShadow(document.querySelector('sakutto-select'))?.querySelector('button');
    if (!(button instanceof HTMLButtonElement)) throw new Error('missing selection icon');
    const style = uiShadow(document.querySelector('sakutto-select'))?.querySelector('style');
    expect(style?.textContent).toContain('--sakutto-fab-rest-opacity: 0.6');
    expect(style?.textContent).toContain('prefers-reduced-motion: reduce');

    button.dispatchEvent(pointer('pointerdown', { clientX: 8, clientY: 8 }));
    expect(button.classList.contains('is-pressed')).toBe(true);
    button.dispatchEvent(pointer('pointerup', { clientX: 8, clientY: 8 }));
    expect(button.classList.contains('is-pressed')).toBe(false);

    overlay.showSelection(new DOMRect(12, 12, 40, 16), 'Hello', 'plamo', false, 'ja');
    expect(button.classList.contains('is-open')).toBe(true);
    overlay.hideSelection();
    expect(button.classList.contains('is-open')).toBe(false);
  });

  it('marks the input translation button pressed and open with its panel', async () => {
    vi.stubGlobal('browser', undefined);
    document.body.innerHTML = '<textarea id="box">See you tomorrow.</textarea>';
    const field = document.querySelector('#box');
    if (!(field instanceof HTMLTextAreaElement)) throw new Error('missing textarea');
    const controller = new ComposeController(document, {
      engine: immediate(),
      labels: composeLabels,
      preferences: composePrefs,
      previewMs: 20,
    });
    cleanups.push(() => controller.destroy());
    field.focus();
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    const writeShadow = composeShadow(document.querySelector('sakutto-write'));
    const button = writeShadow?.querySelector('button');
    if (!(button instanceof HTMLButtonElement)) throw new Error('missing compose icon');
    const style = writeShadow?.querySelector('style');
    expect(style?.textContent).toContain('--sakutto-fab-rest-opacity: 0.6');
    expect(style?.textContent).toContain('prefers-reduced-motion: reduce');

    button.dispatchEvent(pointer('pointerdown', { clientX: 4, clientY: 4 }));
    expect(button.classList.contains('is-pressed')).toBe(true);
    button.dispatchEvent(pointer('pointerup', { clientX: 4, clientY: 4 }));
    expect(button.classList.contains('is-pressed')).toBe(false);

    controller.handleShortcut();
    await vi.waitFor(() => {
      expect(composeShadow(document.querySelector('sakutto-compose'))?.textContent).toContain(
        '訳:See you tomorrow.',
      );
    });
    expect(button.classList.contains('is-open')).toBe(true);
    const more = composeShadow(document.querySelector('sakutto-compose'))?.querySelector(
      'button.more',
    );
    if (!(more instanceof HTMLButtonElement)) throw new Error('missing compose menu');
    more.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    expect(button.classList.contains('is-open')).toBe(true);
  });
});
