<script lang="ts">
  import { readRuntimeLastError } from '@/shared/runtime-last-error';
  import { onMount } from 'svelte';
  import { browser } from 'wxt/browser';
  import { DEFAULT_MODEL_ID, HIGH_QUALITY_MODEL_ID, getModel } from '@/engine/model/catalog';
  import { sharedFolderSettingsHref } from '@/engine/model/folder-offer';
  import { shouldSuggestHighQuality } from '@/engine/model/suggestion';
  import {
    modelNeedsDownload,
    sharedFolderNeedsUserAction,
    shouldShowModelDownloadGate,
    translationStartBlocked,
    type EngineStatus,
    type ModelStatus,
  } from '@/shared/engine-status';
  import { sharedFolderNeedsPermission } from '@/engine/model/folder-status';
  import {
    queryStoredFolderPermission,
    sharedFolderPickerAvailable,
  } from '@/engine/model/shared-folder';
  import { hasLicenseConsent } from '@/shared/agreement';
  import { openOrFocusExtensionTab } from '@/shared/extension-tabs';
  import { currentUiLanguage, t, type MessageKey } from '@/shared/i18n';
  import {
    isModelProgressMessage,
    requestEngineStatus,
    requestEngineWarm,
    requestModelDownload,
    requestResumeFolderGrantPending,
    requestPageCommand,
    requestPageState,
    requestQualitySample,
    requestShortcutSnapshot,
    type PageViewState,
    type ShortcutQueryResult,
  } from '@/shared/messages';
  import { ensureContentScript } from '@/shared/page-bridge';
  import type { QualitySample } from '@/shared/quality';
  import { DEFAULT_SETTINGS, type Settings } from '@/shared/settings';
  import { loadSettings, saveSettings, subscribeSettings } from '@/shared/storage';
  import { readFolderGrantPending } from '@/shared/folder-grant-pending';
  import {
    isPdfInspectResult,
    isPdfOpenResult,
    looksLikePdfUrl,
    type PdfInspectRequest,
    type PdfOpenRequest,
    type PdfOpenReason,
  } from '@/shared/pdf';
  import {
    loadSiteRule,
    pageHost,
    siteAccessOrigins,
    saveSiteRule,
    subscribeSiteRules,
    type SiteRule,
  } from '@/dom/sites';
  import { hostMatchesCaptionCustom } from '@/captions/custom-hosts';
  import {
    isCaptionAutoHost,
    resolveCaptionToggle,
    settleCaptionEnableIntent,
  } from '@/captions/sites';
  import {
    allSitesGrantCoversOrigins,
    hasAllSitesAccess,
    requestAllSitesAccess,
    syncAllSitesContentScripts,
  } from '@/dom/all-sites';
  import {
    clearMailEnableIntent,
    hasMailOriginAccess,
    isMailHost,
    markMailEnableIntent,
    requestMailHostAccess,
    settleMailEnableIntent,
    syncMailContentScripts,
  } from '@/dom/mail-sites';
  import { hasBuiltInTranslatorUi } from '@/shared/browser';
  import {
    effectivePageTarget,
    isChromeOnlyLanguage,
    type TargetLanguage,
  } from '@/shared/languages';
  import { advanceModelStatus } from '@/shared/model-progress';
  import { openShortcutEditor } from '@/shared/shortcut-editor';
  import {
    SHORTCUT_COMMANDS,
    ariaShortcut,
    boundShortcut,
    defaultShortcuts,
    displayShortcut,
    type ShortcutCommand,
  } from '@/shared/shortcuts';
  import { SHARED_FOLDER_CHANGED_EVENT } from '@/engine/model/folder-offer';
  import { FOLDER_PERMISSION_ERROR } from '@/engine/model/folder-permission';
  import { readDeviceHeadroom, type DeviceHeadroom } from '@/ui/device-headroom';
  import LanguageField from '@/ui/LanguageField.svelte';
  import { runtimeLabel } from '@/ui/runtime-label';

  type SettingsError = 'load' | 'save' | null;

  /** The same command descriptions as the Settings list and the browser's shortcut page. */
  const SHORTCUT_ROWS: readonly { label: MessageKey; command: ShortcutCommand }[] = [
    { label: 'commandTranslate', command: 'translate-page' },
    { label: 'commandBilingual', command: 'toggle-bilingual' },
    { label: 'commandSelection', command: 'translate-selection' },
    { label: 'commandCompose', command: 'translate-compose' },
  ];

  const DISPLAY_OPTIONS = ['replace', 'bilingual'] as const;

  let settings = $state<Settings | null>(null);
  let settingsError = $state<SettingsError>(null);
  let uiLanguage = $state(currentUiLanguage());
  let tabId = $state<number | undefined>(undefined);
  let pageUrl = $state('');
  let host = $state<string | null>(null);
  let rule = $state<SiteRule | null>(null);
  let view = $state<PageViewState | null>(null);
  let pageReady = $state(false);
  /** False until the first look at the tab, so the page note does not flash before the button. */
  let pageKnown = $state(false);
  let pageMessage = $state<'ready' | 'unsupported' | 'unread'>('unsupported');
  let commandBusy = $state(false);
  let permissionError = $state(false);
  let captionPermissionError = $state(false);
  let mailAccessGranted = $state<boolean | null>(null);
  let mailPermissionError = $state(false);
  let mailPermissionBusy = $state(false);
  let allSitesGranted = $state<boolean | null>(null);
  let pdfUrl = $state('');
  let pdfBusy = $state(false);
  let pdfFailed = $state(false);
  let pdfFailReason = $state<PdfOpenReason | null>(null);
  let engine = $state<EngineStatus | null>(null);
  let engineStatusError = $state(false);
  let engineAnswered = $state(false);
  /** True after an activation-driven grant attempt failed in the popup. */
  let pendingFolderGrant = $state(false);
  let folderEnableBusy = $state(false);
  let modelMark = $state<ModelStatus | null>(null);
  let quality = $state<QualitySample | null>(null);
  let headroom = $state<DeviceHeadroom | null>(null);
  let shortcuts = $state<ShortcutQueryResult | null>(null);
  let shortcutError = $state(false);
  let showAllSitesHint = $derived(
    allSitesGranted === false && host !== null && pdfUrl.length === 0,
  );

  /**
   * The key each browser command currently owns. Before the first answer, manifest
   * suggestions are placeholders. An empty browser binding has no in-page substitute.
   */
  let bound = $derived.by((): Record<ShortcutCommand, string> => {
    const enabled = settings?.shortcutsEnabled;
    const next: Record<ShortcutCommand, string> = { ...defaultShortcuts() };
    for (const command of SHORTCUT_COMMANDS) {
      next[command] = boundShortcut(shortcuts?.snapshot ?? null, command, {
        enabled: enabled?.[command] !== false,
      });
    }
    return next;
  });
  /**
   * Every page command keeps its row so the list does not change shape; a command without a
   * key shows why instead of a key. A PDF tab shows the reader instead of page translation,
   * so none of the page commands apply there and the list stays hidden.
   */
  let shortcutRows = $derived(
    SHORTCUT_ROWS.map((row) => {
      const shortcut = bound[row.command];
      const off = settings?.shortcutsEnabled?.[row.command] === false;
      return {
        command: row.command,
        text: t(row.label),
        key: shortcut.length > 0 ? displayShortcut(shortcut) : null,
        missing: off ? t('shortcutOff') : t('shortcutUnset'),
      };
    }),
  );
  let showShortcuts = $derived(pdfUrl.length === 0);
  let toggleKeys = $derived(ariaShortcut(bound['translate-page']) ?? undefined);

  let targetLanguage = $derived(
    effectivePageTarget(settings?.targetLanguage ?? 'en', rule?.targetLanguage),
  );
  let display = $derived(rule?.display ?? settings?.display ?? 'replace');
  let translated = $derived(view?.active === true);
  let needsMailAccess = $derived(
    settings?.gmailTranslateBanner === true &&
      host !== null &&
      isMailHost(host) &&
      mailAccessGranted === false,
  );
  let primaryLabel = $derived(translated ? t('restoreThisPage') : t('translateThisPage'));
  let folderNeedsPermission = $derived(sharedFolderNeedsPermission(engine?.sharedFolder));
  let showPendingFolderGrant = $derived(pendingFolderGrant && sharedFolderNeedsUserAction(engine));
  /**
   * The toolbar button starts a page translation, so it waits for the model the same way
   * the onboarding card does. Restoring an already translated page is always allowed, and
   * a Chrome-only target never needed PLaMo in the first place. An unknown status (the
   * first moment of the popup, or a host that did not answer) keeps the button as it is
   * rather than locking it on a guess.
   */
  let canStart = $derived(
    translated ||
      (hasBuiltInTranslatorUi() && isChromeOnlyLanguage(targetLanguage)) ||
      // A folder-only install can show the permission error before the reader clicks.
      // Keep the button usable so that click can renew the grant instead of requiring a
      // second click on the separate restore card.
      folderNeedsPermission ||
      !translationStartBlocked(engine ?? (modelMark ? { model: modelMark } : null)),
  );
  let modelNeedsInstall = $derived(
    modelNeedsDownload(engine ?? (modelMark ? { model: modelMark } : null)),
  );
  let canChooseFolder = $derived(
    sharedFolderPickerAvailable() || engine?.sharedFolder?.supported === true,
  );
  let showDownloadGate = $derived(
    !canStart && shouldShowModelDownloadGate(engine ?? (modelMark ? { model: modelMark } : null)),
  );
  /**
   * Chrome sizes the popup to its content. Until the first answers arrive, the usual layout
   * (model installed, a normal page) is laid out hidden, so the popup opens at its usual
   * height instead of growing or showing controls that the answers then remove.
   */
  let layoutSettled = $derived(
    engineAnswered && (settings !== null || settingsError !== null) && pageKnown,
  );
  let shownSettings = $derived(settings ?? (layoutSettled ? null : DEFAULT_SETTINGS));
  /** Nothing else in the popup can be used until the model or the folder grant is sorted out. */
  let gateOnly = $derived((showDownloadGate && pdfUrl.length === 0) || showPendingFolderGrant);
  let downloadPercent = $derived(
    engine?.model.state === 'downloading'
      ? Math.max(0, Math.min(100, Math.round(engine.model.progress * 100)))
      : 0,
  );
  let hasNotes = $derived(
    engine?.modelFallback === true ||
      engine?.engineSource === 'local-server' ||
      view?.targetAdjusted === true ||
      view?.sameLanguage === true,
  );
  let engineText = $derived.by(() => {
    if (!engine && engineStatusError) return t('runtimeError');
    const label = runtimeLabel({
      status: engine,
      pageSimple: view?.active === true && view.engine === 'chrome',
      targetLanguage,
    });
    return t(label.key, label.substitutions);
  });
  let offer = $derived(
    settings !== null &&
      shouldSuggestHighQuality({
        tier: engine?.tier ?? null,
        paragraphMs: quality?.milliseconds ?? null,
        deviceMemoryGb: headroom?.deviceMemoryGb ?? null,
        freeStorageBytes: headroom?.freeStorageBytes ?? null,
        maxBufferSize: headroom?.maxBufferSize ?? null,
        modelBytes: getModel(HIGH_QUALITY_MODEL_ID).size,
        dismissed: settings.highQualityDismissed,
        usingHighQuality: engine?.model.id === HIGH_QUALITY_MODEL_ID && engine.plamoReady,
      }),
  );

  async function refreshSettings() {
    try {
      settings = await loadSettings();
      settingsError = null;
    } catch {
      settingsError = 'load';
    }
  }

  async function readAllSitesGrant(): Promise<void> {
    allSitesGranted = await hasAllSitesAccess();
  }

  async function refreshPage() {
    permissionError = false;
    mailPermissionError = false;
    mailAccessGranted = null;
    pdfFailed = false;
    pdfFailReason = null;
    try {
      const tabs = await browser.tabs.query({ active: true, currentWindow: true });
      const tab = tabs[0];
      tabId = tab?.id;
      pageUrl = tab?.url ?? '';
      // A PDF tab shows Chrome's own viewer, which no content script can reach, so the popup
      // offers the reader instead of the page controls. Paths that omit `.pdf` still count
      // when the live document or the response is `application/pdf`.
      pdfUrl = tab?.url && looksLikePdfUrl(tab.url) ? tab.url : '';
      if (pdfUrl.length === 0 && tabId !== undefined) {
        const inspected: unknown = await browser.runtime.sendMessage({
          type: 'pdf:inspect',
          tabId,
        } satisfies PdfInspectRequest);
        if (isPdfInspectResult(inspected) && inspected.pdf) pdfUrl = tab?.url ?? '';
      }
      host = pageUrl ? pageHost(pageUrl) : null;
      pageReady = tabId !== undefined && host !== null;
      if (host && isMailHost(host)) mailAccessGranted = await hasMailOriginAccess(host);
      if (pdfUrl.length > 0) {
        view = null;
        rule = null;
        pageMessage = 'ready';
        pageReady = true;
        return;
      }
      if (!pageReady || !host || tabId === undefined) {
        view = null;
        rule = null;
        pageMessage = 'unsupported';
        return;
      }
      pageMessage = 'ready';
      await ensureContentScript(tabId);
      const [nextRule, nextView] = await Promise.all([loadSiteRule(host), requestPageState(tabId)]);
      rule = nextRule;
      view = nextView;
    } catch {
      pageReady = false;
      pageMessage = 'unread';
    } finally {
      pageKnown = true;
    }
  }

  function rememberModel(status: ModelStatus | null): ModelStatus | null {
    if (!status) return modelMark;
    const next = advanceModelStatus(modelMark, status);
    modelMark = next;
    return next;
  }

  const ENGINE_STATUS_RETRY_MS = 1000;
  const ENGINE_STATUS_RETRY_LIMIT = 4;
  const ENGINE_STATUS_POLL_MS = 900;
  let engineRetryCount = 0;
  let engineRefreshTimer = 0;
  let engineRequestGeneration = 0;
  let popupMounted = false;

  function scheduleEngineRefresh(delayMs: number) {
    if (!popupMounted) return;
    window.clearTimeout(engineRefreshTimer);
    engineRefreshTimer = window.setTimeout(() => {
      engineRefreshTimer = 0;
      void refreshEngine();
    }, delayMs);
  }

  /**
   * A failed status fetch is not a final answer: the offscreen host may still be starting.
   * Retry a few times, then stop saying "checking" and show an error instead. A loading model
   * keeps polling until the host says it is usable, so the popup cannot stay on "waiting".
   */
  async function refreshEngine(): Promise<boolean> {
    window.clearTimeout(engineRefreshTimer);
    engineRefreshTimer = 0;
    const generation = ++engineRequestGeneration;
    const next = await requestEngineStatus();
    if (generation !== engineRequestGeneration) return false;
    engineAnswered = true;

    if (!next) {
      engineStatusError = false;
      if (engineRetryCount < ENGINE_STATUS_RETRY_LIMIT) {
        engineRetryCount += 1;
        scheduleEngineRefresh(ENGINE_STATUS_RETRY_MS);
      } else {
        engineStatusError = true;
      }
      return false;
    }

    engineRetryCount = 0;
    engineStatusError = false;
    engine = { ...next, model: rememberModel(next.model) ?? next.model };
    void refreshFolderGrantPending();
    if (next.model.state === 'loading') scheduleEngineRefresh(ENGINE_STATUS_POLL_MS);
    return true;
  }

  function applyProgress(status: ModelStatus) {
    if (
      status.error === FOLDER_PERMISSION_ERROR ||
      status.state === 'ready' ||
      status.state === 'loaded' ||
      status.state === 'loading'
    ) {
      // Re-query the full engine snapshot. Patching only `model` leaves
      // `plamoReady` / `sharedFolder` stale, so the popup stays on "waiting".
      void refreshEngine();
      return;
    }
    const next = rememberModel(status);
    if (!next) return;
    if (engine && engine.model.id === next.id) {
      engine = { ...engine, model: next };
      // Backend and plamoReady can change under the same model id (notably WebGPU falling
      // back to the CPU), so re-query instead of patching only the model field.
      if (next.state === 'loaded' || next.state === 'ready') void refreshEngine();
      return;
    }
    void refreshEngine();
  }

  async function rememberSite(patch: Partial<SiteRule>) {
    if (!host) return;
    try {
      const current = await loadSiteRule(host);
      rule = await saveSiteRule({ ...current, ...patch, host });
      settingsError = null;
    } catch {
      settingsError = 'save';
    }
  }

  async function changeTarget(language: TargetLanguage) {
    void ensureFolderPermissionForAction();
    try {
      settings = await saveSettings({ targetLanguage: language });
      if (host && rule?.targetLanguage !== undefined) {
        const current = await loadSiteRule(host);
        const next = { ...current, host };
        delete next.targetLanguage;
        rule = await saveSiteRule(next);
      }
      settingsError = null;
    } catch {
      settingsError = 'save';
    }
  }

  /**
   * A popup click is a user gesture, so a dormant folder grant can be renewed here without
   * sending the reader to Settings. A query that is already granted costs no prompt and no
   * reload. This only runs for a page action that is about to read the folder.
   */
  interface FolderActionAccess {
    allowed: boolean;
    /** True when resuming a deferred command already performed the page action. */
    resumed: boolean;
  }

  async function ensureFolderPermissionForAction(): Promise<FolderActionAccess> {
    // The popup may only query. Persistent grant prompts run in the folder-enable tab.
    const permission = await queryStoredFolderPermission().catch(() => null);
    if (permission === 'granted') {
      const resumed = await requestResumeFolderGrantPending();
      return { allowed: true, resumed };
    }
    return { allowed: true, resumed: false };
  }

  async function translatePage() {
    if (commandBusy || tabId === undefined || !host) return;
    commandBusy = true;
    try {
      const access = await ensureFolderPermissionForAction();
      if (!access.allowed) return;
      // The resumed deferred command already toggled the page. Sending another command
      // here would translate twice or restore immediately after the resume.
      if (access.resumed) {
        view = await requestPageState(tabId);
        return;
      }
      if (!(await ensureContentScript(tabId))) {
        pageReady = false;
        pageMessage = 'unread';
        return;
      }
      view = await requestPageCommand(tabId, view?.active ? 'restore' : 'toggle');
    } finally {
      commandBusy = false;
    }
  }

  /**
   * Opens the PDF the tab shows in the extension's reader.
   *
   * The background reads the bytes, stores them and opens the reader tab, because a popup
   * closes as soon as it loses focus and a fetch from here would be cancelled halfway.
   */
  async function openPdf() {
    if (pdfBusy || tabId === undefined || pdfUrl.length === 0) return;
    pdfBusy = true;
    pdfFailed = false;
    pdfFailReason = null;
    try {
      const response: unknown = await browser.runtime.sendMessage({
        type: 'pdf:open',
        tabId,
      } satisfies PdfOpenRequest);
      if (!isPdfOpenResult(response) || !response.opened) {
        pdfFailed = true;
        pdfFailReason = isPdfOpenResult(response) && !response.opened ? response.reason : null;
      }
    } catch {
      pdfFailed = true;
    } finally {
      pdfBusy = false;
    }
  }

  async function setVideoCaptions(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    captionPermissionError = false;
    // User gesture: resolveCaptionToggle must call permissions.request with no prior pause.
    const result = await resolveCaptionToggle(input.checked);
    input.checked = result.on;
    if (result.denied) {
      captionPermissionError = true;
      return;
    }
    try {
      settings = await saveSettings({ translateVideoCaptions: result.on });
      settingsError = null;
    } catch {
      settingsError = 'save';
      input.checked = settings?.translateVideoCaptions === true;
      return;
    }
    if (
      result.on &&
      tabId !== undefined &&
      host &&
      (isCaptionAutoHost(host) || hostMatchesCaptionCustom(host, settings.captionCustomHosts))
    ) {
      await ensureContentScript(tabId);
    }
  }

  /**
   * One-click opt-in for every http/https page. Chrome closes the popup while the prompt
   * is open; nothing stored depends on this page surviving, because the live permission is
   * the source of truth and the background re-syncs from `permissions.onAdded`.
   * `permissions.request` must be the first awaited call in this click.
   */
  async function enableAllSites() {
    const granted = await requestAllSitesAccess();
    allSitesGranted = granted;
    if (granted) await syncAllSitesContentScripts();
  }

  /**
   * One-click grant for the Gmail/Outlook banner. Chrome closes the popup while its prompt
   * is open, so the background also re-syncs and re-injects when `permissions.onAdded`
   * fires. `permissions.request` must be the first awaited call in this click.
   */
  async function enableMailTranslation() {
    if (mailPermissionBusy) return;
    mailPermissionError = false;
    mailPermissionBusy = true;
    markMailEnableIntent();
    const granted = await requestMailHostAccess();
    if (!granted) {
      mailPermissionBusy = false;
      mailPermissionError = true;
      await clearMailEnableIntent();
      return;
    }
    await syncMailContentScripts();
    await clearMailEnableIntent();
    mailAccessGranted = true;
    if (tabId !== undefined) await ensureContentScript(tabId);
    mailPermissionBusy = false;
  }

  async function setAlways(event: Event) {
    const input = event.currentTarget as HTMLInputElement;
    if (!host) return;
    permissionError = false;
    if (input.checked) {
      const origins = siteAccessOrigins(pageUrl);
      if (!origins) {
        input.checked = false;
        permissionError = true;
        return;
      }
      // A broad all-sites grant already covers these http/https origins and requesting
      // them would still prompt, so the grant alone turns the rule on. Otherwise
      // `permissions.request` stays the first awaited call in this click.
      const granted = allSitesGrantCoversOrigins(origins)
        ? true
        : await browser.permissions.request({ origins }).catch(() => false);
      if (!granted) {
        input.checked = false;
        permissionError = true;
        return;
      }
      await rememberSite({ auto: 'always' });
      return;
    }
    await rememberSite({ auto: 'ask' });
  }

  async function useHighQuality() {
    if (!hasLicenseConsent(settings)) {
      void openOrFocusExtensionTab('/onboarding.html');
      return;
    }
    try {
      await ensureFolderPermissionForAction();
      settings = await saveSettings({ highQualityDismissed: true });
      await requestModelDownload(HIGH_QUALITY_MODEL_ID);
    } catch {
      settingsError = 'save';
    }
  }

  async function refreshFolderGrantPending(): Promise<void> {
    pendingFolderGrant = (await readFolderGrantPending()) !== null;
  }

  /** Re-grants must happen in a tab so Chrome can persist "Allow on every visit". */
  async function enablePendingFolderGrant(): Promise<void> {
    if (folderEnableBusy) return;
    folderEnableBusy = true;
    try {
      await browser.runtime.sendMessage({ type: 'folder:open-enable' }).catch(() => {
        readRuntimeLastError();
      });
      pendingFolderGrant = false;
      window.close();
    } finally {
      folderEnableBusy = false;
    }
  }

  /** Toolbar open is not a user gesture; refresh status only, never auto-show the restore card. */
  async function refreshEngineOnOpen(): Promise<void> {
    await refreshEngine();
    await refreshFolderGrantPending();
  }

  /** Explicit recovery after the shared folder was stopped: no "waiting" without a download. */
  async function downloadMissingModel() {
    const stored = settings ?? (await loadSettings().catch(() => null));
    if (!hasLicenseConsent(stored)) {
      void openOrFocusExtensionTab('/onboarding.html');
      return;
    }
    await ensureFolderPermissionForAction();
    await requestModelDownload(DEFAULT_MODEL_ID);
    await refreshEngine();
  }

  function openModelFolderSettings() {
    void openOrFocusExtensionTab(sharedFolderSettingsHref((path) => browser.runtime.getURL(path)));
  }

  async function dismissHighQuality() {
    try {
      settings = await saveSettings({ highQualityDismissed: true });
    } catch {
      settingsError = 'save';
    }
  }

  function openOptions() {
    void browser.runtime.openOptionsPage().catch(() => {
      readRuntimeLastError();
    });
  }

  /** The Settings page scrolls to the all-sites switch, which explains what the grant changes. */
  function openAllSitesSettings() {
    void openOrFocusExtensionTab(`${browser.runtime.getURL('/options.html')}#all-sites`);
  }

  async function changeShortcuts() {
    shortcutError = !(await openShortcutEditor());
  }

  function openOnboarding() {
    void openOrFocusExtensionTab('/onboarding.html');
  }

  function openTyped() {
    void browser.tabs.create({ url: browser.runtime.getURL('/typed.html') }).catch(() => {
      readRuntimeLastError();
    });
  }

  onMount(() => {
    popupMounted = true;
    const unsubscribe = subscribeSettings((next) => {
      settings = next;
      settingsError = null;
    });
    const unsubscribeRules = subscribeSiteRules(() => {
      void refreshPage();
    });
    const timer = window.setInterval(() => {
      if (tabId === undefined || view?.active !== true || view.pending === 0) return;
      void refreshPage();
    }, 400);
    const onMessage = (message: unknown) => {
      if (!isModelProgressMessage(message)) return;
      applyProgress(message.status);
    };
    const onFolderChanged = () => {
      void refreshEngine();
    };
    browser.runtime.onMessage.addListener(onMessage);
    window.addEventListener(SHARED_FOLDER_CHANGED_EVENT, onFolderChanged);

    void settleCaptionEnableIntent().then((settled) => {
      if (settled.applied) void refreshSettings();
    });
    void settleMailEnableIntent().then((settled) => {
      if (!settled.applied) return;
      void refreshSettings();
      void refreshPage();
    });
    void refreshEngineOnOpen();
    void refreshFolderGrantPending();
    void refreshSettings();
    void readAllSitesGrant();
    void refreshPage();
    void requestEngineWarm();
    void requestQualitySample().then((sample) => {
      quality = sample;
    });
    void readDeviceHeadroom().then((value) => {
      headroom = value;
    });
    const refreshShortcuts = (): void => {
      void requestShortcutSnapshot().then((snapshot) => {
        if (snapshot) shortcuts = snapshot;
      });
    };
    let shortcutRefreshTimer = 0;
    const scheduleShortcutRefresh = (): void => {
      window.clearTimeout(shortcutRefreshTimer);
      shortcutRefreshTimer = window.setTimeout(refreshShortcuts, 80);
    };
    refreshShortcuts();
    window.addEventListener('focus', scheduleShortcutRefresh);
    document.addEventListener('visibilitychange', scheduleShortcutRefresh);

    return () => {
      popupMounted = false;
      window.clearTimeout(engineRefreshTimer);
      unsubscribe();
      unsubscribeRules();
      window.clearInterval(timer);
      browser.runtime.onMessage.removeListener(onMessage);
      window.clearTimeout(shortcutRefreshTimer);
      window.removeEventListener('focus', scheduleShortcutRefresh);
      document.removeEventListener('visibilitychange', scheduleShortcutRefresh);
      window.removeEventListener(SHARED_FOLDER_CHANGED_EVENT, onFolderChanged);
    };
  });
</script>

<main class="popup">
  {#snippet externalIcon()}
    <svg
      class="ext-icon"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      stroke-width="2"
      stroke-linecap="round"
      stroke-linejoin="round"
      aria-hidden="true"
    >
      <path d="M15 3h6v6" />
      <path d="M10 14 21 3" />
      <path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6" />
    </svg>
  {/snippet}

  <header class="brand">
    <img src="/icon/32.png" alt="" width="28" height="28" />
    <h1>{t('extensionName')}</h1>
    {#if !folderNeedsPermission && !modelNeedsInstall && !gateOnly}
      <p class="status" aria-live="polite">{engineText}</p>
    {/if}
    <button
      class="icon-button"
      type="button"
      aria-label={t('openOptions')}
      title={t('openOptions')}
      onclick={openOptions}
    >
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
      >
        <path
          d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"
        />
        <circle cx="12" cy="12" r="3" />
      </svg>
    </button>
  </header>

  {#if gateOnly}
    <div class="panel gate" role="status">
      {#if showPendingFolderGrant}
        <button
          class="button"
          type="button"
          data-sakutto="popup-folder-enable"
          disabled={folderEnableBusy}
          onclick={() => void enablePendingFolderGrant()}
        >
          {t('popupFolderGrant')}{@render externalIcon()}
        </button>
      {:else if modelNeedsInstall}
        <p class="muted">{t('popupModelMissing')}</p>
        <div class="gate-actions">
          <button
            class="button"
            type="button"
            data-sakutto="popup-model-download"
            onclick={() => void downloadMissingModel()}
          >
            {t('modelDownload')}
          </button>
          {#if canChooseFolder}
            <button
              class="button secondary"
              type="button"
              data-sakutto="popup-model-folder"
              onclick={openModelFolderSettings}
            >
              {t('modelFolderChoose')}
            </button>
          {/if}
        </div>
      {:else}
        <p class="gate-status">{engineText}</p>
        {#if engine?.model.state === 'downloading'}
          <div
            class="track"
            role="progressbar"
            aria-valuemin="0"
            aria-valuemax="100"
            aria-valuenow={downloadPercent}
            aria-label={t('downloadProgressLabel')}
          >
            <span style="width: {downloadPercent}%"></span>
          </div>
        {/if}
        {#if engine?.model.state === 'error'}
          <button class="link-button gate-link" type="button" onclick={openOnboarding}>
            {t('openOnboarding')}
          </button>
        {/if}
      {/if}
    </div>
  {:else}
    <div class="body" class:unsettled={!layoutSettled} inert={!layoutSettled}>
      <div class="actions">
        {#if pdfUrl.length > 0}
          <button
            class="button"
            type="button"
            aria-busy={pdfBusy ? 'true' : 'false'}
            disabled={pdfBusy}
            onclick={openPdf}
          >
            {t('openPdf')}
          </button>
        {:else if pageReady || !pageKnown}
          <button
            class="button"
            type="button"
            aria-keyshortcuts={toggleKeys}
            aria-busy={view?.pending ? 'true' : 'false'}
            disabled={!pageReady || commandBusy || !canStart}
            onclick={translatePage}
          >
            {primaryLabel}
          </button>
        {:else}
          <p class="page-note" role="status">
            {pageMessage === 'unread' ? t('errorPage') : t('pageStatusUnavailable')}
          </p>
        {/if}
        <button class="button secondary" type="button" onclick={openTyped}>
          {t('openTyped')}{@render externalIcon()}
        </button>
      </div>
      {#if pdfFailed}
        <p class="error" role="alert">
          {t(pdfFailReason === 'file-denied' ? 'pdfFileAccessDenied' : 'pdfOpenFailed')}
        </p>
      {/if}

      {#if hasNotes}
        <div class="notes">
          {#if engine?.modelFallback}
            <p role="status">{t('modelSelectionFallback')}</p>
          {/if}
          {#if engine?.engineSource === 'local-server'}
            <p>{t('localServerExperimental')}</p>
          {/if}
          {#if view?.targetAdjusted}
            <p>{t('targetAdjustedNote')}</p>
          {/if}
          {#if view?.sameLanguage}
            <p>{t('sameLanguageHint')}</p>
          {/if}
        </div>
      {/if}

      {#if shownSettings}
        <div class="scopes">
          <section class="panel group" aria-labelledby="scope-all">
            <h2 class="group-label" id="scope-all">{t('popupAllSites')}</h2>
            <LanguageField
              value={targetLanguage}
              {uiLanguage}
              sentence
              onChange={(language: TargetLanguage) => void changeTarget(language)}
            />
            <label class="switch-row">
              <span>{t('videoCaptionsSetting')}</span>
              <input
                class="switch"
                type="checkbox"
                role="switch"
                data-sakutto="video-captions"
                checked={shownSettings.translateVideoCaptions}
                onchange={setVideoCaptions}
              />
            </label>
            {#if captionPermissionError}
              <p class="error" role="alert" data-sakutto="video-captions-denied">
                {t('videoCaptionsPermissionDenied')}
              </p>
            {/if}
          </section>

          {#if (pageReady && host) || !pageKnown}
            <section class="panel group" aria-labelledby="scope-site">
              <h2 class="group-label" id="scope-site">
                {t('popupThisSite')}<span class="host">{host}</span>
              </h2>
              {#if needsMailAccess}
                <div class="mail-access" data-sakutto="mail-permission">
                  <button
                    class="button secondary small"
                    type="button"
                    disabled={mailPermissionBusy}
                    data-sakutto="mail-permission-enable"
                    onclick={enableMailTranslation}
                  >
                    {t('mailBannerEnableForSite')}
                  </button>
                  {#if mailPermissionError}
                    <p class="error" role="alert" data-sakutto="mail-permission-denied">
                      {t('mailBannerPermissionDenied')}
                    </p>
                  {/if}
                </div>
              {/if}
              {#if pdfUrl.length === 0}
                <div class="segmented" role="radiogroup" aria-label={t('displayLabel')}>
                  {#each DISPLAY_OPTIONS as option (option)}
                    <label>
                      <input
                        type="radio"
                        name="sakutto-display"
                        value={option}
                        checked={display === option}
                        onchange={() => void rememberSite({ display: option })}
                      />
                      {option === 'bilingual' ? t('displayBilingual') : t('displayReplace')}
                    </label>
                  {/each}
                </div>
              {/if}
              <label class="switch-row">
                <span>{t('popupAlwaysTranslate')}</span>
                <input
                  class="switch"
                  type="checkbox"
                  role="switch"
                  checked={rule?.auto === 'always'}
                  onchange={setAlways}
                />
              </label>
              {#if permissionError}
                <p class="error" role="alert">{t('errorPermission')}</p>
              {/if}
            </section>
          {/if}
        </div>
      {/if}

      {#if settingsError}
        <p class="error" role="alert">
          {settingsError === 'save' ? t('errorSaveSettings') : t('errorSettings')}
        </p>
      {/if}

      {#if offer}
        <section class="banner">
          <p>{t('highQualityOffer')}</p>
          <div class="banner-actions">
            <button class="button small" type="button" onclick={useHighQuality}>
              {t('useHighQuality')}
            </button>
            <button class="button secondary small" type="button" onclick={dismissHighQuality}>
              {t('dismissHighQuality')}
            </button>
          </div>
        </section>
      {/if}

      <!-- One suggestion at a time: the high-quality offer waits for an answer first. -->
      {#if showAllSitesHint && !offer}
        <section class="banner" data-sakutto="all-sites-hint">
          <p>
            {t('allSitesPopupHint')}<button
              class="help-icon"
              type="button"
              aria-label={t('popupAllSitesHelp')}
              title={t('popupAllSitesHelp')}
              onclick={openAllSitesSettings}
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                stroke-linecap="round"
                stroke-linejoin="round"
                aria-hidden="true"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
                <path d="M12 17h.01" />
              </svg>
            </button>
          </p>
          <div class="banner-actions">
            <button
              class="button secondary small"
              type="button"
              data-sakutto="all-sites-enable"
              onclick={() => void enableAllSites()}
            >
              {t('allSitesPopupEnable')}
            </button>
          </div>
        </section>
      {/if}

      {#if showShortcuts}
        <section class="shortcuts" aria-labelledby="shortcut-heading">
          <h2 class="section-title" id="shortcut-heading">{t('shortcutHeading')}</h2>
          <ul class="shortcut-grid">
            {#each shortcutRows as row (row.command)}
              <li>
                {#if row.key}
                  <kbd>{row.key}</kbd>
                {:else}
                  <span class="key-missing">{row.missing}</span>
                {/if}
                <span>{row.text}</span>
              </li>
            {/each}
          </ul>
          <button class="link-button shortcut-change" type="button" onclick={changeShortcuts}>
            {t('shortcutChange')}
          </button>
          {#if shortcutError}
            <p class="error shortcut-error" role="alert">{t('errorAction')}</p>
          {/if}
        </section>
      {/if}
    </div>
  {/if}

  <footer class="footer">
    <p class="notice">{t('unofficialNotice')}</p>
  </footer>
</main>

<style>
  /* 600px wide; every state stays within the 600px height Chrome allows a popup. */
  .popup {
    display: grid;
    gap: var(--space-3);
    width: 600px;
    padding: var(--space-4);
  }

  /* Takes no box of its own, so its children stay items of the popup grid. */
  .body {
    display: contents;
  }

  .unsettled {
    visibility: hidden;
  }

  .brand {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .brand img {
    border-radius: var(--radius-sm);
  }

  h1 {
    flex: 1;
    min-width: 0;
    font-size: 14px;
    font-weight: 700;
  }

  .status {
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
    text-align: right;
    white-space: pre-line;
  }

  .icon-button {
    display: inline-grid;
    flex: none;
    place-items: center;
    width: 32px;
    height: 32px;
    margin-right: -6px;
    padding: 0;
    border: 0;
    border-radius: var(--radius-sm);
    background: none;
    color: var(--muted);
  }

  .icon-button:hover {
    background: var(--surface-muted);
    color: var(--text);
  }

  .icon-button svg {
    width: 20px;
    height: 20px;
  }

  .button {
    min-height: 40px;
    padding: 8px 16px;
  }

  .button.small {
    min-height: 32px;
    padding: 4px 12px;
    font-size: 12px;
  }

  .ext-icon {
    flex: none;
    width: 16px;
    height: 16px;
    margin-left: 6px;
  }

  .gate {
    display: grid;
    gap: var(--space-3);
  }

  .gate-status {
    white-space: pre-line;
  }

  .gate-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-2);
  }

  .gate-link {
    justify-self: start;
    padding-inline: 0;
    font-size: 12px;
  }

  .track {
    height: 6px;
    overflow: hidden;
    border-radius: 999px;
    background: var(--surface-muted);
  }

  .track > span {
    display: block;
    height: 100%;
    background: var(--accent);
  }

  /* This page on the left, another page on the right: the two always sit side by side. */
  .actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: var(--space-3);
  }

  .page-note {
    display: grid;
    place-items: center;
    min-height: 40px;
    padding: 4px 12px;
    border: 1px dashed var(--border);
    border-radius: var(--radius-sm);
    color: var(--muted);
    text-align: center;
  }

  .notes {
    display: grid;
    gap: var(--space-1);
    color: var(--muted);
    font-size: 12px;
    line-height: 1.5;
  }

  /* Side by side at equal height; one box alone takes the full width. */
  .scopes {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
    align-items: stretch;
    gap: var(--space-3);
  }

  .group {
    display: grid;
    align-content: start;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
  }

  .group-label {
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .host {
    margin-left: var(--space-2);
    font-weight: 400;
  }

  .mail-access {
    display: grid;
    gap: var(--space-1);
    justify-items: start;
  }

  .segmented {
    display: grid;
    grid-auto-columns: 1fr;
    grid-auto-flow: column;
    overflow: hidden;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
  }

  .segmented label {
    position: relative;
    display: grid;
    place-items: center;
    min-height: 34px;
    padding: 4px 8px;
    text-align: center;
    cursor: pointer;
  }

  .segmented label + label {
    border-left: 1px solid var(--border);
  }

  .segmented input {
    position: absolute;
    inset: 0;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .segmented label:has(input:checked) {
    background: var(--accent);
    color: var(--accent-contrast);
    font-weight: 600;
  }

  .segmented label:has(input:focus-visible) {
    outline: 2px solid var(--accent);
    outline-offset: -4px;
  }

  .switch-row {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: var(--space-3);
    min-height: 32px;
    cursor: pointer;
  }

  .switch {
    position: relative;
    flex: none;
    width: 40px;
    height: 24px;
    margin: 0;
    border-radius: 999px;
    background: var(--track-off);
    cursor: pointer;
    appearance: none;
    transition: background 0.15s;
  }

  .switch::after {
    position: absolute;
    top: 3px;
    left: 3px;
    width: 18px;
    height: 18px;
    border-radius: 50%;
    background: #ffffff;
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.3);
    content: '';
    transition: transform 0.15s;
  }

  .switch:checked {
    background: var(--accent);
  }

  .switch:checked::after {
    background: var(--accent-contrast);
    transform: translateX(16px);
  }

  /* Suggestions read apart from the setting boxes: no border, a faint fill. */
  .banner {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-md);
    background: var(--surface-muted);
  }

  .banner p {
    font-size: 12px;
  }

  .banner-actions {
    display: flex;
    gap: var(--space-2);
  }

  .help-icon {
    display: inline-grid;
    place-items: center;
    width: 24px;
    height: 24px;
    margin: -4px 0 -4px 2px;
    padding: 0;
    border: 0;
    border-radius: 50%;
    background: none;
    color: var(--muted);
    vertical-align: middle;
  }

  .help-icon:hover {
    background: var(--surface);
    color: var(--accent-strong);
  }

  .help-icon svg {
    width: 16px;
    height: 16px;
  }

  .shortcuts {
    display: grid;
    gap: var(--space-2);
  }

  .section-title {
    color: var(--muted);
    font-size: 12px;
    font-weight: 700;
  }

  /* Two commands per row; each key column is as wide as its widest key. */
  .shortcut-grid {
    display: grid;
    grid-template-columns: max-content 1fr max-content 1fr;
    align-items: baseline;
    gap: 6px var(--space-2);
    font-size: 12px;
  }

  .shortcut-grid li {
    display: contents;
  }

  .shortcut-grid li:nth-child(even) > :first-child {
    margin-left: var(--space-2);
  }

  kbd,
  .key-missing {
    justify-self: start;
    padding: 0 6px;
    border: 1px solid var(--border);
    border-radius: 5px;
    font-size: 11px;
    line-height: 1.6;
    white-space: nowrap;
  }

  kbd {
    border-bottom-width: 2px;
    background: var(--surface);
    font-family: var(--font-mono);
  }

  .key-missing {
    border-style: dashed;
    color: var(--muted);
  }

  .shortcut-change {
    justify-self: end;
    padding-inline: 0;
    font-size: 12px;
  }

  .shortcut-error {
    justify-self: end;
  }

  .notice {
    white-space: pre-line;
  }

  @media (prefers-reduced-motion: reduce) {
    .switch,
    .switch::after {
      transition: none;
    }
  }
</style>
