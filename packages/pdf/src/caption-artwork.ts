import { boxRight } from './geometry';
import { lineFrom, type TextLine, type TextPiece } from './lines';

const FIGURE_CAPTION = /^Fig(?:ure)?\.?\s*\d+[a-z]?\s*[:.]/iu;
const NEXT_SECTION = /^(?:Fig(?:ure)?\.?\s*\d+|Table\s*\d+|Alt text:)/iu;
const SENTENCE_END = /[.!?]["”’)]*$/u;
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
        piece.fontName === prose.fontName && Math.abs(piece.baseline - prose.baseline) <= em * 0.12,
    )
    .sort((a, b) => a.box.x - b.box.x);
  // Use an unbroken row to bound the caption, even on a page with another column beside it.
  let right = boxRight(prose.box);
  for (const piece of firstRow) {
    if (piece.box.x > right + em * 0.85) break;
    right = Math.max(right, boxRight(piece.box));
  }
  const inCaption = nearby.filter((piece) => boxRight(piece.box) <= right + em * 0.2);
  const bodyRuns = inCaption.filter((piece) => piece.fontName === prose.fontName);
  const labelFonts = repeatedPlotFonts(inCaption, bodyRuns, prose);
  if (labelFonts.size === 0) return null;

  const rows: TextLine[] = [];
  let baseline = prose.baseline;
  while (true) {
    const rowPieces = inCaption.filter(
      (piece) =>
        !labelFonts.has(piece.fontName) && Math.abs(piece.baseline - baseline) <= em * 0.12,
    );
    // Retain offset inline notation next to the end of a caption run.
    for (const piece of inCaption) {
      if (
        piece.math &&
        !labelFonts.has(piece.fontName) &&
        Math.abs(piece.baseline - baseline) > em * 0.12 &&
        Math.abs(piece.baseline - baseline) <= em * 0.35 &&
        rowPieces.some(
          (run) =>
            piece.box.x >= boxRight(run.box) - em * 0.2 &&
            piece.box.x <= boxRight(run.box) + em * 0.35,
        )
      )
        rowPieces.push(piece);
    }
    const row = lineFrom(rowPieces.sort((a, b) => a.box.x - b.box.x));
    if (rows.length === 0 ? !FIGURE_CAPTION.test(row.text) : NEXT_SECTION.test(row.text)) break;
    rows.push(row);

    // A short sentence ending marks the end of a wrapped caption. A full row can end
    // with a period even though the caption continues on the next line.
    if (SENTENCE_END.test(row.text) && boxRight(row.box) - left < (right - left) * 0.85) break;
    let next = Infinity;
    for (const piece of bodyRuns) {
      const gap = piece.baseline - baseline;
      if (Math.abs(piece.box.x - left) <= em * 0.2 && gap >= em * 0.65 && gap <= em * 1.6) {
        next = Math.min(next, piece.baseline);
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

function repeatedPlotFonts(
  pieces: readonly TextPiece[],
  bodyRuns: readonly TextPiece[],
  prose: TextPiece,
): Set<string> {
  const labels = new Map<string, TextPiece[]>();
  for (const piece of pieces) {
    if (
      piece.fontName === prose.fontName ||
      piece.math ||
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
