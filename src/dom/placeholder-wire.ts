import { chunkForTranslation } from '@sakutto/core/engine/text/sentences';
import { placeholderIds, type InlineFrame, type KeptPiece, type SegmentModel } from './segment';

/**
 * A request can leave out the placeholder tags that tell the model nothing, and put them back
 * into the answer:
 *
 * - a tag around the whole text (`<i1>Read more</i1>`, a block that is one link) says only
 *   that the translation goes inside it;
 * - a tag whose whole content is another tag (`<i4><i3>1 hour ago</i3></i4>`, a link in a
 *   span) says the same thing twice.
 *
 * The model writes a tag back in about four tokens, and on pages made of links the tags were
 * most of what it wrote: 70% of the output tokens of a saved Hacker News front page, 42% to
 * 48% on GitHub, BBC News and arXiv pages. These two rules remove 31% to 73% of the tags there.
 * Every tag left out is also one the model can no longer drop or misplace, which sent the
 * block through a second, flattened request.
 */
export interface PlaceholderWire {
  /** The source as it is sent. */
  readonly text: string;
  /**
   * Puts the tags back into a translation of `text`, or of one of the pieces `text` was cut
   * into. Text that is still arriving (`final: false`) may end inside a tag; it is left as it
   * is until the rest arrives.
   */
  expand(translation: string, piece: WirePiece): string;
  /**
   * What `expand` puts before the first piece and after the last one: the tags around the
   * whole text and the space that was just inside them. Empty when no such tag was left out.
   */
  readonly head: string;
  readonly tail: string;
  /** A piece cut from the source with all of its tags, as it is sent. */
  strip(piece: string): string;
}

export interface WirePiece {
  /** The piece that starts the text. */
  first: boolean;
  /** The piece that ends the text. */
  last: boolean;
  /** The whole answer for the piece, not text that is still arriving. */
  final: boolean;
}

interface TagNode {
  id: string;
  children: WireNode[];
}

type WireNode = string | TagNode;

const TAG = /<(\/?)(i\d+)>/g;

const open = (id: string): string => `<${id}>`;
const close = (id: string): string => `</${id}>`;

/** The source as a tree, with the text between the tags untouched. Null when they do not nest. */
function parse(source: string, ids: ReadonlySet<string>): WireNode[] | null {
  const root: WireNode[] = [];
  const stack: TagNode[] = [];
  let position = 0;
  const push = (node: WireNode): void => {
    (stack.at(-1)?.children ?? root).push(node);
  };

  for (const match of source.matchAll(TAG)) {
    const id = match[2] ?? '';
    // Page text that happens to look like a tag stays text, as it does when the answer is read.
    if (!ids.has(id)) continue;
    if (match.index > position) push(source.slice(position, match.index));
    position = match.index + match[0].length;
    if (match[1] === '') {
      const node: TagNode = { id, children: [] };
      push(node);
      stack.push(node);
    } else if (stack.pop()?.id !== id) {
      return null;
    }
  }
  if (stack.length > 0) return null;
  if (position < source.length) push(source.slice(position));
  return root;
}

function serialize(nodes: readonly WireNode[]): string {
  let output = '';
  for (const node of nodes) {
    output +=
      typeof node === 'string' ? node : open(node.id) + serialize(node.children) + close(node.id);
  }
  return output;
}

/**
 * Merges a tag with the tag that is its whole content. The inner tag stays, so an inline code
 * or a subscript placeholder keeps its own text; `outer` records what wrapped it.
 */
function merge(nodes: readonly WireNode[], outer: Map<string, string[]>): WireNode[] {
  return nodes.map((node) => {
    if (typeof node === 'string') return node;
    const children = merge(node.children, outer);
    const only = children.length === 1 ? children[0] : undefined;
    if (only === undefined || typeof only === 'string') return { id: node.id, children };
    outer.set(only.id, [node.id, ...(outer.get(only.id) ?? [])]);
    return only;
  });
}

/**
 * A tag around the whole text keeps it in one request however long it is, because a long text
 * is cut only outside its tags. Without that tag the text is cut wherever it leaves its other
 * tags, which can be between two letters. So the tag goes only when what is left is cut like
 * any other text: it is plain, or short enough to stay whole.
 */
function cutsLikePlainText(children: readonly WireNode[]): boolean {
  if (children.every((child) => typeof child === 'string')) return true;
  return chunkForTranslation(serialize(children)).length <= 1;
}

/** Placeholders that hold their own text in place: inline code, subscripts and superscripts. */
function atomicIds(children: readonly InlineFrame[], ids = new Set<string>()): Set<string> {
  for (const child of children) {
    if (child.gaps.length === 0) ids.add(child.id);
    atomicIds(child.children, ids);
  }
  return ids;
}

/**
 * The punctuation a translation writes for the source's: a full-width or Japanese mark for an
 * ASCII one. Used to find, in an answer that dropped the empty tag of a piece, the mark the
 * piece stood beside.
 */
const MARKS: Readonly<Record<string, string>> = {
  '(': '(（',
  ')': ')）',
  ',': ',、，',
  '.': '.。．',
  ':': ':：',
  ';': ';；',
  '!': '!！',
  '?': '?？',
  '[': '[［「',
  ']': ']］」',
  '|': '|｜',
  '/': '/／',
  '"': '"“”「」',
  "'": "'‘’「」",
};

function marksFor(character: string): string | null {
  if (MARKS[character]) return MARKS[character];
  return /^[\p{P}\p{S}]$/u.test(character) ? character : null;
}

/** Where in a stretch of answer text a piece goes when its tag was dropped. */
function droppedPlace(stretch: string, piece: KeptPiece): number {
  const leading = stretch.length - stretch.trimStart().length;
  const trailing = stretch.trimEnd().length;
  // A piece that started or ended its run of text still does.
  if (piece.before.length === 0) return leading;
  if (piece.after.length === 0) return trailing;
  const characters = [...stretch];
  const offset = (index: number): number => characters.slice(0, index).join('').length;
  const before = marksFor(piece.before.trim());
  if (before) {
    let at = characters.findIndex((character) => before.includes(character));
    if (at >= 0) {
      at += 1;
      // `| <a>parent</a>`: the space after the mark stays before the piece.
      if (piece.before.endsWith(' ') && /\s/u.test(characters[at] ?? '')) at += 1;
      return offset(at);
    }
  }
  const after = marksFor(piece.after.trim());
  if (after) {
    let at = characters.findIndex((character) => after.includes(character));
    if (at >= 0) {
      if (piece.after.startsWith(' ') && /\s/u.test(characters[at - 1] ?? '')) at -= 1;
      return offset(at);
    }
  }
  // Nothing to go by: after the text, where the piece stood before it had a tag.
  return trailing;
}

interface DroppablePiece {
  id: string;
  piece: KeptPiece;
  parent: string | null;
  /** The tags before and after it in the same frame, nearest first. */
  previous: string[];
  next: string[];
}

function droppablePieces(
  children: readonly InlineFrame[],
  parent: string | null = null,
  out: DroppablePiece[] = [],
): DroppablePiece[] {
  const ids = children.map((child) => child.id);
  children.forEach((child, index) => {
    if (child.kept) {
      out.push({
        id: child.id,
        piece: child.kept,
        parent,
        previous: ids.slice(0, index).reverse(),
        next: ids.slice(index + 1),
      });
    }
    droppablePieces(child.children, child.id, out);
  });
  return out;
}

/**
 * Puts back the empty tag of a piece that is not sent when the answer dropped it. The tag only
 * says where the piece goes, so an answer without it is still a whole translation: it is not
 * worth a second, flattened request, which would put the piece after the text anyway. The tag
 * goes beside the punctuation the piece stood beside (`（<i2></i2>、` for `(<i2></i2>,`), or
 * after the text between its neighbours. An answer that also lost other tags, or whose
 * neighbours are out of order, is returned as it was and fails the tag check as before.
 */
export function restoreDroppedPieces(
  answer: string,
  model: Pick<SegmentModel, 'children'>,
): string {
  let output = answer;
  for (const { id, piece, parent, previous, next } of droppablePieces(model.children)) {
    if (output.includes(open(id)) || output.includes(close(id))) continue;
    // The stretch between the nearest neighbours the answer has: a neighbour that is itself a
    // dropped piece is passed over (the later one), or was just put back (the earlier one).
    const startTag =
      previous.map(close).find((tag) => output.includes(tag)) ?? (parent ? open(parent) : null);
    const from = startTag === null ? 0 : output.indexOf(startTag);
    if (from < 0) continue;
    const start = from + (startTag?.length ?? 0);
    const endTag =
      next.map(open).find((tag) => output.includes(tag)) ?? (parent ? close(parent) : null);
    const end = endTag === null ? output.length : output.indexOf(endTag, start);
    if (end < 0) continue;
    const at = start + droppedPlace(output.slice(start, end), piece);
    output = `${output.slice(0, at)}${open(id)}${close(id)}${output.slice(at)}`;
  }
  return output;
}

/** The request form of a segment's source, or null when no tag can be left out. */
export function compactPlaceholders(
  source: string,
  model: Pick<SegmentModel, 'children'>,
): PlaceholderWire | null {
  const tree = parse(source, placeholderIds(model));
  if (!tree) return null;

  const outer = new Map<string, string[]>();
  let nodes = merge(tree, outer);
  let wrapper: string[] = [];
  const only = nodes.length === 1 ? nodes[0] : undefined;
  // The text of an atomic placeholder is not sent to be translated, so its tag stays.
  if (
    only !== undefined &&
    typeof only !== 'string' &&
    !atomicIds(model.children).has(only.id) &&
    cutsLikePlainText(only.children)
  ) {
    wrapper = [...(outer.get(only.id) ?? []), only.id];
    outer.delete(only.id);
    nodes = only.children;
  }
  if (wrapper.length === 0 && outer.size === 0) return null;

  const prefix = wrapper.map(open).join('');
  const suffix = [...wrapper].reverse().map(close).join('');

  // Space and line breaks just inside the wrapper are not sent: they would sit at the ends of
  // the request, where the answer is trimmed. They go back with the wrapper, since they can
  // show: `<a>Read the guide </a>` before an untranslated sibling, or a line break in `pre-wrap`.
  const inner = serialize(nodes);
  const text = wrapper.length > 0 ? inner.trim() : inner;
  const lead = wrapper.length > 0 ? inner.slice(0, inner.length - inner.trimStart().length) : '';
  const trail = wrapper.length > 0 ? inner.slice(inner.trimEnd().length) : '';

  const left = new Set([...wrapper, ...[...outer.values()].flat()]);
  const head = prefix + lead;
  const tail = trail + suffix;

  return {
    text,
    head,
    tail,
    strip(piece) {
      const sent = piece.replace(TAG, (tag, _slash: string, id: string) =>
        left.has(id) ? '' : tag,
      );
      return wrapper.length > 0 ? sent.trim() : sent;
    },
    expand(translation, piece) {
      let output =
        outer.size === 0
          ? translation
          : translation.replace(TAG, (tag, slash: string, id: string) => {
              const around = outer.get(id);
              if (!around) return tag;
              return slash === ''
                ? around.map(open).join('') + tag
                : tag + [...around].reverse().map(close).join('');
            });
      if (wrapper.length === 0) return output;
      // An empty answer gets no tags: with them it would pass for a translation and empty the
      // link. Without them it fails the tag check like any answer that lost its tags.
      if (piece.final && output.trim().length === 0) return '';
      // The answer is trimmed where it meets the wrapper, as a whole answer is trimmed.
      if (piece.first) {
        output = output.trimStart();
        if (piece.final || output.length > 0) output = head + output;
      }
      if (piece.last && piece.final) output = output.trimEnd() + tail;
      return output;
    },
  };
}
