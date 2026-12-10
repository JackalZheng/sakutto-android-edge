import { beforeEach, describe, expect, it, vi } from 'vitest';
import { selectBackend } from '@sakutto/core/engine/in-browser/backend';
import {
  WEBGPU_LOAD_TIMEOUT_MS,
  WEBGPU_PROBE_CACHE_TTL_MS,
  clearCachedWebGpuProbe,
  createWllamaRuntime,
  gpuEvidence,
  isGarbledOutputFailure,
  isRuntimeDead,
  setRuntimeLogListener,
} from '@/engine/in-browser/runtime';
import { isWebGpuValidationAbort, loadWllamaRuntime } from '@sakutto/runtime-wllama/runtime';
import { createWllama } from '@/engine/wllama';
import type { WllamaLogger } from '@sakutto/runtime-wllama/module';

const native = vi.hoisted(() => ({
  log: [] as string[],
  loadModel: vi.fn(),
  completion: vi.fn(),
  logger: null as WllamaLogger | null,
  exit: vi.fn(async () => undefined),
}));

vi.mock('@/engine/wllama', () => ({
  createWllama: vi.fn(async (options: { logger: WllamaLogger }) => ({
    loadModel: vi.fn(async (...args: unknown[]) => {
      await native.loadModel(...args);
      native.logger = options.logger;
      for (const line of native.log) options.logger.log(line);
    }),
    createCompletion: vi.fn(
      async (params: { onData: (chunk: unknown) => void; [key: string]: unknown }) => {
        native.completion(params);
        params.onData({ choices: [{ text: 'a' }] });
        params.onData({ choices: [{ text: '' }], timings: { prompt_n: 3, predicted_n: 1 } });
      },
    ),
    exit: native.exit,
  })),
}));

const gpu = selectBackend({ webgpu: true, hardwareConcurrency: 8 });
const cpu = selectBackend({ webgpu: false, hardwareConcurrency: 8 });

beforeEach(() => {
  native.log = [];
  native.loadModel.mockReset();
  native.exit.mockClear();
});

describe('gpu evidence in the llama.cpp load log', () => {
  it('sees a model that landed on the GPU', () => {
    expect(gpuEvidence(['llama_model_load_from_file_impl: using device WebGPU (Apple M2)'])).toBe(
      'engaged',
    );
    expect(gpuEvidence(['load_tensors: offloaded 29/29 layers to GPU'])).toBe('engaged');
  });

  it('sees a model that stayed on the CPU', () => {
    expect(gpuEvidence(['load_tensors: offloaded 0/29 layers to GPU'])).toBe('missing');
    expect(gpuEvidence(['ggml_webgpu: Failed to get an adapter'])).toBe('missing');
    expect(gpuEvidence(['ggml_webgpu: adapter lacks shader-f16; WebGPU backend disabled'])).toBe(
      'missing',
    );
    expect(gpuEvidence(['ggml_webgpu: Failed to get a device after retries'])).toBe('missing');
    expect(gpuEvidence(['ggml_webgpu: correctness probe failed; WebGPU backend disabled'])).toBe(
      'missing',
    );
    expect(
      gpuEvidence([
        'ggml_webgpu: device ready (adapter-max-limits optional-features)',
        'ggml_webgpu: device features: shader-f16=true subgroups=true',
        'ggml_webgpu: correctness probe failed; add sum 152 != 136',
        'ggml_webgpu: correctness probe failed; WebGPU backend disabled',
        'load_tensors:   CPU_Mapped model buffer size = 500.00 MiB',
      ]),
    ).toBe('missing');
    expect(
      gpuEvidence([
        'ggml_webgpu: Failed to get a device (adapter-max-limits optional-features): Limit exceeded',
        'ggml_webgpu: device ready (capped-limits optional-features)',
        'llama_model_load_from_file_impl: using device WebGPU (NVIDIA)',
      ]),
    ).toBe('engaged');
    expect(
      gpuEvidence([
        'ggml_webgpu: Failed to get a device (adapter-max-limits optional-features): Limit exceeded',
      ]),
    ).toBe('unknown');
    expect(gpuEvidence(['load_tensors:   CPU_Mapped model buffer size = 500.00 MiB'])).toBe(
      'missing',
    );
  });

  it('leaves a log it cannot read alone', () => {
    expect(gpuEvidence([])).toBe('unknown');
    expect(gpuEvidence(['llama_context: n_ctx = 4096'])).toBe('unknown');
  });
});

describe('wllama runtime load', () => {
  it('asks llama.cpp for the INFO log and keeps the tier settings', async () => {
    native.log = ['load_tensors: offloaded 29/29 layers to GPU'];
    const runtime = await createWllamaRuntime(new Blob(), gpu);

    expect(runtime.backend).toBe('webgpu');
    expect(runtime.parallel).toBe(gpu.nParallel);
    expect(native.loadModel).toHaveBeenCalledWith(
      [expect.any(Blob)],
      expect.objectContaining({
        n_ctx: gpu.nCtx,
        n_parallel: gpu.nParallel,
        ctx_shift: false,
        log_level: 2,
      }),
    );
  });

  it('gives up a WebGPU load that never settles and terminates the worker', async () => {
    vi.useFakeTimers();
    try {
      native.loadModel.mockImplementation(() => new Promise<never>(() => undefined));

      const pending = createWllamaRuntime(new Blob(), gpu);
      const rejection = expect(pending).rejects.toMatchObject({
        code: 'gpu-unavailable',
        detail: expect.stringContaining('timed out'),
      });
      await vi.advanceTimersByTimeAsync(0);
      await vi.advanceTimersByTimeAsync(WEBGPU_LOAD_TIMEOUT_MS);
      await rejection;

      expect(native.exit).toHaveBeenCalled();
    } finally {
      vi.useRealTimers();
    }
  });

  it('asks for one thread when SharedArrayBuffer is unavailable', async () => {
    const isolated = selectBackend({
      webgpu: false,
      hardwareConcurrency: 16,
      sharedMemory: false,
    });
    await createWllamaRuntime(new Blob(), isolated);
    const params = native.loadModel.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(isolated.nThreads).toBe(1);
    expect(params['n_threads']).toBe(1);
  });

  it('keeps one KV cache across the WebGPU sequences', async () => {
    native.log = ['load_tensors: offloaded 29/29 layers to GPU'];
    await createWllamaRuntime(new Blob(), gpu);

    const params = native.loadModel.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(params['cont_batching']).toBe(true);
    expect(params['kv_unified']).toBeUndefined();
  });

  it('keeps the full-size SWA cache on every tier', async () => {
    native.log = ['load_tensors: offloaded 29/29 layers to GPU'];

    // PLaMo 3 declares a 2048-token sliding window. Asking for the full-size SWA cache took
    // a 50-token prompt from a 155 ms median to 52 ms on the shipped options; see
    // `runtime.ts` for why the KV allocation itself does not change.
    for (const selection of [gpu, cpu]) {
      native.loadModel.mockClear();
      await createWllamaRuntime(new Blob(), selection);
      expect(native.loadModel).toHaveBeenCalledWith(
        [expect.any(Blob)],
        expect.objectContaining({ swa_full: true }),
      );
    }
  });

  it('gates as many completions as llama.cpp has sequences', async () => {
    native.log = ['load_tensors: offloaded 29/29 layers to GPU'];
    const runtime = await createWllamaRuntime(new Blob(), gpu);

    // The gate width, the scheduler width and n_parallel all come from the same number;
    // loading two sequences while gating one would waste the second.
    const params = native.loadModel.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(runtime.parallel).toBe(params['n_parallel']);
  });

  it('leaves a single-slot CPU sequence without continuous batching and enables it on multi-slot CPU', async () => {
    native.log = ['load_tensors: offloaded 0/29 layers to GPU'];
    const singleCpu = selectBackend({
      webgpu: false,
      hardwareConcurrency: 1,
      sharedMemory: false,
    });
    await createWllamaRuntime(new Blob(), singleCpu);

    const singleParams = native.loadModel.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(singleParams).not.toHaveProperty('kv_unified');
    expect(singleParams).not.toHaveProperty('cont_batching');

    native.loadModel.mockClear();
    await createWllamaRuntime(new Blob(), { ...cpu, nParallel: 4, nCtx: 4096 });
    const multiParams = native.loadModel.mock.calls[0]?.[1] as Record<string, unknown>;
    expect(multiParams['cont_batching']).toBe(true);
  });

  it('rejects a WebGPU load whose correctness probe failed after device ready', async () => {
    native.log = [
      'ggml_webgpu: device ready (adapter-max-limits optional-features)',
      'ggml_webgpu: correctness probe failed; add sum 152 != 136',
      'ggml_webgpu: correctness probe failed; WebGPU backend disabled',
      'load_tensors:   CPU_Mapped model buffer size = 500.00 MiB',
    ];

    await expect(createWllamaRuntime(new Blob(), gpu)).rejects.toMatchObject({
      code: 'gpu-unavailable',
      detail: expect.stringContaining('correctness probe failed'),
    });
    expect(native.exit).toHaveBeenCalled();
  });

  it('rejects a WebGPU load that llama.cpp quietly ran on the CPU', async () => {
    native.log = [
      'ggml_webgpu: Failed to get a device after retries',
      'load_tensors: offloaded 0/29 layers to GPU',
    ];

    await expect(createWllamaRuntime(new Blob(), gpu)).rejects.toMatchObject({
      code: 'gpu-unavailable',
      detail: expect.stringContaining('Failed to get a device after retries'),
    });
    expect(native.exit).toHaveBeenCalled();
  });

  it('does not treat an intermediate device retry as a missing GPU', async () => {
    native.log = [
      'ggml_webgpu: Failed to get a device (adapter-max-limits optional-features): debug profile reject-max-limits',
      'ggml_webgpu: device ready (capped-limits optional-features)',
      'llama_model_load_from_file_impl: using device WebGPU (NVIDIA)',
      'load_tensors: offloaded 29/29 layers to GPU',
    ];
    await expect(createWllamaRuntime(new Blob(), gpu)).resolves.toMatchObject({
      backend: 'webgpu',
    });
    expect(native.exit).not.toHaveBeenCalled();
  });

  it('does not second-guess a CPU load or a log without device lines', async () => {
    native.log = ['load_tensors: offloaded 0/29 layers to GPU'];
    await expect(createWllamaRuntime(new Blob(), cpu)).resolves.toMatchObject({
      backend: 'cpu-wasm',
      parallel: 4,
    });

    native.log = [];
    await expect(createWllamaRuntime(new Blob(), gpu)).resolves.toMatchObject({
      backend: 'webgpu',
    });
  });
});

describe('a dead WASM runtime', () => {
  it('is told from a request the model refused', () => {
    const abort = new Error('(ABORT) ');
    abort.name = 'RuntimeError';

    expect(isRuntimeDead(abort)).toBe(true);
    expect(isRuntimeDead('RuntimeError: Aborted()')).toBe(true);
    expect(isRuntimeDead(new Error('request exceeds the available context size'))).toBe(false);
    expect(isRuntimeDead(undefined)).toBe(false);
  });

  it('tells a WebGPU validation abort from a lost device', () => {
    expect(
      isWebGpuValidationAbort([
        'ggml_webgpu: Device error! Reason: 2, Message: Writable storage buffer binding aliasing found between [BindGroup "quantize_q8_q4_K_sg_reduce"]',
      ]),
    ).toBe(true);
    expect(
      isWebGpuValidationAbort([
        '[Invalid CommandBuffer] is invalid due to a previous error. - While calling [Queue].Submit',
      ]),
    ).toBe(true);
    expect(
      isWebGpuValidationAbort(['ggml_webgpu: Device error! Reason: 3, Message: out of memory']),
    ).toBe(false);
    expect(isWebGpuValidationAbort(['ggml_webgpu: device lost'])).toBe(false);
    expect(isWebGpuValidationAbort([])).toBe(false);
  });
});

describe('garbled GPU output', () => {
  it('is told from a lost device by the worker message in the cause chain', () => {
    const json = new Error('[json.exception.type_error.316] invalid UTF-8 byte at index 3: 0xFF');
    const wrapped = new Error('wllama action failed', { cause: json });
    const typed = new RangeError('Invalid typed array length: -12');

    expect(isGarbledOutputFailure(json)).toBe(true);
    expect(isGarbledOutputFailure(wrapped)).toBe(true);
    expect(isGarbledOutputFailure(typed)).toBe(true);
    expect(isGarbledOutputFailure('RuntimeError: Aborted(invalid UTF-8 byte)')).toBe(true);
    expect(isGarbledOutputFailure(new Error('Device lost! Reason: 1'))).toBe(false);
    expect(isGarbledOutputFailure(undefined)).toBe(false);
  });
});

describe('debug harness perf hooks', () => {
  it('passes n_ubatch, the prompt-cache override and the timings through', async () => {
    native.log = ['load_tensors: offloaded 29/29 layers to GPU'];
    native.completion.mockClear();
    const runtime = await createWllamaRuntime(new Blob(), {
      ...gpu,
      nParallel: 1,
      debugLoad: { nUbatch: 256 },
    });
    expect(native.loadModel.mock.calls[0]?.[1]).toMatchObject({ n_ubatch: 256 });
    const tokens: string[] = [];
    const timings: unknown[] = [];
    await runtime.complete({
      prompt: 'p',
      maxTokens: 4,
      signal: new AbortController().signal,
      cachePrompt: false,
      onToken: (text) => tokens.push(text),
      onTimings: (value) => timings.push(value),
    });
    expect(native.completion.mock.calls[0]?.[0]).toMatchObject({ cache_prompt: false });
    expect(tokens).toEqual(['a']);
    expect(timings).toEqual([{ prompt_n: 3, predicted_n: 1 }]);
  });

  it('keeps the 1-slot prompt cache when no override is given', async () => {
    native.completion.mockClear();
    const runtime = await createWllamaRuntime(new Blob(), { ...gpu, nParallel: 1 });
    expect(native.loadModel.mock.calls.at(-1)?.[1]).not.toHaveProperty('n_ubatch');
    await runtime.complete({
      prompt: 'p',
      maxTokens: 4,
      signal: new AbortController().signal,
      onToken: () => undefined,
    });
    expect(native.completion.mock.calls[0]?.[0]).toMatchObject({ cache_prompt: true });
  });

  it('hands post-load log lines to the listener', async () => {
    await createWllamaRuntime(new Blob(), gpu);
    const seen: string[] = [];
    setRuntimeLogListener((line) => seen.push(line));
    native.logger?.log('SAKUTTO_GPUSTAT g=1 n=1');
    setRuntimeLogListener(null);
    native.logger?.log('SAKUTTO_GPUSTAT g=2 n=1');
    expect(seen).toEqual(['SAKUTTO_GPUSTAT g=1 n=1']);
  });
});

describe('WebGPU probe cache scoping and expiry', () => {
  it('reuses a fresh probe token for the same adapter and invalidates on adapter change or TTL expiry', async () => {
    const store = new Map<string, string>();
    const prevStorage = globalThis.localStorage;
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => {
          store.set(key, value);
        },
        removeItem: (key: string) => {
          store.delete(key);
        },
      },
    });
    const gProbe = globalThis as { __SAKUTTO_WEBGPU_CACHED_PROBE__?: string };
    try {
      clearCachedWebGpuProbe();
      let nowMs = 1_700_000_000_000;
      native.log = [
        'load_tensors: offloaded 29/29 layers to GPU',
        'ggml_webgpu: probe_cache_token=v1:ok-token',
      ];
      await loadWllamaRuntime(new Blob(), gpu, createWllama, {
        adapterKey: 'nvidia|ada|rtx4090',
        now: () => nowMs,
      });

      // Same adapter within TTL passes the cached token.
      await loadWllamaRuntime(new Blob(), gpu, createWllama, {
        adapterKey: 'nvidia|ada|rtx4090',
        now: () => nowMs + 60_000,
      });
      expect(gProbe.__SAKUTTO_WEBGPU_CACHED_PROBE__).toBe('v1:ok-token');

      // Different adapter invalidates the cached token.
      await loadWllamaRuntime(new Blob(), gpu, createWllama, {
        adapterKey: 'amd|rdna3|rx7900',
        now: () => nowMs + 60_000,
      });
      expect(gProbe.__SAKUTTO_WEBGPU_CACHED_PROBE__).toBeUndefined();

      // Re-save for the original adapter, then expire past TTL.
      await loadWllamaRuntime(new Blob(), gpu, createWllama, {
        adapterKey: 'nvidia|ada|rtx4090',
        now: () => nowMs,
      });
      nowMs += WEBGPU_PROBE_CACHE_TTL_MS + 1;
      await loadWllamaRuntime(new Blob(), gpu, createWllama, {
        adapterKey: 'nvidia|ada|rtx4090',
        now: () => nowMs,
      });
      expect(gProbe.__SAKUTTO_WEBGPU_CACHED_PROBE__).toBeUndefined();
    } finally {
      clearCachedWebGpuProbe();
      Object.defineProperty(globalThis, 'localStorage', {
        configurable: true,
        value: prevStorage,
      });
    }
  });
});
