import { CAPTION_OVERLAY_HOST, captionOverlayRoot } from './overlay';
import { captionTextIsTargetLanguage, stripTargetLanguageFromCaption } from './youtube';

const CAPTION_NODE_SELECTOR = [
  '[class*="caption" i]',
  '[class*="subtitle" i]',
  '[class*="subtitles" i]',
  '[data-testid*="caption" i]',
  '[data-testid*="subtitle" i]',
].join(',');

const CAPTION_MENU_SELECTOR = [
  '[role~="menu"]',
  '[role~="menubar"]',
  '[role~="menuitem"]',
  '[role~="menuitemcheckbox"]',
  '[role~="menuitemradio"]',
  '[role~="listbox"]',
  '[aria-haspopup]:not([aria-haspopup="false" i])',
].join(',');

const CAPTION_CHROME_SELECTOR = [
  'button',
  'a',
  'input',
  'textarea',
  'select',
  'nav',
  CAPTION_MENU_SELECTOR,
].join(',');

/**
 * One visible caption line from a generic player. Never joins multiple nodes (that
 * mixed YouTube auto-translate into the source). Drops target-language text.
 */
export function readGenericCaptionDom(
  root: ParentNode,
  options: { targetLanguage?: string } = {},
): string {
  const target = options.targetLanguage ?? '';
  const nodes = queryCaptionNodes(root);
  const candidates = nodes
    .map((node) => stripTargetLanguageFromCaption(node.textContent ?? '', target))
    .map((text) => text.trim())
    .filter((text) => text.length > 0 && !captionTextIsTargetLanguage(text, target));
  return candidates[0] ?? '';
}

/**
 * Mask the native caption nodes while the translated overlay is painted. The nodes stay
 * in the DOM (and readable here) but `NATIVE_HIDE_STYLE` hides them, so a site that paints
 * captions itself cannot show a second line next to the overlay.
 */
export function maskGenericCaptionDom(doc: Document, video: HTMLVideoElement | null): void {
  const root = genericCaptionMaskRoot(doc, video);
  if (!root) return;
  for (const node of queryCaptionNodes(root)) {
    if (!node.hasAttribute('data-sakutto-native-caption')) {
      node.setAttribute('data-sakutto-native-caption', '');
    }
  }
}

const GENERIC_PLAYER_ROOT_SELECTOR = [
  '#movie_player',
  '#shorts-player',
  '.html5-video-player',
  '[data-testid="videoPlayer"]',
  '[data-testid="videoComponent"]',
  '[id*="player" i]',
  '[class*="player" i]',
  '[data-testid*="player" i]',
  '[role="dialog"]',
  '[aria-modal="true"]',
].join(',');

/**
 * Stable player boundary around the video. The old "first ancestor with a caption node"
 * walk pulled page copy (photo captions) into the mask when the player had no DOM
 * captions, and stopped at an inner wrapper when a player painted lines at two levels.
 * Use the player shell instead; when only the page body is available, mask nothing.
 */
function genericCaptionMaskRoot(doc: Document, video: HTMLVideoElement | null): ParentNode | null {
  if (!video) return null;
  const shell = captionOverlayRoot(doc, video);
  const player = video.parentElement?.closest(GENERIC_PLAYER_ROOT_SELECTOR) ?? null;
  const root = player && player.contains(shell) ? player : shell;
  if (root === doc.body || root === doc.documentElement) return null;
  return root;
}

function queryCaptionNodes(root: ParentNode): Element[] {
  if (!('querySelectorAll' in root)) return [];
  return [...root.querySelectorAll(CAPTION_NODE_SELECTOR)].filter((node) => {
    if (node.closest(CAPTION_OVERLAY_HOST)) return false;
    // A caption-like settings wrapper can contain the menu/popup rather than sit inside
    // it, so skip candidates that contain chrome as well as those inside chrome.
    if (node.closest(CAPTION_CHROME_SELECTOR) || node.querySelector(CAPTION_MENU_SELECTOR)) {
      return false;
    }
    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 240) return false;
    return true;
  });
}
