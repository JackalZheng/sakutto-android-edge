import { describe, expect, it } from 'vitest';
import { layoutPage, type LayoutBlock, type PageLayout } from '@/pdf/layout';
import {
  isPdfBlockSettled,
  PDF_PRIORITY_ROLES,
  countsTowardProgress,
  pdfPageOrderedPriority,
  pdfRequestPriority,
  PdfSession,
  type PdfEngine,
} from '@/pdf/session';
import { translationEchoesSource } from '@/pdf/language';
import { abortError } from '@sakutto/core/engine/errors';
import {
  MAX_PRIORITY,
  isEngineHostRequest,
  serializeTranslateOptions,
} from '@/engine/offscreen/protocol';
import type {
  TranslateOptions,
  TranslateSegment,
  TranslationChunk,
} from '@sakutto/core/engine/types';
import { groupLines, lineFrom } from '@/pdf/lines';
import { piece } from './support/pdf-pieces';

function block(text: string, overrides: Partial<LayoutBlock> = {}): LayoutBlock {
  return {
    box: { x: 40, y: 80, width: 220, height: 24 },
    room: { x: 40, y: 80, width: 220, height: 24 },
    lines: [],
    text,
    role: 'prose',
    fontSize: 10,
    lineHeight: 1.2,
    align: 'left',
    bold: false,
    italic: false,
    column: 0,
    advance: 220,
    writing: 0,
    ...overrides,
  };
}

function layoutOf(text: string): PageLayout {
  return {
    blocks: [block(text)],
    skipped: [],
    bodySize: 10,
    lineHeight: 12,
    pageHeight: 800,
    pageWidth: 600,
    pageIndex: 0,
    obstacles: [],
  };
}

function notationLayoutOf(text: string): PageLayout {
  const layout = layoutOf(text);
  const first = layout.blocks[0];
  if (first) first.lines = [lineFrom([piece(text, 40, 100, 300)])];
  return layout;
}

function sessionOf(
  engine: PdfEngine,
  extras: { target?: string; concurrency?: number } = {},
): PdfSession {
  return new PdfSession({
    engine,
    targetLanguage: extras.target ?? 'ja',
    form: 'polite',
    onChange: () => undefined,
    measure: (text, size) => text.length * size * 0.5,
    concurrency: extras.concurrency ?? 1,
  });
}

async function waitFor(check: () => boolean, timeoutMs = 1000): Promise<void> {
  const started = Date.now();
  while (!check()) {
    if (Date.now() - started > timeoutMs) throw new Error('timed out');
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function engineOf(
  translate: (
    segments: TranslateSegment[],
    options: TranslateOptions,
  ) => AsyncIterable<TranslationChunk>,
): PdfEngine {
  return { translate };
}

describe('PdfSession stream handling', () => {
  it.each([
    {
      shape: 'a tick straddles two runs',
      right: 221,
      x: 215,
      width: 10,
      labelBaseline: 190,
      artwork: true,
    },
    {
      shape: 'a tick sits in the gap between runs',
      right: 224,
      x: 218,
      width: 5,
      labelBaseline: 190,
      artwork: true,
    },
    {
      shape: 'an inline number has no aligned axis labels',
      right: 224,
      x: 218,
      width: 5,
      labelBaseline: 187.5,
      artwork: false,
    },
  ])(
    'keeps the caption translation intact when $shape',
    async ({ right, x, width, labelBaseline, artwork }) => {
      const plot = (text: string, x: number, width: number, baseline = 190) => ({
        ...piece(text, x, baseline, width),
        fontName: 'plot',
      });
      const layout = layoutPage(
        groupLines([
          piece('Figure 4: Observations using', 49, 190, 168),
          piece('the spectrum show the emission profile.', right, 190, 448 - right),
          plot('6.5', x, width),
          plot('Energy (keV)', 90, 54, labelBaseline),
          plot('Energy (keV)', 366, 54, labelBaseline),
        ]),
        { images: [] },
        { width: 620, height: 792, index: 1 },
      );
      expect(layout.skipped.map((block) => block.text).toSorted()).toEqual([
        ...(artwork ? ['6.5'] : []),
        'Energy (keV)',
        'Energy (keV)',
      ]);
      const requests: string[] = [];
      const session = sessionOf(
        engineOf(async function* (segments) {
          for (const segment of segments) {
            requests.push(segment.text);
            yield { id: segment.id, final: '図4：観測スペクトルから放射の分布がわかります。' };
          }
        }),
      );
      session.addPage(1, layout);
      await waitFor(() => session.pageBlocks(1).some(isPdfBlockSettled));

      expect(requests).toEqual([
        artwork
          ? 'Figure 4: Observations using the spectrum show the emission profile.'
          : 'Figure 4: Observations using6.5the spectrum show the emission profile.',
      ]);
      expect(session.pageBlocks(1)[0]).toMatchObject({
        block: { role: 'caption' },
        state: 'done',
        paint: true,
      });
    },
  );

  it.each([
    { source: '2', shift: 2.5, painted: '²' },
    { source: '−2', shift: 4.5, painted: '⁻²' },
  ])(
    'translates a caption word in a legend font and keeps exponent $source',
    async ({ source, shift, painted }) => {
      const plotFont = 'plot';
      const exponent = piece(source, 346, 190 - shift, source.length * 4, { em: 7 });
      const layout = layoutPage(
        [
          lineFrom([
            piece('Figure 4: Observations using the', 49, 190, 165),
            { ...piece('ACIS', 217, 190, 22), fontName: plotFont },
            piece('camera cover 20 cm', 243, 190, 103),
            exponent,
            piece('of the spectrum.', 354, 190, 94),
            { ...piece('Energy (keV)', 90, 188, 54), fontName: plotFont },
            { ...piece('Energy (keV)', 366, 188, 54), fontName: plotFont },
            { ...piece('6.5', 295, 188, 14), fontName: plotFont },
          ]),
        ],
        { images: [] },
        { width: 620, height: 792, index: 1 },
      );
      expect(layout.blocks[0]?.lines[0]?.pieces).toContain(exponent);
      expect(layout.skipped.map((block) => block.text).toSorted()).toEqual([
        '6.5',
        'Energy (keV)',
        'Energy (keV)',
      ]);
      const requests: string[] = [];
      const session = sessionOf(
        engineOf(async function* (segments) {
          for (const segment of segments) {
            requests.push(segment.text);
            yield { id: segment.id, final: '図4：ACISカメラの観測面積は<i0>です。' };
          }
        }),
      );
      session.addPage(1, layout);
      await waitFor(() => session.pageBlocks(1).some(isPdfBlockSettled));

      expect(requests).toHaveLength(1);
      expect(requests[0]).toContain('ACIS');
      expect(requests[0]).not.toMatch(/Energy|6\.5/u);
      expect(requests[0]).toContain('<i0>');
      expect(session.pageBlocks(1)[0]).toMatchObject({
        state: 'done',
        paint: true,
        translation: expect.stringContaining(painted),
      });
    },
  );

  it('translates and paints both rows when an aligned caption continuation is ambiguous', async () => {
    const first = 'Figure 7: The measured spectrum fills the first measure.';
    const second = 'The best-fit model is shown with residuals below.';
    const inputs = [first, second];
    const outputs = [
      '図7：測定スペクトルは最初の範囲を埋めています。',
      '下に最適適合モデルと残差を示します。',
    ];
    const requests: string[] = [];
    const session = sessionOf(
      engineOf(async function* (segments) {
        for (const segment of segments) {
          requests.push(segment.text);
          const output = outputs[inputs.indexOf(segment.text)];
          if (output === undefined)
            throw new Error(`Unexpected translation input: ${segment.text}`);
          yield { id: segment.id, final: output };
        }
      }),
    );
    const lines = [
      lineFrom([
        piece(first, 49, 190, 500),
        { ...piece('Energy (keV)', 98, 188, 54), fontName: 'plot' },
        { ...piece('Energy (keV)', 360, 188, 54), fontName: 'plot' },
      ]),
      lineFrom([piece(second, 49, 202, 280)]),
    ];
    const layout = layoutPage(lines, { images: [] }, { width: 620, height: 792, index: 1 });
    session.addPage(1, layout);
    await waitFor(() => requests.length === 2 && session.pageBlocks(1).every(isPdfBlockSettled));

    expect(requests.toSorted()).toEqual(inputs.toSorted());
    expect(session.pageBlocks(1)).toMatchObject([
      {
        block: { role: 'caption', text: first },
        state: 'done',
        paint: true,
        translation: outputs[0],
      },
      {
        block: { role: 'prose', text: second },
        state: 'done',
        paint: true,
        translation: outputs[1],
      },
    ]);
  });

  it.each([
    ['AIシステムの設計手法', 'AIシステムの設計手法'],
    ['「AIシステムの設計手法」', 'AIシステムの設計手法'],
    ['"AIシステムの設計手法"', 'AIシステムの設計手法'],
    ['“AIシステムの設計手法”', 'AIシステムの設計手法'],
    ['「「AI」システムの設計手法」', '「AI」システムの設計手法'],
    ['「"AI"システムの設計手法」', '"AI"システムの設計手法'],
    ['"人工知能"と"設計手法"', '"人工知能"と"設計手法"'],
    ['AIシステムの設計手法,', 'AIシステムの設計手法'],
    ['「AIシステムの設計手法」、', 'AIシステムの設計手法'],
    ['AIシステムの設計手法。', 'AIシステムの設計手法'],
    ['分析対象としての「AI」。', '分析対象としての「AI」。'],
    ['分析対象としての「AI」...', '分析対象としての「AI」...'],
    ['「AI」と「機械学習」。', '「AI」と「機械学習」。'],
  ])(
    'reassembles a translated reference title without redundant enclosing quotes: %s',
    async (modelOutput, expectedTitle) => {
      const sourceTitle = 'Software engineering for AI systems';
      const source = `[2] A. Example, B. Writer, C. Editor, and D. Researcher, "${sourceTitle}," Journal of Examples, 2026.`;
      const requests: string[] = [];
      const engine = engineOf(async function* (segments) {
        for (const segment of segments) {
          requests.push(segment.text);
          yield { id: segment.id, final: modelOutput };
        }
      });
      const session = sessionOf(engine);
      session.addPage(0, layoutOf(source));
      await waitFor(() => session.pageBlocks(0).some(isPdfBlockSettled));
      expect(requests).toEqual([sourceTitle]);
      expect(session.pageBlocks(0)[0]).toMatchObject({
        state: 'done',
        paint: true,
        translation: source.replace(sourceTitle, expectedTitle),
      });
      expect(session.sweepIncompleteBlocks()).toBe(0);
    },
  );

  it.each([
    {
      authors: '[7] IEEE Computer Society,',
      first: 'IEEE Standard Glossary of Software Engineer-',
      last: 'ing Terminology',
      title: 'IEEE Standard Glossary of Software Engineering Terminology',
      imprint: '. IEEE, 1983, vol. 729, no. 1983.',
      translation: 'IEEE標準ソフトウェア工学用語辞典',
    },
    {
      authors: '[8] Norman L. Johnson, Adrienne W. Kemp, and Samuel Kotz.',
      first: 'Univariate Discrete',
      last: 'Distributions',
      title: 'Univariate Discrete Distributions',
      imprint: '. Third edition, Wiley, 2005. doi:10.1002/0471715816.',
      translation: '一変量離散分布',
    },
    {
      authors: '[8] Norman L. Johnson ,  Adrienne W. Kemp, et al.',
      first: 'Univariate Discrete',
      last: 'Distributions',
      title: 'Univariate Discrete Distributions',
      imprint: '.  Third edition,\n Wiley, 2005.',
      translation: '一変量離散分布',
    },
  ])('translates only the unquoted book title $title', async (example) => {
    const source = `${example.authors} ${example.title}${example.imprint}`;
    const requests: string[] = [];
    const session = sessionOf(
      engineOf(async function* (segments) {
        for (const segment of segments) {
          requests.push(segment.text);
          yield { id: segment.id, final: example.translation };
        }
      }),
    );
    const layout = layoutOf(source);
    layout.blocks[0]!.lines = [
      lineFrom([
        piece(example.authors, 40, 100, 185),
        { ...piece(example.first, 230, 100, 70), fontName: 'book' },
      ]),
      lineFrom([
        { ...piece(example.last, 40, 112, 65), fontName: 'book' },
        piece(example.imprint, 105, 112, 125),
      ]),
    ];
    session.addPage(0, layout);
    await waitFor(() => session.pageBlocks(0).some(isPdfBlockSettled));
    expect(requests).toEqual([example.title]);
    expect(session.pageBlocks(0)[0]).toMatchObject({
      state: 'done',
      translation: `${example.authors} ${example.translation}${example.imprint}`,
    });
    expect(session.sweepIncompleteBlocks()).toBe(0);
  });

  it('sends a chapter as a whole when only its collection uses a different font', async () => {
    const authorsAndTitle = '[9] A. Example. Early Systems.';
    const collection = 'Collected Studies of Software';
    const tail = '. Springer, 2026.';
    const source = `${authorsAndTitle} ${collection}${tail}`;
    const layout = layoutOf(source);
    layout.blocks[0]!.lines = [
      lineFrom([
        piece(authorsAndTitle, 40, 100, 160),
        { ...piece(collection, 205, 100, 65), fontName: 'collection' },
        piece(tail, 270, 100, 90),
      ]),
    ];
    const requests: string[] = [];
    const session = sessionOf(
      engineOf(async function* (segments) {
        for (const segment of segments) {
          requests.push(segment.text);
          yield { id: segment.id, final: 'ソフトウェア工学に関する研究。' };
        }
      }),
    );
    session.addPage(0, layout);
    await waitFor(() => session.pageBlocks(0).some(isPdfBlockSettled));
    expect(requests).toEqual([source]);
  });

  it.each([
    {
      source:
        '[37] As noted by Smith, "the results are consistent with prior work," and the effect persists.',
      request:
        '[37] As noted by Smith, "the results are consistent with prior work," and the effect persists.',
      modelOutput: '[37] スミスの指摘どおり、結果は先行研究と整合し、効果は持続する。',
      expected: '[37] スミスの指摘どおり、結果は先行研究と整合し、効果は持続する。',
    },
    {
      source: '[2] A. Example, B. Writer, "The "hello world" problem," Journal of Examples, 2026.',
      request: 'The "hello world" problem',
      modelOutput: '「hello world」の問題',
      expected: '[2] A. Example, B. Writer, "「hello world」の問題," Journal of Examples, 2026.',
    },
  ])(
    'sends the complete translatable text in $source',
    async ({ source, request, modelOutput, expected }) => {
      const requests: string[] = [];
      const session = sessionOf(
        engineOf(async function* (segments) {
          for (const segment of segments) {
            requests.push(segment.text);
            yield { id: segment.id, final: modelOutput };
          }
        }),
      );
      session.addPage(0, layoutOf(source));
      await waitFor(() => session.pageBlocks(0).some(isPdfBlockSettled));
      expect(requests).toEqual([request]);
      expect(session.pageBlocks(0)[0]?.translation).toBe(expected);
    },
  );

  it('restores title math scripts at their offsets in the full reference', async () => {
    const lines = [
      lineFrom([
        piece('[2] A. Example, “A guide to Λ', 40, 100, 140),
        piece('F', 180, 102, 4, { math: true, em: 7 }),
        piece('(', 184, 100, 4),
        piece('L', 188, 100, 6, { math: true }),
        piece('),” Journal of Examples, 2026.', 194, 100, 140),
      ]),
    ];
    const layout = layoutOf(lines[0]!.text);
    layout.blocks[0]!.lines = lines;
    const requests: string[] = [];
    const session = sessionOf(
      engineOf(async function* (segments) {
        for (const segment of segments) {
          requests.push(segment.text);
          yield { id: segment.id, final: '「<i0> の手引き」' };
        }
      }),
    );
    session.addPage(0, layout);
    await waitFor(() => session.pageBlocks(0).some(isPdfBlockSettled));

    expect(requests).toEqual(['A guide to <i0>']);
    const translation = '[2] A. Example, “ΛF(L) の手引き,” Journal of Examples, 2026.';
    const scriptStart = translation.indexOf('ΛF') + 1;
    expect(session.pageBlocks(0)[0]).toMatchObject({
      state: 'done',
      translation,
      scripts: [{ start: scriptStart, end: scriptStart + 1, position: 'sub' }],
    });
  });

  it('treats an error chunk as a failed block, not as a translation', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, textDelta: '途中' };
      yield { id, final: segments[0]?.text ?? 'source', error: true };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    const state = session.pageBlocks(0)[0];
    expect(state?.translation).toBe('');
    expect(state?.paint).toBe(false);
    expect(state?.overflow).toBe(false);
    expect(session.progress().failed).toBe(1);
    expect(session.progress().overflowed).toBe(0);
  });

  it('restarts a piece when the engine says the stream so far was wrong', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, textDelta: 'WRONG' };
      yield { id, textDelta: '正しい訳', restart: true };
      yield { id, final: '正しい訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(session.pageBlocks(0)[0]?.translation).toBe('正しい訳');
    expect(session.pageBlocks(0)[0]?.translation.includes('WRONG')).toBe(false);
  });

  it('marks a truncated stream as failed rather than done', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, textDelta: '途中まで' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    expect(session.pageBlocks(0)[0]?.translation).toBe('');
    expect(session.pageBlocks(0)[0]?.overflow).toBe(false);
    expect(session.progress().failed).toBe(1);
  });

  it('does not retranslate a notation block whose placeholder arrived in the final chunk', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      // A normal stream has no tag yet in its first delta.
      yield { id, textDelta: '訳文' };
      yield { id, final: '訳文です。<i0>' };
    });
    const session = sessionOf(engine);
    session.addPage(0, notationLayoutOf('The projection uses Q ∈ R d model and is reused.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    const state = session.pageBlocks(0)[0];
    expect(calls).toBe(1);
    expect(state?.translation).toContain('Q ∈ R');
    expect(state?.translation).not.toContain('<i0>');
    expect(state?.paint).toBe(true);
  });

  it('keeps a good notation translation when later retries would fail', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      if (calls > 1) {
        // A preempted retry would have cleared the already-good translation.
        yield { id, final: segments[0]?.text ?? 'source', error: true };
        return;
      }
      yield { id, textDelta: '訳文' };
      yield { id, final: '訳文です。<i0>' };
    });
    const session = sessionOf(engine);
    session.addPage(0, notationLayoutOf('The projection uses Q ∈ R d model and is reused.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toBe(1);
    const state = session.pageBlocks(0)[0];
    expect(state?.state).toBe('done');
    expect(state?.translation).toContain('Q ∈ R');
    expect(state?.paint).toBe(true);
  });

  it('still retries when the final text drops a placeholder', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      yield { id, textDelta: '訳文' };
      yield { id, final: calls === 1 ? '訳文です。' : '訳文です。<i0>' };
    });
    const session = sessionOf(engine);
    session.addPage(0, notationLayoutOf('The projection uses Q ∈ R d model and is reused.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(calls).toBe(2);
    expect(session.pageBlocks(0)[0]?.translation).toContain('Q ∈ R');
  });

  it('splits dense inline-math prose before the model can drop placeholders', async () => {
    const { chunkPdfTranslation } = await import('@/pdf/session');
    const sentences = Array.from({ length: 5 }, (_, index) => {
      const base = index * 3;
      return `The map <i${base}> preserves <i${base + 1}> and <i${base + 2}> exactly.`;
    });
    const source = sentences.join(' ');

    const pieces = chunkPdfTranslation(source);

    expect(pieces.length).toBeGreaterThan(1);
    expect(pieces.join(' ')).toBe(source);
    for (const piece of pieces) {
      expect(piece.match(/<i\d+>/g)?.length ?? 0).toBeLessThan(10);
    }
  });

  it('sends a long PDF paragraph as one prompt instead of splitting it again', async () => {
    const seen: number[] = [];
    const engine = engineOf(async function* (segments) {
      seen.push(segments.length);
      for (const segment of segments) {
        yield { id: segment.id, final: '評価用の訳文です。' };
      }
    });
    const session = sessionOf(engine);
    const source = 'The detector compares each synthetic configuration on one stream. '.repeat(12);
    session.addPage(0, layoutOf(source.trim()));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(seen).toEqual([1]);
    expect(session.pageBlocks(0)[0]?.paint).toBe(true);
  });

  it('joins Easy Japanese pieces without a space, like plain Japanese', async () => {
    const counts: number[] = [];
    const soloPieces: boolean[] = [];
    const engine = engineOf(async function* (segments) {
      counts.push(segments.length);
      soloPieces.push(segments.every((segment) => segment.noBatch === true));
      for (const segment of segments) {
        yield { id: segment.id, final: '訳文です。' };
      }
    });
    // A paragraph over PDF_PIECE_CHARS is sent as more than one piece.
    const source = 'The detector compares each synthetic configuration on one stream. '.repeat(25);
    const session = sessionOf(engine, { target: 'ja-easy' });
    session.addPage(0, layoutOf(source.trim()));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');

    const pieces = counts[0] ?? 0;
    expect(pieces).toBeGreaterThan(1);
    expect(soloPieces[0]).toBe(true);
    // Easy Japanese is still Japanese: an ASCII space between pieces is visible and wrong.
    expect(session.pageBlocks(0)[0]?.translation).toBe('訳文です。'.repeat(pieces));
  });

  it('does not retranslate when the glossary contents have not changed', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    const before = calls;
    session.setGlossary([]);
    session.setGlossary([]);
    expect(calls).toBe(before);
    session.setGlossary([{ source: 'term', target: '用語' }]);
    await waitFor(() => calls > before);
    expect(calls).toBeGreaterThan(before);
  });

  it('does not let an aborted run mark the next round idle', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const round = calls;
      if (round === 1) await gate;
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: round === 1 ? 'OLD' : 'NEW' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => calls === 1);
    session.setGlossary([{ source: 'a', target: 'b' }]);
    release();
    await waitFor(() => session.pageBlocks(0)[0]?.translation === 'NEW');
    expect(session.pageBlocks(0)[0]?.state).toBe('done');
    expect(session.pageBlocks(0)[0]?.translation).toBe('NEW');
  });

  it('retries a failed block automatically and bypasses its cached answer', async () => {
    let calls = 0;
    const bypass: boolean[] = [];
    const engine = engineOf(async function* (segments, options) {
      calls += 1;
      bypass.push(options.bypassCache === true);
      const id = segments[0]?.id ?? 'b1';
      if (calls === 1) {
        yield { id, final: segments[0]?.text ?? '', error: true };
        return;
      }
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(session.pageBlocks(0)[0]?.translation).toBe('訳');
    expect(bypass).toEqual([false, true]);
  });

  it('finishes every other page when one block keeps failing and never exceeds the retry cap', async () => {
    let failures = 0;
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      const text = segments[0]?.text ?? '';
      if (text.includes('permanently broken')) {
        failures += 1;
        yield { id, final: text, error: true };
        return;
      }
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine, { concurrency: 1 });
    session.addPage(0, layoutOf('The first page describes the detector and its configuration.'));
    session.addPage(
      1,
      layoutOf('This permanently broken paragraph has the words and was never translated.'),
    );
    session.addPage(2, layoutOf('The third page also describes the detector and its settings.'));

    await waitFor(() => session.progress().pending === 0 && session.progress().failed === 1);
    expect(session.pageBlocks(0)[0]?.state).toBe('done');
    expect(session.pageBlocks(1)[0]?.state).toBe('failed');
    expect(session.pageBlocks(2)[0]?.state).toBe('done');

    // Initial call + two retries is the whole budget. The coverage sweeps must not hand the
    // permanently failing block three more (or nine more) engine calls.
    expect(failures).toBe(3);
    expect(session.sweepIncompleteBlocks()).toBe(0);
    expect(session.sweepIncompleteBlocks()).toBe(0);
    expect(session.sweepIncompleteBlocks()).toBe(0);
    expect(failures).toBe(3);
    expect(session.pageBlocks(0)[0]?.state).toBe('done');
    expect(session.pageBlocks(2)[0]?.state).toBe('done');
  });

  it('carries a partially spent retry budget into a coverage sweep', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      if (calls === 1 || calls === 3) {
        yield { id, final: segments[0]?.text ?? '', error: true };
        return;
      }
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(calls).toBe(2);
    const state = session.pageBlocks(0)[0];
    if (!state) throw new Error('expected a block');

    // Pretend the delivered translation was not painted; the sweep re-queues it with its one
    // already-spent retry. The next failure spends the last one, and no further retry happens.
    state.paint = false;
    expect(session.sweepIncompleteBlocks()).toBe(1);
    await waitFor(() => state.state === 'done' && state.paint);
    expect(calls).toBe(4);
    state.paint = false;
    expect(session.sweepIncompleteBlocks()).toBe(0);
    expect(calls).toBe(4);
  });

  it('counts an empty final chunk against the retry cap across repeated sweeps', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      // A normal, non-error chunk whose final text is empty: the engine answered but gave
      // nothing back. It must cost the same attempt as an explicit error chunk.
      yield { id, final: '' };
    });
    const session = sessionOf(engine, { target: 'en' });
    session.addPage(0, layoutOf('日本語の文章を訳してください'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');

    const state = session.pageBlocks(0)[0];
    if (!state) throw new Error('expected a block');
    // One initial call plus two retries is the whole budget, and the counter must be spent.
    expect(calls).toBe(3);
    expect(state.attempts).toBe(2);

    // Four more coverage sweeps must not buy another call the way they did before the fix.
    for (let pass = 0; pass < 4; pass += 1) {
      expect(session.sweepIncompleteBlocks()).toBe(0);
      expect(calls).toBe(3);
    }
    expect(state.state).toBe('failed');
  });

  it('spends the attempt of a failed block that a coverage sweep requeues', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine);
    // Whitespace produces no translation pieces, so failBlock runs without spending an attempt
    // through retry(). The sweep still has to count that failure.
    session.addPage(0, layoutOf('   '));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    const state = session.pageBlocks(0)[0];
    if (!state) throw new Error('expected a block');
    expect(state.attempts).toBe(0);

    expect(session.sweepIncompleteBlocks()).toBe(1);
    await waitFor(() => state.state === 'failed');
    expect(state.attempts).toBe(1);
    expect(session.sweepIncompleteBlocks()).toBe(1);
    await waitFor(() => state.state === 'failed');
    expect(state.attempts).toBe(2);
    expect(session.sweepIncompleteBlocks()).toBe(0);
  });

  it('finishes a 24-page document when the focus moves to the last page', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine, { concurrency: 4 });
    for (let page = 0; page < 24; page += 1) {
      session.addPage(
        page,
        layoutOf(`The paragraph on page ${String(page)} describes the detector in detail.`),
      );
    }
    session.focusPage(23);

    await waitFor(() => session.progress().pending === 0 && session.progress().failed === 0, 3000);
    const progress = session.progress();
    expect(progress.failed).toBe(0);
    expect(progress.done).toBe(progress.total);
    expect(progress.total).toBe(24);
  });

  it('reports painted-only prose coverage on every page of a multi-page document', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '評価用の訳文です。' };
    });
    const session = sessionOf(engine, { concurrency: 3 });
    for (let page = 0; page < 3; page += 1) {
      const blocks = Array.from({ length: 4 }, (_, index) =>
        block(`Synthetic paragraph ${String(index)} on page ${String(page)} for coverage.`, {
          box: { x: 40, y: 80 + index * 40, width: 240, height: 24 },
          room: { x: 40, y: 80 + index * 40, width: 240, height: 24 },
        }),
      );
      session.addPage(page, {
        ...layoutOf('Synthetic prose.'),
        blocks,
      });
    }

    await waitFor(() => session.progress().pending === 0 && session.progress().failed === 0, 3000);
    for (let page = 0; page < 3; page += 1) {
      const prose = session.pageBlocks(page).filter((state) => state.block.role === 'prose');
      const painted = prose.filter((state) => state.paint === true).length;
      expect(prose.length).toBeGreaterThan(0);
      expect(painted / prose.length).toBeGreaterThanOrEqual(0.97);
    }
    expect(session.progress().failed).toBe(0);
  });

  it('keeps short labels, numbers and furniture instead of failing them', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: segments[0]?.text ?? '' };
    });
    const session = sessionOf(engine);
    session.addPage(0, {
      ...layoutOf('Data quality'),
      blocks: [
        block('Data quality', { role: 'label' }),
        block('48', { role: 'cell' }),
        block('Page 3', { role: 'furniture' }),
      ],
    });

    await waitFor(() => session.progress().pending === 0);
    const states = session.pageBlocks(0);
    expect(states.every((state) => state.state === 'done')).toBe(true);
    expect(states.every((state) => state.intentionallyKept === true)).toBe(true);
    expect(session.progress().failed).toBe(0);
    expect(session.progress().done).toBe(3);
  });

  it('keeps numeric and notation text even when its role is prose or a heading', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: segments[0]?.text ?? '' };
    });
    const session = sessionOf(engine);
    session.addPage(0, {
      ...layoutOf('Measurement'),
      blocks: [
        block('TS 0.87 0.91 0.83', { role: 'prose' }),
        block('ε=0.1', { role: 'heading' }),
        block('0.5', { role: 'caption' }),
      ],
    });

    await waitFor(() => session.progress().pending === 0);
    const states = session.pageBlocks(0);
    expect(states.every((state) => state.state === 'done')).toBe(true);
    expect(states.every((state) => state.intentionallyKept === true)).toBe(true);
    expect(session.progress().failed).toBe(0);
  });

  it('fails a three-word prose echo instead of keeping it as done', async () => {
    const source = 'Method baseline comparison';
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: source };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf(source));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    const state = session.pageBlocks(0)[0];
    expect(state?.state).toBe('failed');
    expect(state?.intentionallyKept).not.toBe(true);
    expect(session.progress().failed).toBe(1);
    expect(session.progress().done).toBe(0);
  });

  it('counts a finished but invisible block separately from pending', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '評価訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A synthetic paragraph that should be painted normally.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    const state = session.pageBlocks(0)[0];
    if (!state) throw new Error('expected a block');
    state.paint = false;
    state.overflow = false;
    state.intentionallyKept = false;
    const progress = session.progress();
    expect(progress.invisible).toBe(1);
    expect(progress.pending).toBe(0);
    expect(progress.done).toBe(0);
  });

  it('sweeps an unpainted prose block even when it was marked kept', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '評価訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A synthetic paragraph that should be painted normally.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    const state = session.pageBlocks(0)[0];
    if (!state) throw new Error('expected a block');
    state.paint = false;
    state.intentionallyKept = true;
    expect(session.sweepIncompleteBlocks()).toBe(1);
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done' && state.paint);
    expect(state.intentionallyKept).toBe(false);
  });

  it('does not count a failed block as overflow', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: segments[0]?.text ?? '', error: true };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    expect(session.pageBlocks(0)[0]?.overflow).toBe(false);
    expect(session.progress().failed).toBe(1);
    expect(session.progress().overflowed).toBe(0);
  });

  it('fails a block with no translation pieces instead of marking it done', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: 'should not run' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('   '));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    expect(calls).toBe(0);
    expect(session.pageBlocks(0)[0]?.overflow).toBe(false);
    expect(session.progress().failed).toBe(1);
    expect(session.progress().overflowed).toBe(0);
  });

  it('does not rewrite a block that is already in the target language', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: 'paraphrase' };
    });
    const session = sessionOf(engine, { target: 'en' });
    session.addPage(
      0,
      layoutOf('The collector walks the document rather than selecting tags on this page.'),
    );
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(calls).toBe(0);
    expect(session.pageBlocks(0)[0]?.translation).toBe('');
    expect(session.pageBlocks(0)[0]?.paint).toBe(false);
  });

  it('keeps the previous cover until the new translation arrives', async () => {
    let release!: () => void;
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      const id = segments[0]?.id ?? 'b1';
      if (calls === 1) {
        yield { id, final: '訳' };
        return;
      }
      await gate;
      yield { id, final: '译文' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text for the cover to keep.'));
    await waitFor(() => session.pageBlocks(0)[0]?.translation === '訳');
    session.setTargetLanguage('zh-hans', 'polite');
    expect(session.pageBlocks(0)[0]?.translation).toBe('訳');
    expect(session.pageBlocks(0)[0]?.paint).toBe(true);
    release();
    await waitFor(() => session.pageBlocks(0)[0]?.translation === '译文');
  });

  it('re-queues a block when the engine preempts instead of failing it', async () => {
    let calls = 0;
    const engine = engineOf(async function* (segments) {
      calls += 1;
      if (calls === 1) throw abortError();
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('A short paragraph of source text on the visible page.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'done');
    expect(calls).toBe(2);
    expect(session.pageBlocks(0)[0]?.translation).toBe('訳');
    expect(session.progress().failed).toBe(0);
  });

  it('finishes an earlier page before starting a later page', async () => {
    const started: string[] = [];
    const engine = engineOf(async function* (segments) {
      const text = segments[0]?.text ?? '';
      started.push(text);
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine, { concurrency: 1 });
    session.addPage(0, {
      ...layoutOf('First paragraph on the page the reader can see.'),
      blocks: [
        block('First paragraph on the page the reader can see.'),
        block('Second paragraph on the same visible page.'),
      ],
    });
    session.addPage(4, layoutOf('A paragraph many pages away from the reader.'));
    await waitFor(() => started.length >= 3);
    expect(started[0]).toContain('First paragraph');
    expect(started[1]).toContain('Second paragraph');
    expect(started[2]).toContain('many pages away');
    const idx = started.findIndex((entry) => entry.includes('many pages away'));
    expect(idx).toBe(2);
  });

  it('fails a block whose output still echoes the English source', async () => {
    const source = 'Method A compares each synthetic configuration when the stream is classified.';
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: source };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf(source));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    expect(translationEchoesSource(source, source, 'ja')).toBe(true);
    expect(session.progress().failed).toBe(1);
    expect(session.progress().done).toBe(0);
  });

  it('counts an overflow marker toward progress once the translation is delivered', () => {
    const layout = layoutOf('A short label');
    const states = layout.blocks.map((block) => ({
      block,
      state: 'done' as const,
      translation: 'あ'.repeat(200),
      engine: null,
      fit: null,
      paint: false,
      overflow: true,
    }));
    expect(countsTowardProgress(states[0]!)).toBe(true);
  });

  it('does not count a failed echo as progress', async () => {
    const engine = engineOf(async function* (segments) {
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: segments[0]?.text ?? '' };
    });
    const session = sessionOf(engine);
    session.addPage(0, layoutOf('Left column body text that must reach the target language.'));
    await waitFor(() => session.pageBlocks(0)[0]?.state === 'failed');
    const state = session.pageBlocks(0)[0];
    expect(state).toBeTruthy();
    expect(countsTowardProgress(state!)).toBe(false);
  });

  it('schedules a visible-page label ahead of later-page prose', async () => {
    const seen: { text: string; priority: number; eager: boolean; preempt: boolean }[] = [];
    const engine = engineOf(async function* (segments, options) {
      seen.push({
        text: segments[0]?.text ?? '',
        priority: options.priority,
        eager: options.eager === true,
        preempt: options.preempt === true,
      });
      const id = segments[0]?.id ?? 'b1';
      yield { id, final: '訳' };
    });
    const session = sessionOf(engine, { concurrency: 8 });
    const later = layoutOf('A later page paragraph of source text for the scheduler.');
    const labelLayout = layoutOf('Abstract');
    const label = labelLayout.blocks[0];
    if (!label) throw new Error('expected a label block');
    labelLayout.blocks[0] = { ...label, role: 'label', text: 'Abstract' };
    session.addPage(2, later);
    session.addPage(0, labelLayout);
    await waitFor(() => seen.length >= 2);
    const focus = seen.find((entry) => entry.text === 'Abstract');
    const other = seen.find((entry) => entry.text.startsWith('A later page'));
    expect(focus).toBeDefined();
    expect(other).toBeDefined();
    expect(focus?.priority ?? 0).toBeLessThan(other?.priority ?? 0);
    expect(focus?.eager).toBe(true);
    expect(focus?.preempt).toBe(true);
    expect(other?.eager).toBe(false);
    expect(focus?.priority ?? 0).toBeGreaterThanOrEqual(0);
    expect(focus?.priority ?? 0).toBeLessThanOrEqual(MAX_PRIORITY);
    expect(other?.priority ?? 0).toBeGreaterThanOrEqual(0);
    expect(other?.priority ?? 0).toBeLessThanOrEqual(MAX_PRIORITY);
  });
});

describe('PDF request priority', () => {
  it('covers every block role', () => {
    expect(PDF_PRIORITY_ROLES).toEqual([
      'heading',
      'prose',
      'caption',
      'cell',
      'label',
      'equation',
      'figure-label',
      'code',
      'furniture',
      'identity',
    ]);
  });

  it('stays inside 0..MAX_PRIORITY for every distance and role', () => {
    const options = serializeTranslateOptions({
      tgt: 'ja',
      form: 'polite',
      priority: 0,
      signal: new AbortController().signal,
    });
    for (let distance = 0; distance <= 50; distance += 1) {
      for (const role of PDF_PRIORITY_ROLES) {
        const priority = pdfRequestPriority(distance, role);
        expect(priority, `${role} d=${String(distance)}`).toBeGreaterThanOrEqual(0);
        expect(priority, `${role} d=${String(distance)}`).toBeLessThanOrEqual(MAX_PRIORITY);
        expect(
          isEngineHostRequest({
            type: 'translate',
            requestId: 'r1',
            segments: [{ id: 'a', text: 'Hello.' }],
            options: { ...options, priority },
          }),
          `${role} d=${String(distance)} p=${String(priority)}`,
        ).toBe(true);
      }
    }
  });

  it('keeps a nearer page ahead of a farther one', () => {
    expect(pdfRequestPriority(0, 'label')).toBeLessThan(pdfRequestPriority(1, 'prose'));
    expect(pdfRequestPriority(1, 'heading')).toBeLessThan(pdfRequestPriority(2, 'caption'));
    expect(pdfRequestPriority(0, 'prose')).toBeLessThan(pdfRequestPriority(9, 'heading'));
    expect(pdfRequestPriority(0, 'prose')).toBeLessThan(pdfRequestPriority(50, 'prose'));
  });

  it('orders by page index before viewport distance', () => {
    expect(pdfPageOrderedPriority(0, 2, 'prose')).toBeLessThan(
      pdfPageOrderedPriority(1, 0, 'prose'),
    );
    expect(pdfPageOrderedPriority(1, 1, 'heading')).toBeLessThan(
      pdfPageOrderedPriority(4, 1, 'heading'),
    );
  });

  it('treats a non-finite distance as the focused page', () => {
    const options = serializeTranslateOptions({
      tgt: 'ja',
      form: 'polite',
      priority: 0,
      signal: new AbortController().signal,
    });
    for (const distance of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      const priority = pdfRequestPriority(distance, 'prose');
      expect(priority).toBe(pdfRequestPriority(0, 'prose'));
      expect(priority).toBeGreaterThanOrEqual(0);
      expect(priority).toBeLessThanOrEqual(MAX_PRIORITY);
      expect(
        isEngineHostRequest({
          type: 'translate',
          requestId: 'r1',
          segments: [{ id: 'a', text: 'Hello.' }],
          options: { ...options, priority },
        }),
      ).toBe(true);
    }
  });
});

describe('isPdfBlockSettled', () => {
  it('treats done with empty text and failed as finished, not a running stream', () => {
    expect(isPdfBlockSettled({ state: 'done' })).toBe(true);
    expect(isPdfBlockSettled({ state: 'failed' })).toBe(true);
    expect(isPdfBlockSettled({ state: 'running' })).toBe(false);
    expect(isPdfBlockSettled({ state: 'queued' })).toBe(false);
    expect(isPdfBlockSettled({ state: 'idle' })).toBe(false);
  });
});
