import {
  FIREFOX_EXTENSION_ID,
  FIREFOX_STRICT_MIN_VERSION,
  type ExtensionBrowser,
} from './browser.ts';
import {
  suggestedKeyFor,
  PDF_COMMAND,
  type PdfCommand,
  type ShortcutCommand,
} from './shortcuts.ts';

export const CHROME_PERMISSIONS = [
  'offscreen',
  'storage',
  'unlimitedStorage',
  'activeTab',
  'scripting',
  'contextMenus',
] as const;

export const FIREFOX_PERMISSIONS = [
  'storage',
  'unlimitedStorage',
  'activeTab',
  'scripting',
  'contextMenus',
] as const;

/**
 * Edge permissions. Edge ships the same Chromium MV3 APIs Sakutto uses
 * (including `offscreen`, which Microsoft lists for Android), but Edge
 * has no Chrome Translator API, so Edge builds are PLaMo-only.
 * `contextMenus` stays declared: on Android it is a no-op at runtime
 * (guarded in `installPageActions`), the popup is the touch entry point.
 */
export const EDGE_PERMISSIONS = [
  'offscreen',
  'storage',
  'unlimitedStorage',
  'activeTab',
  'scripting',
  'contextMenus',
] as const;

export const OPTIONAL_HOST_PERMISSIONS = ['https://*/*', 'http://*/*'] as const;

/**
 * Origins requested at runtime when the reader enables the Gmail/Outlook message banner.
 * They are not install-time host permissions: the background registers the mail content
 * scripts with `scripting.registerContentScripts` only after one of these is granted.
 */
export const MAIL_HOST_PATTERNS = [
  'https://mail.google.com/*',
  'https://outlook.live.com/*',
  'https://outlook.office.com/*',
  'https://outlook.office365.com/*',
  'https://outlook.cloud.microsoft/*',
] as const;

const COMMAND_MESSAGES = {
  'translate-page': '__MSG_commandTranslate__',
  'toggle-bilingual': '__MSG_commandBilingual__',
  'translate-selection': '__MSG_commandSelection__',
  'translate-compose': '__MSG_commandCompose__',
  'translate-pdf': '__MSG_commandPdf__',
} as const;

export function commandSuggestions(
  browser: ExtensionBrowser,
): Record<
  ShortcutCommand | PdfCommand,
  { suggested_key?: { default: string; mac?: string | undefined }; description: string }
> {
  return {
    'translate-page': {
      suggested_key: suggestedKeyFor(browser, 'translate-page'),
      description: COMMAND_MESSAGES['translate-page'],
    },
    'toggle-bilingual': {
      suggested_key: suggestedKeyFor(browser, 'toggle-bilingual'),
      description: COMMAND_MESSAGES['toggle-bilingual'],
    },
    'translate-selection': {
      suggested_key: suggestedKeyFor(browser, 'translate-selection'),
      description: COMMAND_MESSAGES['translate-selection'],
    },
    'translate-compose': {
      suggested_key: suggestedKeyFor(browser, 'translate-compose'),
      description: COMMAND_MESSAGES['translate-compose'],
    },
    // Chrome's viewer is a browser-internal page, so no content script can reach a PDF. The
    // key goes straight to the background, which opens the document in Sakutto's reader.
    //
    // No `suggested_key`: Chrome allows four, the page commands use all four
    // (`MAX_SUGGESTED_SHORTCUTS`), and a fifth makes the browser refuse the extension
    // outright. The command is still listed in the browser's shortcut editor for a reader
    // who wants to bind one.
    [PDF_COMMAND]: {
      description: COMMAND_MESSAGES['translate-pdf'],
    },
  };
}

/**
 * Edge commands: the same four actions and the same Alt+A / Alt+B / Alt+S / Alt+T suggested
 * keys as Chrome. Edge on a desktop binds them at install; Edge for Android has no keyboard
 * and ignores `commands`, and its settings page shows the gesture panel instead of the keys.
 * 1.2.x–1.3.0-dev Edge packages left `suggested_key` out, so desktop Edge/Chromium got no
 * shortcut at install.
 */
export function edgeCommands(): ReturnType<typeof commandSuggestions> {
  return commandSuggestions('chrome');
}

export function firefoxGeckoSettings(): {
  id: string;
  strict_min_version: string;
  data_collection_permissions: { required: ['none'] };
} {
  return {
    id: FIREFOX_EXTENSION_ID,
    strict_min_version: FIREFOX_STRICT_MIN_VERSION,
    data_collection_permissions: { required: ['none'] },
  };
}
