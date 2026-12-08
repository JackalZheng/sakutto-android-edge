import { abortError, EngineError, isAbortError, isEngineError } from '@sakutto/core/errors';
import { OCR_CHARSET, OCR_TIER_CATALOG, type AssetManager, type OcrTier } from '@sakutto/models';
import { DEFAULT_RECOGNITION_MAX_WIDTH } from './image';
import { OcrPipeline, throwIfOcrAborted } from './pipeline';
import { ORT_ASSET_DIRECTORY } from './runtime-assets';
import type { ImageDataLike, OcrResult, OcrRunner } from './types';

type OrtModule = typeof import('onnxruntime-web/wasm');
type OrtSession = import('onnxruntime-web/wasm').InferenceSession;

type OrtProvider = 'wasm' | 'webgpu';
const ortTasks = new Map<string, Promise<OrtModule>>();

/** Feature probe: GPU adapters are optional and Firefox extension pages do not expose one. */
async function supportsWebGpu(): Promise<boolean> {
  const gpu = (globalThis as { navigator?: { gpu?: { requestAdapter(): Promise<unknown> } } })
    .navigator?.gpu;
  if (!gpu) return false;
  try {
    return (await gpu.requestAdapter()) !== null;
  } catch {
    return false;
  }
}

export interface WebOcrOptions {
  assets: Pick<AssetManager<OcrTier>, 'readFile'>;
  dictionary: string;
  assetBase?: string | URL;
  tier?: OcrTier;
  signal?: AbortSignal;
  backend?: 'auto' | 'wasm';
}

function ortAssetBase(input: string | URL): URL {
  const location = globalThis.location?.href;
  if (!location) throw new Error('Web OCR requires a browser origin.');
  const current = new URL(location);
  const base = new URL(input, current);
  if (
    !current.host ||
    base.protocol !== current.protocol ||
    base.host !== current.host ||
    base.username ||
    base.password
  ) {
    throw new Error('The ONNX Runtime asset directory must be on the current origin.');
  }
  base.pathname = base.pathname.replace(/\/?$/u, '/');
  base.search = '';
  base.hash = '';
  return base;
}

function loadOrt(provider: OrtProvider, base: URL): Promise<OrtModule> {
  const moduleName = provider === 'webgpu' ? 'ort.webgpu.min.mjs' : 'ort.wasm.min.mjs';
  const moduleUrl = new URL(moduleName, base).href;
  const cached = ortTasks.get(moduleUrl);
  if (cached) return cached;
  const task = (async () => {
    const ort = (await import(/* @vite-ignore */ moduleUrl)) as OrtModule;
    // The WebGPU build ships a JSEP WASM for its CPU fallback; the plain WASM build keeps the
    // smaller standard binary. Both stay on extension origin and on one thread.
    ort.env.wasm.wasmPaths = base.href;
    ort.env.wasm.numThreads = 1;
    // WASM stays on this thread. ORT's proxy mode would move inference to a worker and
    // change how the models and WASM paths resolve inside an extension; we keep the
    // proven setup and instead let OcrPipeline yield a macrotask between text-box
    // recognitions. That keeps the offscreen host's port responsive without touching
    // recognition output (see docs/design/ocr-host-responsiveness.md).
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'error';
    return ort;
  })().catch((error: unknown) => {
    ortTasks.delete(moduleUrl);
    throw error;
  });
  ortTasks.set(moduleUrl, task);
  return task;
}

function loadDictionary(dictionaryText: string, signal: AbortSignal): string[] {
  throwIfOcrAborted(signal);
  const dictionary = dictionaryText.endsWith('\n')
    ? dictionaryText.slice(0, -1).split('\n')
    : dictionaryText.split('\n');
  if (dictionary.length !== OCR_CHARSET.entries) {
    throw new Error(`OCR dictionary has ${String(dictionary.length)} entries`);
  }
  return dictionary;
}

function sessionTensor(
  session: OrtSession,
  output: Record<string, unknown>,
): {
  data: Float32Array;
  dims: readonly number[];
} {
  const name = session.outputNames[0];
  const tensor = name ? output[name] : undefined;
  if (!tensor || typeof tensor !== 'object' || !('data' in tensor) || !('dims' in tensor)) {
    throw new Error('ONNX Runtime returned no output tensor');
  }
  const data = tensor.data;
  const dims = tensor.dims;
  if (!(data instanceof Float32Array) || !Array.isArray(dims)) {
    throw new Error('ONNX Runtime returned a non-float output tensor');
  }
  return { data, dims };
}

function makeRunner(ort: OrtModule, det: OrtSession, rec: OrtSession): OcrRunner {
  const run = async (session: OrtSession, input: Parameters<OcrRunner['detect']>[0]) => {
    const name = session.inputNames[0] ?? 'x';
    const tensor = new ort.Tensor('float32', input.data, [...input.dims]);
    return sessionTensor(session, await session.run({ [name]: tensor }));
  };
  return {
    detect: async (input, signal) => {
      throwIfOcrAborted(signal);
      const output = await run(det, input);
      throwIfOcrAborted(signal);
      if (
        output.dims.length !== 4 ||
        output.dims[0] !== 1 ||
        output.dims[1] !== 1 ||
        output.dims[2] !== input.dims[2] ||
        output.dims[3] !== input.dims[3]
      ) {
        throw new Error(`Unexpected detector output shape [${output.dims.join(',')}]`);
      }
      return { data: output.data, height: input.dims[2], width: input.dims[3] };
    },
    recognize: async (input, signal) => {
      throwIfOcrAborted(signal);
      const output = await run(rec, input);
      throwIfOcrAborted(signal);
      if (
        output.dims.length !== 3 ||
        output.dims[0] !== input.dims[0] ||
        output.dims[2] !== OCR_CHARSET.classes
      ) {
        throw new Error(`Unexpected recognizer output shape [${output.dims.join(',')}]`);
      }
      return output;
    },
  };
}

/** Warm detector/recognizer sessions and the pure PP-OCRv6 pipeline. */
export class OcrRuntime {
  private constructor(
    private readonly det: OrtSession,
    private readonly rec: OrtSession,
    private readonly pipeline: OcrPipeline,
  ) {}

  static async create({
    assets,
    dictionary: dictionaryText,
    assetBase = `/${ORT_ASSET_DIRECTORY}/`,
    tier = 'standard',
    signal = new AbortController().signal,
    backend = 'auto',
  }: WebOcrOptions): Promise<OcrRuntime> {
    throwIfOcrAborted(signal);
    const base = ortAssetBase(assetBase);
    const entry = OCR_TIER_CATALOG[tier];
    try {
      const [detBlob, recBlob, dictionary] = await Promise.all([
        assets.readFile(tier, `${entry.det.id}.onnx`, signal),
        assets.readFile(tier, `${entry.rec.id}.onnx`, signal),
        loadDictionary(dictionaryText, signal),
      ]);
      throwIfOcrAborted(signal);
      const [detBuf, recBuf, hasWebGpu] = await Promise.all([
        detBlob.arrayBuffer(),
        recBlob.arrayBuffer(),
        backend === 'auto' ? supportsWebGpu() : Promise.resolve(false),
      ]);
      const detBytes = new Uint8Array(detBuf);
      const recBytes = new Uint8Array(recBuf);
      throwIfOcrAborted(signal);
      // WebGPU is opportunistic: a missing adapter, a failed session or an unsupported kernel
      // all fall through to the proven WASM sessions.
      const providers: readonly OrtProvider[] = hasWebGpu ? ['webgpu', 'wasm'] : ['wasm'];
      let lastError: unknown;
      for (const provider of providers) {
        let det: OrtSession | null = null;
        let rec: OrtSession | null = null;
        try {
          const ort = await loadOrt(provider, base);
          throwIfOcrAborted(signal);
          const options: import('onnxruntime-web/wasm').InferenceSession.SessionOptions = {
            executionProviders: provider === 'webgpu' ? ['webgpu', 'wasm'] : ['wasm'],
            graphOptimizationLevel: 'all',
          };
          const [detRes, recRes] = await Promise.allSettled([
            ort.InferenceSession.create(detBytes, options),
            ort.InferenceSession.create(recBytes, options),
          ]);
          if (detRes.status === 'fulfilled') det = detRes.value;
          if (recRes.status === 'fulfilled') rec = recRes.value;
          if (detRes.status === 'rejected') throw detRes.reason;
          if (recRes.status === 'rejected') throw recRes.reason;
          if (!det || !rec) throw new Error('OCR session creation failed');
          throwIfOcrAborted(signal);
          const pipeline = new OcrPipeline({
            runner: makeRunner(ort, det, rec),
            dictionary,
            useSpaceChar: true,
            detection: {
              threshold: 0.2,
              boxThreshold: tier === 'standard' ? 0.4 : 0.45,
              unclipRatio: 1.4,
              maxCandidates: 3000,
              minSize: 3,
              verticalRatio: 1.5,
            },
            // PDF OCR rasters are rendered at 2x page scale. A 960px cap threw that detail away
            // before detection; 1600 keeps a full A4 scan (about 1224x1584) at native resolution.
            detectionPreprocess: { maxSide: 1600, multiple: 32 },
            recognitionPreprocess: { height: 48, maxWidth: DEFAULT_RECOGNITION_MAX_WIDTH },
          });
          return new OcrRuntime(det, rec, pipeline);
        } catch (error) {
          lastError = error;
          if (det) await det.release().catch(() => undefined);
          if (rec && rec !== det) await rec.release().catch(() => undefined);
          if (isAbortError(error) || signal.aborted) throw abortError();
        }
      }
      if (isEngineError(lastError)) throw lastError;
      const message = lastError instanceof Error ? lastError.message : String(lastError);
      throw new EngineError('model-load-failed', `OCR runtime could not start: ${message}`, {
        cause: lastError,
        retryable: true,
      });
    } catch (error) {
      if (isAbortError(error) || signal.aborted) throw abortError();
      throw error;
    }
  }

  recognize(image: ImageDataLike, signal?: AbortSignal): Promise<OcrResult> {
    return this.pipeline.run(image, signal);
  }

  async release(): Promise<void> {
    await Promise.all([this.det.release(), this.rec.release()]);
  }
}
export function createWebOcr(options: WebOcrOptions): Promise<OcrRuntime> {
  return OcrRuntime.create(options);
}
