import { sanitizeGlossary } from '@sakutto/core/engine/prompt/pfml3';
import type {
  GlossaryEntry,
  IdentifiedEngine,
  TranslateOptions,
  TranslateSegment,
  TranslationChunk,
} from '@sakutto/core/engine/types';

/**
 * Glossary terms are sent with the prompt, but a small model can still copy a term into its
 * answer untranslated, and the Chrome translator never sees the glossary. After the answer
 * is finished, a source term that is still in it is replaced by the user's target term.
 *
 * - Only terms whose source text is in the segment are used, the same filter as the prompt.
 * - Inline tags (`<i3>`, `</b>`, a cut-short `<i3`) are never touched: only the text between
 *   them is searched, so tag names, ids and pairs stay as they were.
 * - Matching is case-sensitive, like the prompt filter, so a common word in the answer that
 *   only differs in case is left alone.
 * - A term that starts or ends with a Latin, Greek or Cyrillic letter or a digit only matches
 *   as a whole word (`Go` is not replaced inside `Google`); CJK terms match anywhere.
 * - Longer terms win over shorter ones they contain, and every target term is matched as
 *   itself and kept, so a target that contains its source (`Go` → `Go 言語`) is not replaced
 *   again. One pass over the text: nothing that was put in is searched a second time.
 */

/** Inline tags of the request, and placeholder tokens that are cut short or malformed. */
const TAG_TOKEN = /<\/?(?:i\d+|b|i|u|s|span|strong|small|sub|sup)\s*>|<\/?i\d+\s*>?/g;
const WORD_EDGE = /[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{N}_]/u;
const WORD_CHAR = '[\\p{Script=Latin}\\p{Script=Greek}\\p{Script=Cyrillic}\\p{N}_]';

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function termPattern(term: string): string {
  const before = WORD_EDGE.test(term.charAt(0)) ? `(?<!${WORD_CHAR})` : '';
  const after = WORD_EDGE.test(term.charAt(term.length - 1)) ? `(?!${WORD_CHAR})` : '';
  return `${before}${escapeRegExp(term)}${after}`;
}

/** Entries that apply to `source`; empty when nothing would change. */
export function glossaryEntriesFor(
  source: string,
  glossary: readonly GlossaryEntry[] | undefined,
): GlossaryEntry[] {
  if (!glossary || glossary.length === 0) return [];
  return sanitizeGlossary(glossary).filter(
    (entry) =>
      entry.source !== entry.target &&
      // A term that holds a tag, or anything that could read as one, is left to the model.
      !/[<>]/.test(entry.source) &&
      !/[<>]/.test(entry.target) &&
      source.includes(entry.source),
  );
}

/**
 * Replaces source terms that are still in `translation` with their target terms. Returns
 * `translation` itself when no glossary term applies to `source`.
 */
export function enforceGlossary(
  translation: string,
  source: string,
  glossary: readonly GlossaryEntry[] | undefined,
): string {
  const entries = glossaryEntriesFor(source, glossary);
  if (entries.length === 0 || translation.length === 0) return translation;

  const replacement = new Map<string, string>();
  for (const entry of entries) replacement.set(entry.source, entry.target);
  const terms = new Set<string>();
  for (const entry of entries) {
    terms.add(entry.source);
    terms.add(entry.target);
  }
  const ordered = [...terms].sort((a, b) => b.length - a.length);
  const pattern = new RegExp(ordered.map(termPattern).join('|'), 'gu');

  // A target is kept as it is; a source that is also another entry's target is kept too.
  const targets = new Set(entries.map((entry) => entry.target));
  const replaceText = (text: string): string =>
    text.replace(pattern, (match) =>
      targets.has(match) ? match : (replacement.get(match) ?? match),
    );

  let output = '';
  let position = 0;
  for (const tag of translation.matchAll(TAG_TOKEN)) {
    output += replaceText(translation.slice(position, tag.index)) + tag[0];
    position = tag.index + tag[0].length;
  }
  output += replaceText(translation.slice(position));
  return output === translation ? translation : output;
}

/**
 * Applies `enforceGlossary` to each finished answer of `inner`. Streamed text is passed on
 * as it is; the finished answer replaces it on the page. Failed segments (`error`) carry the
 * source text and are left alone.
 */
export class GlossaryEnforcingEngine implements IdentifiedEngine {
  constructor(private readonly inner: IdentifiedEngine) {}

  get kind() {
    return this.inner.kind;
  }

  async *translate(
    segments: readonly TranslateSegment[],
    options: TranslateOptions,
  ): AsyncIterable<TranslationChunk> {
    if (!options.glossary || options.glossary.length === 0) {
      yield* this.inner.translate(segments, options);
      return;
    }
    const sources = new Map(segments.map((segment) => [segment.id, segment.text]));
    for await (const chunk of this.inner.translate(segments, options)) {
      if (chunk.final === undefined || chunk.error === true) {
        yield chunk;
        continue;
      }
      const source = sources.get(chunk.id);
      const final =
        source === undefined ? chunk.final : enforceGlossary(chunk.final, source, options.glossary);
      yield final === chunk.final ? chunk : { ...chunk, final };
    }
  }
}
