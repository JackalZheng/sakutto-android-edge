import { hasSentenceTerminator } from '@sakutto/core/engine/text/sentences';
import { shouldPreserveNewlines } from './x-post';

export type VisibilityBand = 'visible' | 'near' | 'far';

export type ContentKind = 'prose' | 'chrome';

const PROSE_TAGS: ReadonlySet<string> = new Set([
  'p',
  'h1',
  'h2',
  'h3',
  'h4',
  'h5',
  'h6',
  'blockquote',
  'figcaption',
  'dd',
  'dt',
  'li',
]);

const CHROME_SELECTOR = [
  'nav',
  'header',
  'footer',
  'aside',
  'button',
  '[role="navigation"]',
  '[role="banner"]',
  '[role="contentinfo"]',
  '[role="button"]',
  '[role="menu"]',
].join(', ');

const METADATA_SELECTOR = [
  '.hatnote',
  '.shortdescription',
  '.coordinates',
  '#coordinates',
  '.infobox',
  '.navbox',
  '.vertical-navbox',
  '.sidebar',
  '.sistersitebox',
  '.metadata',
  '.reflist',
  '.mw-references-wrap',
  'ol.references',
  '#catlinks',
  '.mw-authority-control',
  '.side-box',
].join(', ');

/**
 * Navigation, sidebars and controls wait behind the article. A paragraph inside
 * `<main>` or `<article>` stays prose even when the page header is chrome.
 */
export function isChromeBlock(block: Element): boolean {
  const host = block.closest(CHROME_SELECTOR);
  if (!host) return false;
  const main = block.closest('main, article, [role="main"]');
  if (main && !main.contains(host)) return false;
  // A `<header>` inside the article is the article's own title block, and an `<h1>` is the
  // page title wherever the site put it. Treating either as navigation sent the headline
  // to the back of the queue, so it stayed in English after the body was translated. The
  // date, category and tag labels beside the headline still wait: ahead of the body they
  // held the first paragraph back by a whole packed request on the CPU.
  if (host.localName === 'header') {
    if (block.localName === 'h1') return false;
    if (main !== null && (HEADING.test(block.localName) || isParagraphLength(block))) return false;
  }
  return true;
}

const HEADING = /^h[1-6]$/u;
/** The length at which `contentKind` already reads an untagged block as prose. */
const PARAGRAPH_CHARS = 80;

function isParagraphLength(block: Element): boolean {
  return (block.textContent ?? '').trim().length >= PARAGRAPH_CHARS;
}

/** Hatnotes, coordinates, infoboxes and reference lists wait behind the article body. */
export function isMetadataBlock(block: Element): boolean {
  return block.closest(METADATA_SELECTOR) !== null;
}

export function contentKind(block: Element): ContentKind {
  if (isChromeBlock(block) || isMetadataBlock(block)) return 'chrome';
  const tag = block.tagName.toLowerCase();
  if (PROSE_TAGS.has(tag)) return 'prose';
  const length = (block.textContent ?? '').trim().length;
  if (length >= PARAGRAPH_CHARS && (tag === 'div' || tag === 'section' || tag === 'td')) {
    return 'prose';
  }
  return 'chrome';
}

/**
 * Prose a reader actually waits for: a heading, or body copy that reads like a
 * paragraph. Short tags, tabs, bylines and list labels are `prose` to the segment
 * builder, but they are not what a first visible paint measures. Counting them
 * spends the sentence-mode fast-path slots on chrome, and queuing them ahead of
 * the main column lets a row of tags take the model slots the lead needs.
 */
export function isBodyProse(block: Element | undefined): boolean {
  if (!block || isChromeBlock(block) || isMetadataBlock(block)) return false;
  const tag = block.localName;
  // X post copy is a div, not a prose tag. Its body carries the tweetText id (logged in)
  // or paints raw pre-wrap newlines (guest); both are the lead a sentence-mode reader waits
  // for, and treating them as chrome pushes them behind bylines and tabs on the page.
  const xBody = block.matches('[data-testid="tweetText"]') || shouldPreserveNewlines(block);
  if (!PROSE_TAGS.has(tag) && !xBody) return false;
  const text = (block.textContent ?? '').trim();
  if (HEADING.test(tag)) return text.length > 0;
  if (text.length >= PARAGRAPH_CHARS) return true;
  return hasSentenceTerminator(text);
}

export function bandForRect(
  rect: Pick<DOMRect, 'top' | 'bottom' | 'width' | 'height'>,
  viewportHeight: number,
): VisibilityBand {
  if (rect.width === 0 && rect.height === 0) return 'far';
  const height = viewportHeight > 0 ? viewportHeight : 800;
  if (rect.bottom > 0 && rect.top < height) return 'visible';
  if (rect.bottom > -height && rect.top < height * 2) return 'near';
  return 'far';
}

/**
 * Lower values run first. Selection is 0. Within each visibility band, article prose
 * runs before navigation/infobox chrome, while visible chrome still completes ahead
 * of off-screen near/far prose so the viewport becomes readable without waiting for
 * the rest of a long page.
 */
export function translationPriority(
  band: VisibilityBand | 'selection',
  index: number,
  kind: ContentKind | 'selection',
): number {
  if (band === 'selection' || kind === 'selection') return 0;

  const bandBase = band === 'visible' ? 10 : band === 'near' ? 34 : 58;
  const kindOffset = kind === 'prose' ? 0 : 12;
  const order = Math.min(Math.max(index, 0), 2000) * 0.004;
  return Math.max(-100, Math.min(100, Number((bandBase + kindOffset + order).toFixed(2))));
}

/**
 * How many viewport heights ahead the page asks the model to translate. This is prefetch for
 * the model itself: text that is about to scroll into view is queued before it is visible,
 * so scrolling finds a finished translation instead of waiting for a cold request.
 *
 * 1.3.0: the same on every backend. Until then the GPU tier looked 2 screens ahead and the CPU
 * tiers 1 (c8) or 0.5 (c4, c1); with one slot on both (phone harness, POCO F5 Pro) the GPU's
 * faster-looking titles were mostly this prefetch, so the CPU gets it too. Visible text still
 * runs first (`translationPriority`, and `PageSession` hands an engine slot over to it).
 */
export const LOOKAHEAD_SCREENS = 2;

type LookaheadTier = 'g' | 'c8' | 'c4' | 'c1' | null;
type LookaheadPace = 'fast' | 'quality';
type LookaheadSource = 'in-browser' | 'local-server';

/**
 * One argument (`'fast'`, `'quality'`, or none) is the phone prefetch: the same two screens
 * on every backend, three when the reader asked to look further ahead.
 * A tier (and optional engine source) is the desktop schedule: GPU and a local server look
 * two screens ahead, the wide CPU tier one, and the small CPU tiers half a screen.
 */
export function lookaheadScreens(pace?: LookaheadPace): number;
export function lookaheadScreens(
  tier: LookaheadTier,
  pace?: LookaheadPace,
  engineSource?: LookaheadSource,
): number;
export function lookaheadScreens(
  tierOrPace?: LookaheadTier | LookaheadPace,
  pace?: LookaheadPace,
  engineSource?: LookaheadSource,
): number {
  if (
    engineSource === undefined &&
    pace === undefined &&
    (tierOrPace === undefined || tierOrPace === 'fast' || tierOrPace === 'quality')
  ) {
    const forkPace: LookaheadPace = tierOrPace === 'fast' ? 'fast' : 'quality';
    return forkPace === 'fast' ? LOOKAHEAD_SCREENS + 1 : LOOKAHEAD_SCREENS;
  }
  const tier: LookaheadTier =
    tierOrPace === 'fast' || tierOrPace === 'quality' || tierOrPace === undefined
      ? null
      : tierOrPace;
  const resolvedPace = pace ?? 'quality';
  const base =
    engineSource === 'local-server'
      ? 2
      : tier === 'g'
        ? 2
        : tier === 'c4' || tier === 'c1'
          ? 0.5
          : 1;
  return resolvedPace === 'fast' ? base + 1 : base;
}

/**
 * Page requests kept in flight on a one-slot engine (every phone backend and the CPU since
 * 1.3.0): one for the slot, plus two waiting in the engine's own priority queue, so the model
 * never sits idle for the round trip between one request finishing and the page sending the
 * next. Few enough that a block scrolling into view waits behind at most one running request:
 * the waiting ones have not reached the model, so they can be overtaken (engine priority) or
 * handed back (`PageSession` preempts a prefetched request for visible text).
 */
/**
 * One-slot page window (every phone backend): one request in the slot, plus two waiting in
 * the engine queue so the model never sits idle, and few enough that a visible block can
 * take a prefetched request back.
 */
export const TRANSLATION_CONCURRENCY = 3;
/**
 * A multi-slot WebGPU engine (desktop GPUs: 4 or 16 slots in waves): enough requests in flight
 * to fill a wave and have the next one waiting. Unchanged from 1.2.x.
 */
export const WAVE_TRANSLATION_CONCURRENCY = 32;

/** Requests the page keeps in flight for an engine with `parallel` slots (null: not known yet). */
export function pageRequestsInFlight(parallel: number | null | undefined): number {
  return parallel !== null && parallel !== undefined && parallel > 1
    ? WAVE_TRANSLATION_CONCURRENCY
    : TRANSLATION_CONCURRENCY;
}

/**
 * A prefetched request still waiting (nothing streamed yet) is handed back for a visible block
 * when it sits at least one band (12, see `translationPriority`) behind it.
 */
export const PREEMPT_PRIORITY_GAP = 12;

/** Page requests kept in flight on a single CPU tier before the engine reports its slot count. */
const SINGLE_TIER_CONCURRENCY = 2;
/** Page requests kept in flight on parallel CPU tiers (4 slots + 4 queued). */
export const CPU_PARALLEL_CONCURRENCY = 8;
/** Enough requests in flight on the GPU tier to fill a wave and have the next one waiting. */
export const GPU_TRANSLATION_CONCURRENCY = 32;
/**
 * Page requests kept in flight toward a local HTTP server. The server itself is limited by
 * `localServerParallel`; the page sends several extra so a finished slot is never idle
 * waiting on the next round trip. Waves are a WebGPU concern and are not used here.
 */
export const LOCAL_SERVER_TRANSLATION_CONCURRENCY = 16;

export function localServerPageConcurrency(parallel: number): number {
  return Math.min(GPU_TRANSLATION_CONCURRENCY, Math.max(8, Math.round(parallel) * 4));
}

export function translationConcurrencyFor(
  tier: 'g' | 'c8' | 'c4' | 'c1' | null,
  engineSource: 'in-browser' | 'local-server' | undefined,
  parallel?: number,
): number {
  if (engineSource === 'local-server') {
    return parallel === undefined
      ? LOCAL_SERVER_TRANSLATION_CONCURRENCY
      : localServerPageConcurrency(parallel);
  }
  if (tier === 'g') return GPU_TRANSLATION_CONCURRENCY;
  if (tier === 'c8' || tier === 'c4') return CPU_PARALLEL_CONCURRENCY;
  return SINGLE_TIER_CONCURRENCY;
}
