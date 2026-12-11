import { canonicalLanguage, isPlamoOnlyTarget, JA_EASY_TARGET } from '../../shared/languages';
import { sha256Hex } from '../model/sha256';
import { sanitizeGlossary } from '../prompt/pfml3';
import { sanitizeTranslationInput } from '../text/sanitize';
import type { Formality, GlossaryEntry } from '../types';

export interface CacheKeyInput {
  model: string;
  tgt: string;
  form: Formality;
  text: string;
  src?: string | undefined;
  glossary?: readonly GlossaryEntry[] | undefined;
  /** webgpu, cpu-wasm, local-server, or chrome. Keeps a bad GPU string from being replayed on CPU. */
  backend?: string | undefined;
  /** Text the prompt carries beside the segment, such as the caption line before it. */
  context?: string | undefined;
}

function fnv1a(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash.toString(16).padStart(8, '0');
}

export function glossaryVersion(glossary: readonly GlossaryEntry[] | undefined): string {
  if (!glossary || glossary.length === 0) return 'none';
  return fnv1a(glossary.map((entry) => `${entry.source}\u0000${entry.target}`).join('\u0001'));
}

function languagePart(value: string | undefined): string {
  if (!value || value.trim().length === 0) return 'auto';
  // Easy Japanese must stay distinct from its Japanese source in the cache.
  if (isPlamoOnlyTarget(value)) return JA_EASY_TARGET;
  return canonicalLanguage(value) ?? value.trim().toLowerCase();
}

/**
 * The model reads the context with the segment, so the same line comes out differently after
 * another line: "It was light." is 軽かったです after a sentence about a box and 明るかったです
 * after one about windows. A request without context keeps the key it always had.
 */
function contextPart(context: string | undefined): string[] {
  if (!context || context.trim().length === 0) return [];
  return [`ctx:${sha256Hex(context)}`];
}

/**
 * Cache key layout. v3 adds the result policy segment below, so entries written by v2 (before
 * answers were checked before they were stored) are never read again.
 */
const CACHE_KEY_VERSION = 'v3';

/**
 * Rules an answer passes before it is stored, and the post-processing it got:
 * `pv1` placeholder validator 1 (an answer with broken `<iN>` / inline tags is not stored),
 * `ge1` glossary enforcement 1 (source terms left in the answer are replaced by their target).
 * Bump the matching part when either rule changes what is stored, so older answers miss.
 */
const RESULT_POLICY_VERSION = 'pv1.ge1';

export function buildTranslationCacheKey(input: CacheKeyInput): string {
  return [
    CACHE_KEY_VERSION,
    RESULT_POLICY_VERSION,
    input.model,
    input.backend && input.backend.length > 0 ? input.backend : 'unspecified',
    languagePart(input.src),
    languagePart(input.tgt),
    input.form,
    glossaryVersion(sanitizeGlossary(input.glossary ?? [])),
    sha256Hex(sanitizeTranslationInput(input.text)),
    ...contextPart(input.context),
  ].join('|');
}
