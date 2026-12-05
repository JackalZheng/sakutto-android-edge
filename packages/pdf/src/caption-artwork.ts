import { boxRight } from './geometry';
import { lineFrom, type TextLine, type TextPiece } from './lines';

const FIGURE_CAPTION = /^Fig(?:ure)?\.?\s*\d+[a-z]?\s*[:.]/iu;
const NEXT_SECTION = /^(?:Fig(?:ure)?\.?\s*\d+|Table\s*\d+|Alt text:)/iu;
const SENTENCE_END = /[.!?]["”’)]*$/u;
const PANEL_START = /^\((?:[a-z]|left|right|top|bottom|upper|lower|cent(?:er|re))\)\s/iu;
const PLOT_LABEL = /\p{L}{2,}[^\p{L}\p{N}]+\p{L}{2,}/u;

interface RecoveredCaption {
  lines: TextLine[];
  artwork: TextLine[];
}

/** Recover caption rows only when a repeated plot label overlaps caption ink in another font. */
export function separateCaptionArtwork(lines: readonly TextLine[]): {
  remaining: readonly TextLine[];
  recovered: RecoveredCaption[];
} {
  const anchors = lines.filter((line) => FIGURE_CAPTION.test(line.text) && line.pieces.length > 1);
  if (anchors.length === 0) return { remaining: lines, recovered: [] };

  const pieces = lines.flatMap((line) => line.pieces);
  const used = new Set<TextPiece>();
  const recovered: RecoveredCaption[] = [];
  for (const anchor of anchors) {
    if (anchor.pieces.some((piece) => used.has(piece))) continue;
    const caption = recoverCaption(
      anchor,
      pieces.filter((piece) => !used.has(piece)),
    );
    if (!caption) continue;
    recovered.push(caption);
    for (const line of [...caption.lines, ...caption.artwork]) {
      for (const piece of line.pieces) used.add(piece);
    }
  }
  if (used.size === 0) return { remaining: lines, recovered };

  const remaining = lines.flatMap((line) => {
    const rest = line.pieces.filter((piece) => !used.has(piece));
    if (rest.length === line.pieces.length) return [line];
    return rest.length > 0 ? [lineFrom(rest)] : [];
  });
  return { remaining, recovered };
}

function recoverCaption(anchor: TextLine, pieces: readonly TextPiece[]): RecoveredCaption | null {
  // The prose run is usually longer than the caption number and the overlapping plot labels.
  const prose = anchor.pieces
    .filter((piece) => !piece.math && piece.displayed === 0)
    .reduce<TextPiece | undefined>(
      (longest, piece) => (!longest || piece.text.length > longest.text.length ? piece : longest),
      undefined,
    );
  if (!prose || prose.text.length < 28 || prose.size <= 0) return null;

  const em = prose.size;
  const left = anchor.box.x;
  const nearby = pieces.filter(
    (piece) =>
      piece.displayed === 0 &&
      piece.box.x >= left - em * 0.2 &&
      piece.baseline >= prose.baseline - em * 0.55 &&
      piece.baseline <= prose.baseline + em * 20,
  );
  const firstRow = nearby
    .filter(
      (piece) =>
        Math.abs(piece.baseline - prose.baseline) <= em * 0.12 &&
        Math.abs(piece.size - em) <= em * 0.25,
    )
    .sort((a, b) => a.box.x - b.box.x);
  const provisionalRight = captionRowRight(prose, firstRow);
  const provisional = nearby.filter((piece) => boxRight(piece.box) <= provisionalRight + em * 0.2);
  const labelFonts = repeatedPlotFonts(provisional, prose);
  if (labelFonts.size === 0) return null;

  // A plot run may have bridged a gap to the next column in the provisional row.
  const right = captionRowRight(
    prose,
    firstRow.filter((piece) => !labelFonts.has(piece.fontName)),
  );
  const inCaption = provisional.filter((piece) => boxRight(piece.box) <= right + em * 0.2);
  if (right < provisionalRight && repeatedPlotFonts(inCaption, prose).size !== labelFonts.size) {
    return null;
  }
  const captionRuns = inCaption.filter((piece) => !labelFonts.has(piece.fontName));
  const bodyRuns = inCaption.filter((piece) => piece.fontName === prose.fontName);
  const leftStarts = captionRuns.filter(
    (piece) =>
      Math.abs(piece.box.x - left) <= em * 0.2 &&
      (piece.math || Math.abs(piece.size - em) <= em * 0.25),
  );

  const rows: TextLine[] = [];
  let baseline = prose.baseline;
  while (true) {
    const rowPieces = captionRuns.filter(
      (piece) => Math.abs(piece.baseline - baseline) <= em * 0.12,
    );
    // Retain offset inline notation next to a caption run, including a leading symbol.
    for (const piece of captionRuns) {
      if (
        piece.math &&
        Math.abs(piece.baseline - baseline) > em * 0.12 &&
        Math.abs(piece.baseline - baseline) <= em * 0.35 &&
        rowPieces.some((run) => {
          const gap =
            Math.max(piece.box.x, run.box.x) - Math.min(boxRight(piece.box), boxRight(run.box));
          return gap >= -em * 0.2 && gap <= em * 0.35;
        })
      )
        rowPieces.push(piece);
    }
    const row = lineFrom(rowPieces.sort((a, b) => a.box.x - b.box.x));
    const previous = rows.at(-1);
    if (previous ? NEXT_SECTION.test(row.text) : !FIGURE_CAPTION.test(row.text)) break;
    if (previous && SENTENCE_END.test(previous.text) && !PANEL_START.test(row.text)) {
      const step = baseline - previous.baseline;
      const earlier = rows.at(-2);
      // A new sentence can wrap onto a compact row or repeat the caption's established
      // baseline interval. Alignment by itself can also describe the next body paragraph.
      const followsCaptionSpacing =
        earlier && Math.abs(step - (previous.baseline - earlier.baseline)) <= em * 0.08;
      if (step > em * 1.1 && !followsCaptionSpacing) break;
    }
    rows.push(row);

    if (SENTENCE_END.test(row.text) && boxRight(row.box) - left < (right - left) * 0.85) break;
    let next = Infinity;
    for (const run of bodyRuns) {
      const gap = run.baseline - baseline;
      if (
        gap >= em * 0.65 &&
        gap <= em * 1.6 &&
        leftStarts.some((start) => {
          const offset = Math.abs(start.baseline - run.baseline);
          if (offset <= em * 0.12) return true;
          return (
            start.math &&
            offset <= em * 0.35 &&
            Math.abs(run.box.x - boxRight(start.box)) <= em * 0.35
          );
        })
      ) {
        next = Math.min(next, run.baseline);
      }
    }
    if (!Number.isFinite(next)) break;
    baseline = next;
  }
  const last = rows.at(-1);
  if (!last || !SENTENCE_END.test(last.text)) return null;

  // Keep each plot run as original artwork so it cannot rejoin another translated block.
  const artwork = inCaption
    .filter(
      (piece) =>
        labelFonts.has(piece.fontName) &&
        rows.some((row) => Math.abs(piece.baseline - row.baseline) <= em * 0.55),
    )
    .map((piece) => lineFrom([piece]));
  return { lines: rows, artwork };
}

/** Bound the caption by its uninterrupted first row, even beside another column. */
function captionRowRight(prose: TextPiece, firstRow: readonly TextPiece[]): number {
  let right = boxRight(prose.box);
  for (const piece of firstRow) {
    if (piece.box.x > right + prose.size * 0.85) break;
    right = Math.max(right, boxRight(piece.box));
  }
  return right;
}

function repeatedPlotFonts(pieces: readonly TextPiece[], prose: TextPiece): Set<string> {
  const bodyRuns = pieces.filter((piece) => piece.fontName === prose.fontName);
  const labels = new Map<string, TextPiece[]>();
  for (const piece of pieces) {
    if (
      piece.fontName === prose.fontName ||
      piece.math ||
      // Require evidence near the caption opening before separating artwork.
      piece.baseline > prose.baseline + prose.size * 1.6 ||
      !PLOT_LABEL.test(piece.text) ||
      !bodyRuns.some((run) => {
        const overlap =
          Math.min(boxRight(piece.box), boxRight(run.box)) - Math.max(piece.box.x, run.box.x);
        return (
          overlap >= piece.box.width * 0.75 &&
          Math.abs(piece.baseline - run.baseline) <= prose.size * 0.55
        );
      })
    )
      continue;
    const label = piece.text.trim().replace(/\s+/gu, ' ');
    const occurrences = labels.get(label) ?? [];
    occurrences.push(piece);
    labels.set(label, occurrences);
  }
  const fonts = new Set<string>();
  for (const copies of labels.values()) {
    if (copies.length < 2) continue;
    for (const piece of copies) fonts.add(piece.fontName);
  }
  return fonts;
}
