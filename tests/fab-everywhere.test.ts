import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { shouldInjectOnLoad } from '@/background/page-actions';
import {
  DEFAULT_SETTINGS,
  fabEverywhereEnabled,
  normalizeSettings,
  shouldMountFloatingButton,
} from '@/shared/settings';

const CONSENT = {
  license: 'plamo-community',
  version: '2026-11-05',
  notice: '2026-11-06',
  acceptedAt: '2026-11-20T00:00:00.000Z',
  ageNoticeShown: true,
} as const;

describe('floating button on every site', () => {
  it('is on by default, and an older stored record without the field turns it on', () => {
    expect(DEFAULT_SETTINGS.fabEverywhere).toBe(true);
    const stored = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
    delete stored.fabEverywhere;
    expect(normalizeSettings(stored, 'en').fabEverywhere).toBe(true);
    expect(normalizeSettings({ ...stored, fabEverywhere: false }, 'en').fabEverywhere).toBe(false);
  });

  it('injects on every page load on a touch runtime once the license is accepted', () => {
    const settings = { fabEverywhere: true, consent: CONSENT };
    expect(shouldInjectOnLoad({ rule: { auto: 'ask' }, settings, touch: true })).toBe(true);
  });

  it('respects the switch, a site set to never, consent, and desktop', () => {
    const settings = { fabEverywhere: true, consent: CONSENT };
    expect(
      shouldInjectOnLoad({
        rule: { auto: 'ask' },
        settings: { ...settings, fabEverywhere: false },
        touch: true,
      }),
    ).toBe(false);
    expect(shouldInjectOnLoad({ rule: { auto: 'never' }, settings, touch: true })).toBe(false);
    expect(
      shouldInjectOnLoad({
        rule: { auto: 'ask' },
        settings: { ...settings, consent: null },
        touch: true,
      }),
    ).toBe(false);
    expect(shouldInjectOnLoad({ rule: { auto: 'ask' }, settings, touch: false })).toBe(false);
  });

  it('still injects auto-translate sites everywhere', () => {
    expect(shouldInjectOnLoad({ rule: { auto: 'always' }, settings: null, touch: false })).toBe(
      true,
    );
  });

  it('keeps the desktop switch off unless the stored record turned it on', () => {
    expect(DEFAULT_SETTINGS.fabEverywhereDesktop).toBe(false);
    const stored = { ...DEFAULT_SETTINGS } as Record<string, unknown>;
    delete stored.fabEverywhereDesktop;
    expect(normalizeSettings(stored, 'en').fabEverywhereDesktop).toBe(false);
    expect(normalizeSettings(stored, 'en').fabEverywhere).toBe(true);
    expect(
      normalizeSettings({ ...stored, fabEverywhereDesktop: true }, 'en').fabEverywhereDesktop,
    ).toBe(true);
    expect(fabEverywhereEnabled(DEFAULT_SETTINGS, true)).toBe(true);
    expect(fabEverywhereEnabled(DEFAULT_SETTINGS, false)).toBe(false);
    expect(fabEverywhereEnabled({ fabEverywhere: true, fabEverywhereDesktop: true }, false)).toBe(
      true,
    );
    expect(fabEverywhereEnabled({ fabEverywhere: false, fabEverywhereDesktop: false }, true)).toBe(
      false,
    );
  });

  it('does not inject desktop pages from the Android load path, even with the desktop switch on', () => {
    const settings = { fabEverywhere: true, fabEverywhereDesktop: true, consent: CONSENT };
    expect(shouldInjectOnLoad({ rule: { auto: 'ask' }, settings, touch: false })).toBe(false);
  });

  it('mounts on a touch runtime whenever the content script is running', () => {
    const off = { fabEverywhere: false, fabEverywhereDesktop: false, consent: null };
    expect(shouldMountFloatingButton(off, true)).toBe(true);
    expect(shouldMountFloatingButton(null, true)).toBe(true);
    expect(shouldMountFloatingButton(off, true, { auto: 'never' })).toBe(true);
    expect(
      shouldMountFloatingButton({ ...off, fabEverywhere: true, consent: CONSENT }, true, {
        auto: 'ask',
      }),
    ).toBe(true);
    // The load-time switch only stops injection. A button already on the page stays.
    expect(shouldMountFloatingButton(off, true, { auto: 'ask' })).toBe(true);
  });

  it('mounts on desktop only with the switch, consent, and a host that is not never', () => {
    const settings = { fabEverywhere: true, fabEverywhereDesktop: true, consent: CONSENT };
    expect(shouldMountFloatingButton(settings, false)).toBe(true);
    expect(shouldMountFloatingButton(settings, false, { auto: 'ask' })).toBe(true);
    expect(shouldMountFloatingButton(settings, false, { auto: 'always' })).toBe(true);
    expect(shouldMountFloatingButton({ ...settings, consent: null }, false)).toBe(false);
    expect(shouldMountFloatingButton({ ...settings, fabEverywhereDesktop: false }, false)).toBe(
      false,
    );
    expect(shouldMountFloatingButton(null, false, { auto: 'ask', explicitActivation: true })).toBe(
      false,
    );
    expect(shouldMountFloatingButton(settings, false, { auto: 'never' })).toBe(false);
    expect(
      shouldMountFloatingButton(settings, false, { auto: 'never', explicitActivation: false }),
    ).toBe(false);
    expect(
      shouldMountFloatingButton(settings, false, { auto: 'never', explicitActivation: true }),
    ).toBe(true);
    // An explicit look does not bypass the switch or the license.
    expect(
      shouldMountFloatingButton({ ...settings, fabEverywhereDesktop: false }, false, {
        auto: 'never',
        explicitActivation: true,
      }),
    ).toBe(false);
    expect(
      shouldMountFloatingButton({ ...settings, consent: null }, false, {
        auto: 'ask',
        explicitActivation: true,
      }),
    ).toBe(false);
  });

  it('follows live changes to the desktop switch, consent, and the site rule', () => {
    let settings: {
      fabEverywhere: boolean;
      fabEverywhereDesktop: boolean;
      consent: typeof CONSENT | null;
    } = { fabEverywhere: true, fabEverywhereDesktop: true, consent: CONSENT };
    let auto: 'ask' | 'always' | 'never' = 'ask';
    let explicitActivation = false;
    const visible = (touch: boolean): boolean =>
      shouldMountFloatingButton(settings, touch, { auto, explicitActivation });

    expect(visible(false)).toBe(true);
    settings = { ...settings, fabEverywhereDesktop: false };
    expect(visible(false)).toBe(false);
    settings = { ...settings, fabEverywhereDesktop: true };
    expect(visible(false)).toBe(true);
    settings = { ...settings, consent: null };
    expect(visible(false)).toBe(false);
    settings = { ...settings, consent: CONSENT };
    expect(visible(false)).toBe(true);
    auto = 'never';
    expect(visible(false)).toBe(false);
    explicitActivation = true;
    expect(visible(false)).toBe(true);
    auto = 'ask';
    explicitActivation = false;
    expect(visible(false)).toBe(true);

    settings = { fabEverywhere: false, fabEverywhereDesktop: false, consent: null };
    auto = 'never';
    expect(visible(true)).toBe(true);
  });

  it('refreshes the live button from the touch predicate, settings, the site rule, and an explicit activation', () => {
    const source = readFileSync(new URL('../src/content/main.ts', import.meta.url), {
      encoding: 'utf8',
    });
    expect(source).toContain('function floatingButtonVisible(');
    expect(source).toContain('shouldMountFloatingButton(settings, isTouchRuntime(),');
    expect(source).not.toContain('isAndroidEdgeRuntime(');
    expect(source).toContain(
      'showFab: floatingButtonVisible(settings, rule.auto, explicitActivationSeen)',
    );
    expect(source).toContain(
      'floatingButtonVisible(liveSettings, liveRule.auto, explicitActivationSeen)',
    );

    const activation = source.slice(
      source.indexOf('const markExplicitPageActivation'),
      source.indexOf('const pageCommandBridge'),
    );
    expect(activation.indexOf('explicitActivationSeen = true')).toBeGreaterThanOrEqual(0);
    expect(activation.indexOf('explicitActivationSeen = true')).toBeLessThan(
      activation.indexOf('syncFloatingButton?.()'),
    );

    const stored = source.slice(
      source.indexOf('const applyStored'),
      source.indexOf('unsubscribeSettings = subscribeSettings'),
    );
    expect(stored.indexOf('liveRule = nextRule')).toBeGreaterThanOrEqual(0);
    expect(stored.indexOf('liveRule = nextRule')).toBeLessThan(
      stored.indexOf('syncFloatingButton?.()'),
    );
    expect(stored).toContain('syncSelectionSuppression()');
  });

  it('does not revoke permission from the sub-switch, and denial is a status hint', () => {
    const app = readFileSync(new URL('../src/entrypoints/options/App.svelte', import.meta.url), {
      encoding: 'utf8',
    });
    const change = app.slice(
      app.indexOf('function changeFabEverywhere'),
      app.indexOf('let grantSeen'),
    );
    expect(change).toContain('updateSettings');
    expect(change).not.toContain('permissions.remove');
    expect(change).not.toContain('revokeAllSitesAccess');
    expect(change).not.toContain('requestAllSitesAccess');
    expect(change).not.toContain('permissions.request');

    const allSites = readFileSync(
      new URL('../src/entrypoints/options/AllSitesSetting.svelte', import.meta.url),
      { encoding: 'utf8' },
    );
    expect(allSites).toContain('data-sakutto="all-sites-denied"');
    expect(allSites).toContain('role="status"');
    expect(allSites).not.toContain('role="alert"');
    expect(allSites).not.toContain('setting-error');
    expect(allSites).toContain('beginUserRevoke()');

    const popup = readFileSync(new URL('../src/entrypoints/popup/App.svelte', import.meta.url), {
      encoding: 'utf8',
    });
    const grant = popup.slice(
      popup.indexOf('function grantAllSites'),
      popup.indexOf('async function refreshSettings'),
    );
    const beforeRequest = grant
      .slice(0, grant.indexOf('requestAllSitesAccess'))
      .replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '')
      .replace(/\bawait\s*$/, '');
    expect(beforeRequest).not.toMatch(/\bawait\b/);
    expect(grant).toContain('const granted = await requestAllSitesAccess()');
    expect(popup).toContain('role="status"');
    expect(popup).toContain("t('fabEverywhereGrantFailed')");
    expect(popup).not.toContain('role="alert">{t(\'fabEverywhereGrantFailed\')}');

    const removed = app.slice(
      app.indexOf('let grantSeen'),
      app.indexOf('async function changeGpuProfile'),
    );
    expect(removed).toContain('permissionRemoved = true');
    expect(removed).not.toContain('updateSettings');
    expect(removed).not.toContain('fabEverywhere: false');
    expect(removed).not.toContain('fabEverywhereDesktop: false');
    expect(app).toContain("t('allSitesPermissionRemoved')");
    expect(app).toContain('aria-labelledby="fab-everywhere-label"');
    expect(app).toContain('id="fab-everywhere-help"');
    expect(app).toContain('id="fab-everywhere-needs"');
  });
});
