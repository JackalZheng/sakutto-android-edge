/**
 * Checks the inline tags of an answer before it may be stored in the translation cache.
 *
 * A page segment is sent with `<iN>` placeholders for its inline elements, and some of them
 * as single-token HTML aliases (`<b>`, `<span>`, ... see `compactPlaceholders`). The page
 * checks every answer again before it paints it and retries a broken one once without tags,
 * so this check does not change what is painted. It keeps an answer that lost, repeated or
 * misnested a tag out of the persistent cache, where it would be served on every later visit.
 */

const WIRE_TAG = /<(\/?)(i\d+|b|i|u|s|span|strong|small|sub|sup)>/g;
/** A placeholder token that is cut short or malformed, such as `<i3` or `</i2 >`. */
const STRAY_PLACEHOLDER = /<\/?i\d+\s*>?/;

interface TagTree {
  /** Tag names in the order they open. */
  names: string[];
  /** Tags that open and close with nothing between them. */
  empty: Set<string>;
}

/** The tags of `text` when they nest and each opens once; null otherwise. */
function readTags(text: string): TagTree | null {
  const names: string[] = [];
  const empty = new Set<string>();
  const stack: { name: string; end: number }[] = [];
  for (const match of text.matchAll(WIRE_TAG)) {
    const name = match[2] ?? '';
    const end = match.index + match[0].length;
    if (match[1] === '') {
      if (names.includes(name)) return null;
      names.push(name);
      stack.push({ name, end });
      continue;
    }
    const open = stack.pop();
    if (!open || open.name !== name) return null;
    if (open.end === match.index) empty.add(name);
  }
  return stack.length === 0 ? { names, empty } : null;
}

export interface PlaceholderCheckOptions {
  /**
   * An answer with no tags at all is a whole plain translation. Chat models are sent the text
   * without tags and the Chrome translator may drop them, so their plain answers are kept;
   * PLaMo is asked to keep every tag, and a plain answer from it is a broken one.
   */
  allowPlain?: boolean;
}

/**
 * Whether `translation` carries the tags of `source`: each tag once, nested, and no other tag.
 * A tag that is empty in the source (a piece that is not sent, such as an image) may be left
 * out, as the page puts it back. A source without tags, or whose tags do not nest (page text
 * that only looks like a tag), is not checked.
 */
export function placeholdersIntact(
  source: string,
  translation: string,
  options: PlaceholderCheckOptions = {},
): boolean {
  const expected = readTags(source);
  if (!expected || expected.names.length === 0) return true;

  const allowed = new Set(expected.names);
  const rest = translation.replace(WIRE_TAG, (tag, _slash: string, name: string) =>
    allowed.has(name) ? '' : tag,
  );
  if (STRAY_PLACEHOLDER.test(rest)) return false;

  const actual = readTags(translation);
  if (!actual) return false;
  if (actual.names.some((name) => !allowed.has(name))) return false;

  const required = expected.names.filter((name) => !expected.empty.has(name));
  if (actual.names.length === 0) return required.length === 0 || options.allowPlain === true;
  return required.every((name) => actual.names.includes(name));
}
