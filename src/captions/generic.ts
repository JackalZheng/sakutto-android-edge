import { CAPTION_OVERLAY_HOST } from './overlay';
import { captionTextIsTargetLanguage, stripTargetLanguageFromCaption } from './youtube';

const CAPTION_NODE_SELECTOR = [
  '[class*="caption" i]',
  '[class*="subtitle" i]',
  '[class*="subtitles" i]',
  '[data-testid*="caption" i]',
  '[data-testid*="subtitle" i]',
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
  for (const node of queryCaptionNodes(genericCaptionMaskRoot(doc, video))) {
    if (!node.hasAttribute('data-sakutto-native-caption')) {
      node.setAttribute('data-sakutto-native-caption', '');
    }
  }
}

/** Nearest ancestor of the video that contains caption nodes, so page copy outside the player stays. */
function genericCaptionMaskRoot(doc: Document, video: HTMLVideoElement | null): ParentNode {
  if (!video) return doc;
  let root: Element = video.parentElement ?? doc.documentElement;
  while (root.parentElement && queryCaptionNodes(root).length === 0) {
    root = root.parentElement;
  }
  return root;
}

function queryCaptionNodes(root: ParentNode): Element[] {
  if (!('querySelectorAll' in root)) return [];
  return [...root.querySelectorAll(CAPTION_NODE_SELECTOR)].filter((node) => {
    if (node.closest(CAPTION_OVERLAY_HOST)) return false;
    if (node.closest('button, a, input, textarea, select, nav')) return false;
    const text = (node.textContent ?? '').replace(/\s+/g, ' ').trim();
    if (text.length < 2 || text.length > 240) return false;
    return true;
  });
}
