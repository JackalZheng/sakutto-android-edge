import { MOBILE_MAX_BATCH, MOBILE_MAX_THREADS } from '@/shared/mobile';

/** Over 1 GB: phone loads use the large-model caps. Same threshold as the model catalog. */
export const LARGE_MODEL_BYTES = 1_000_000_000;
import {
  ADRENO_PROFILE_SPECS,
  ADRENO_R6_TUNING,
  DEFAULT_ADRENO_GPU_PROFILE,
  type AdrenoGpuProfile,
} from '@/shared/adreno-profiles';

export type ComputeTier = 'g' | 'c8' | 'c4' | 'c1';

export type BackendKind = 'webgpu' | 'cpu-wasm' | 'local-server';

export const CONTEXT_TOKENS = 2048;

export const WEBGPU_ALL_LAYERS = 99999;

/**
 * A WebGPU decode step costs about the same for one token as for many, so sequences advance
 * together. The scheduler used to start them in waves only, because a prompt that joined
 * mid-wave made every step of the sequences already generating as slow as a prefill. See
 * `refillsFreeSlots` for where that no longer holds.
 *
 * The width depends on ggml's integer shaders, which only some GPUs get. Without them, up to
 * four rows still use the vector shader and a fifth falls to the tiled one. Long article on
 * an RTX 4090 with the integer shaders forced off: 1 slot 8.1 s, 4 slots 3.7 s, 16 slots 5.2 s.
 * Sixteen slots are kept to the GPUs they have been measured on; see `supportsFastBatches`.
 */
const WEBGPU_SLOTS_FAST = 16;
const WEBGPU_SLOTS_PLAIN = 4;
/** One sequence: smaller KV, used after a wide WebGPU load failed. */
const WEBGPU_SLOTS_CONSERVATIVE = 1;
/** Multi-core CPU tiers run parallel slots to exploit 4-column WASM SIMD GEMM weight reuse. */
const CPU_SLOTS_C8 = 4;
const CPU_SLOTS_C4 = 4;
// llama.cpp divides n_ctx across parallel slots. A piece of text fits well inside 1024.
export const WEBGPU_CONTEXT_PER_SLOT = 1024;
const CPU_CONTEXT_PER_SLOT_C8 = 1024;
const CPU_CONTEXT_PER_SLOT_C4 = 1024;
/**
 * CPU threads beside a WebGPU load. Every layer is on the GPU, so the CPU has little to do in
 * a decode step, and llama.cpp's worker threads spend the rest of it spinning: ggml polls for
 * the next graph before it sleeps, and its pause hint compiles to nothing in WASM. Eight
 * threads used 6.7 s of CPU in the engine process for a 1.9 s translation of the long-article
 * fixture; one thread used 1.0 s. Nothing got slower: first text, viewport and full page on
 * five fixtures and eight saved real pages stayed inside the run-to-run spread, and the engine
 * alone returned the same texts in the same time with 16, 4 and 1 slots (RTX 4090, interleaved
 * rounds). Firefox already runs WebGPU with one thread, because it has no shared memory.
 */
const WEBGPU_THREADS = 1;

/**
 * Whether the scheduler runs in its `staged` mode, where after a staged start a free slot
 * takes the next job while the other sequences are still generating, instead of waiting for
 * the whole wave. With the wllama patches that return a waiting result
 * before the next decode step and skip the masked tiles of flash attention
 * (docs/BUILDING.md), a prompt that joins costs the others about one step. A wave left the
 * slots of its shorter jobs empty until its longest job had finished.
 *
 * Measured on an RTX 4090 only. It goes with the sixteen slots, which `supportsFastBatches`
 * gives to NVIDIA GPUs with the integer shaders. Four slots have not been measured this way
 * and keep their waves.
 */
export function refillsFreeSlots(backend: BackendKind, parallel: number): boolean {
  return (
    (backend === 'webgpu' && parallel === WEBGPU_SLOTS_FAST) ||
    (backend === 'cpu-wasm' && parallel > 1)
  );
}

export interface BackendProbe {
  webgpu: boolean;
  hardwareConcurrency: number;
  /** The GPU has been measured at the full width. Any other GPU gets the narrower one. */
  fastBatches?: boolean;
  /**
   * SharedArrayBuffer / wasm threads. Firefox extension pages are never
   * `crossOriginIsolated`, so this is false there and CPU is one thread. There is no safe
   * extension-side switch that makes pthreads available without COOP/COEP, and forcing a
   * larger `n_threads` there cannot start workers. Firefox's faster path is WebGPU (see
   * `docs/FIREFOX.md`); this flag must not lower Chrome's measured thread count.
   */
  sharedMemory?: boolean;
  /** The WebGPU adapter is a Qualcomm Adreno (vendor `qualcomm` or architecture `adreno-*`). */
  adreno?: boolean;
}

/**
 * The WebGPU setup on an Adreno GPU (settings: "Adreno GPU profile"). ggml-webgpu applies the
 * Adreno defaults by itself (subgroups off, mat-vec workgroup 64, the new SOFT_MAX, 128-wide row
 * reductions, 16 kernels per submit, batched mat-vec for 5-64-token prompts: round 5); a profile
 * adds tuning tokens on top and may change the slot count (`shared/adreno-profiles.ts`):
 * - 'optimized' (default): round 6 (`ADRENO_R6_TUNING`), the q4_K mat-vec v2 with 4 rows per
 *   thread group + fused gate/up SWIGLU + fused norm chain. POCO F5 Pro (Adreno 730), PLaMo 3
 *   0.8B, warm: total 2.25 s, decode 22.2 t/s vs CPU 2.91 s / 17.3 t/s;
 * - 'q4v2': only the q4_K mat-vec v2 (4 rows), no fusions (2.29 s);
 * - 'r6': round 6 with 2 rows per group (2.54 s, lighter register pressure);
 * - 'low-memory': 'optimized' with n_ctx 1024 (every profile has one slot since 1.3.0), for
 *   low-RAM phones;
 * - 'compat': round 5, the 1.3.0-dev default (2.69 s);
 * - 'r4': round 4, no batched prompt mat-vec and 256-wide row reductions.
 */
export type { AdrenoGpuProfile };
export { ADRENO_R6_TUNING };

/**
 * Adreno: one slot of 2048 tokens (1.3.0; two slots of 1024 before). On the POCO F5 Pro the
 * slots of a wave ran one after the other, and with more than one slot llama.cpp does not reuse
 * the shared prompt prefix (`cache_prompt` is on only for a single slot, see `runtime.ts`): a
 * title's prompt grew from 11 to 36 tokens (Gemma 3 1B) and from 15 to 27 (PLaMo 3 0.8B). Gemma
 * titles, one request each: 1 slot 14.7 s, 2 slots 31.8 s, 4 slots 28.0 s; the paragraph
 * 11.6 s / 13.1 s. Every Adreno profile now runs one slot; 'low-memory' keeps n_ctx 1024.
 */
const WEBGPU_SLOTS_ADRENO = 1;
const WEBGPU_CONTEXT_ADRENO = CONTEXT_TOKENS;

export interface DebugLoadOverrides {
  /** false turns flash attention off; unset keeps llama.cpp's auto choice. */
  flashAttn?: boolean;
  /** Keep the KV cache (and so attention) on the CPU while the weights are on the GPU. */
  noKvOffload?: boolean;
  /** llama.cpp `-ot` rules, e.g. `blk\.(7|15)\.=CPU`. */
  tensorOverrides?: string;
  /** llama.cpp `n_ubatch` (physical batch); unset keeps llama.cpp's default (min(n_batch, 512)). */
  nUbatch?: number;
}

export interface BackendSelection {
  tier: ComputeTier;
  backend: BackendKind;
  nGpuLayers: number;
  nThreads: number;
  nParallel: number;
  nCtx: number;
  /** Prompt batch size passed to llama.cpp; unset keeps the loader default. */
  nBatch?: number;
  sharedMemory?: boolean;
  /** Debug harness only: extra llama.cpp load options. Production selections never set it. */
  debugLoad?: DebugLoadOverrides;
  /**
   * ggml-webgpu tuning tokens for this load (see `composeWebGpuDebugString`). Set on Adreno
   * WebGPU selections (an empty list clears an earlier profile); unset leaves them alone.
   */
  webgpuTuning?: readonly string[];
  /**
   * WebGPU only: the threads this machine gives a CPU load. `nThreads` is one beside the GPU,
   * so a fallback to the CPU cannot read the size of the machine from it.
   */
  cpuThreads?: number;
}

function clampThreads(requested: number, hardwareConcurrency: number): number {
  const cores = Number.isFinite(hardwareConcurrency) ? Math.floor(hardwareConcurrency) : 4;
  return Math.max(1, Math.min(requested, Math.max(1, cores)));
}

/**
 * Half the logical cores, which is the physical core count on SMT CPUs, between 8 and 16.
 * On a 32-thread desktop, 16 threads decoded 60 tokens/s where 8 decoded 43 (SIMD build,
 * Q4_K_M), so a large CPU is not held to eight. A machine with 16 or fewer threads keeps 8.
 */
function largeCpuThreads(hardwareConcurrency: number): number {
  const cores = Number.isFinite(hardwareConcurrency) ? Math.floor(hardwareConcurrency) : 4;
  return clampThreads(Math.min(16, Math.max(8, Math.floor(cores / 2))), cores);
}

function withMemory(selection: BackendSelection, probe: BackendProbe): BackendSelection {
  return probe.sharedMemory === false ? { ...selection, sharedMemory: false } : selection;
}

function singleThreadCpu(probe: BackendProbe): BackendSelection {
  return withMemory(
    {
      tier: 'c1',
      backend: 'cpu-wasm',
      nGpuLayers: 0,
      nThreads: 1,
      nParallel: 1,
      nCtx: CONTEXT_TOKENS,
    },
    probe,
  );
}

/** The CPU tiers keep one sequence: there, each sequence costs its full compute. */
export function selectBackend(probe: BackendProbe): BackendSelection {
  if (probe.sharedMemory === false && !probe.webgpu) {
    return singleThreadCpu(probe);
  }

  if (probe.webgpu) {
    const slots = probe.fastBatches === true ? WEBGPU_SLOTS_FAST : WEBGPU_SLOTS_PLAIN;
    return withMemory(
      {
        tier: 'g',
        backend: 'webgpu',
        nGpuLayers: WEBGPU_ALL_LAYERS,
        nThreads: WEBGPU_THREADS,
        cpuThreads: clampThreads(8, probe.hardwareConcurrency),
        nParallel: slots,
        nCtx: WEBGPU_CONTEXT_PER_SLOT * slots,
      },
      probe,
    );
  }

  if (probe.hardwareConcurrency >= 8) {
    return withMemory(
      {
        tier: 'c8',
        backend: 'cpu-wasm',
        nGpuLayers: 0,
        nThreads: largeCpuThreads(probe.hardwareConcurrency),
        nParallel: CPU_SLOTS_C8,
        nCtx: CPU_CONTEXT_PER_SLOT_C8 * CPU_SLOTS_C8,
      },
      probe,
    );
  }

  return withMemory(
    {
      tier: 'c4',
      backend: 'cpu-wasm',
      nGpuLayers: 0,
      nThreads: clampThreads(4, probe.hardwareConcurrency),
      nParallel: CPU_SLOTS_C4,
      nCtx: CPU_CONTEXT_PER_SLOT_C4 * CPU_SLOTS_C4,
    },
    probe,
  );
}

export type TierPreference = 'auto' | ComputeTier;

/** Resolves the settings choice. `auto` keeps the probe; the others force that tier. */
export function selectionForTier(
  preference: TierPreference,
  probe: BackendProbe,
): BackendSelection {
  if (preference === 'auto') return selectBackend(probe);
  if (preference === 'g') {
    return selectBackend({ ...probe, webgpu: true });
  }
  if (preference === 'c8') {
    if (probe.sharedMemory === false) return singleThreadCpu(probe);
    return withMemory(
      {
        tier: 'c8',
        backend: 'cpu-wasm',
        nGpuLayers: 0,
        nThreads: largeCpuThreads(probe.hardwareConcurrency),
        nParallel: CPU_SLOTS_C8,
        nCtx: CPU_CONTEXT_PER_SLOT_C8 * CPU_SLOTS_C8,
      },
      probe,
    );
  }

  if (preference === 'c1' || probe.sharedMemory === false) {
    return singleThreadCpu(probe);
  }

  return withMemory(
    {
      tier: 'c4',
      backend: 'cpu-wasm',
      nGpuLayers: 0,
      nThreads: clampThreads(4, probe.hardwareConcurrency),
      nParallel: CPU_SLOTS_C4,
      nCtx: CPU_CONTEXT_PER_SLOT_C4 * CPU_SLOTS_C4,
    },
    probe,
  );
}

export function cpuFallback(selection: BackendSelection): BackendSelection | null {
  if (selection.backend === 'cpu-wasm') return null;
  return selectBackend({
    webgpu: false,
    hardwareConcurrency: selection.cpuThreads ?? selection.nThreads,
    ...(selection.sharedMemory === undefined ? {} : { sharedMemory: selection.sharedMemory }),
  });
}

/**
 * The phone caps for an Edge for Android runtime: a phone's small cores and shared
 * memory budget cannot use the desktop thread count, and a smaller prompt batch keeps
 * first inference responsive. The parallel width is untouched — a WebGPU phone still
 * translates on all its slots.
 */
export function applyMobileLimits(selection: BackendSelection): BackendSelection {
  return {
    ...selection,
    nThreads: Math.min(selection.nThreads, MOBILE_MAX_THREADS),
    nBatch: MOBILE_MAX_BATCH,
  };
}

/**
 * Load limits for a model over 1 GB on a phone: one sequence of 1024 tokens and a 128-token
 * batch. Hy-MT2 1.8B: KV 128 -> 64 MiB (32 full-attention layers), CPU compute (the logits
 * for a whole batch over a 120k vocabulary) 122 -> 61 MiB, WebGPU compute 27 -> 13 MiB.
 *
 * Kept on the CPU too (where these models run on a phone, see `phoneKeepsOffGpu`): 1024 tokens
 * is what every WebGPU slot gets as well, the planner splits a longer block to fit
 * (`sourceTokenBudget`), and the single CPU sequence never needed more. n_ctx 2048 would only
 * add 64 MiB of KV (Hy-MT2) to a page that is close to the phone's limit with a 1.1-1.8 GB file.
 */
export const LARGE_MODEL_PHONE_LIMITS = Object.freeze({ nParallel: 1, nCtx: 1024, nBatch: 128 });

/**
 * The selection a phone actually loads: the phone caps, and for a model over 1 GB the
 * large-model limits. Applied to every attempt, including the lighter and CPU fallbacks,
 * which are derived without the caps. Other runtimes are returned unchanged.
 */
export function fitSelectionToModel(
  selection: BackendSelection,
  context: Pick<RuntimeContext, 'android' | 'modelBytes'>,
): BackendSelection {
  if (!context.android) return selection;
  const limited = applyMobileLimits(selection);
  // A phone GPU (an explicit WebGPU choice on a non-Adreno phone too) runs one slot, like the
  // Adreno profiles: a phone GPU has not been seen to run slots side by side.
  const capped =
    limited.backend === 'webgpu' && limited.nParallel > 1
      ? { ...limited, nParallel: 1, nCtx: Math.min(limited.nCtx, CONTEXT_TOKENS) }
      : limited;
  if ((context.modelBytes ?? 0) <= LARGE_MODEL_BYTES) return capped;
  return {
    ...capped,
    nParallel: LARGE_MODEL_PHONE_LIMITS.nParallel,
    nCtx: LARGE_MODEL_PHONE_LIMITS.nCtx,
    nBatch: Math.min(capped.nBatch ?? MOBILE_MAX_BATCH, LARGE_MODEL_PHONE_LIMITS.nBatch),
  };
}

export interface RuntimeContext {
  /** Edge for Android: phone caps, and WebGPU only on an explicit choice. */
  android: boolean;
  /** WebGPU produced broken output on this device before; see `gpu-output.ts`. */
  gpuOutputBroken?: boolean;
  /** The WebGPU adapter is an Adreno: "auto" uses WebGPU with `gpuProfile`. */
  adreno?: boolean;
  /** Settings: the Adreno WebGPU profile (default 'optimized'). */
  gpuProfile?: AdrenoGpuProfile;
  /**
   * The active model drifts from the CPU result on Adreno WebGPU (Qwen3, Gemma 3; see
   * `ModelEntry.gpuExperimental`): "auto" keeps it on the CPU there.
   */
  gpuExperimental?: boolean;
  /** File size of the active model: over 1 GB, a phone loads it with `LARGE_MODEL_PHONE_LIMITS`. */
  modelBytes?: number;
  /**
   * The active model crashed the engine page in a WebGPU load on this phone (load-crash guard,
   * `model-load-guard.ts`): it runs on the CPU until WebGPU is chosen again in the settings.
   */
  gpuCrashed?: boolean;
}

/** True for a model over 1 GB on a phone (Qwen3 1.7B, Hy-MT2 1.8B, PLaMo 3 2B). */
export function isLargeModelOnPhone(
  context: Pick<RuntimeContext, 'android' | 'modelBytes'>,
): boolean {
  return context.android && (context.modelBytes ?? 0) > LARGE_MODEL_BYTES;
}

/**
 * Edge for Android: the active model runs on the CPU even under "auto" on an Adreno or an
 * explicit WebGPU choice. A model over 1 GB crashed the engine page in its WebGPU load on the
 * POCO F5 Pro (Hy-MT2 1.8B, PLaMo 3 2B): the GPU buffers come out of the same memory as the page,
 * on top of the file the page already holds. The same models ran fine on the CPU there. A model
 * the load-crash guard caught crashing on WebGPU here (`gpuCrashed`) runs on the CPU too.
 */
export function phoneKeepsOffGpu(context: RuntimeContext): boolean {
  return context.android && (isLargeModelOnPhone(context) || context.gpuCrashed === true);
}

/**
 * The Adreno WebGPU selection for a profile: one slot, n_ctx 2048 (1024 for 'low-memory'), and
 * its tuning tokens. Other selections are returned unchanged.
 */
export function applyAdrenoProfile(
  selection: BackendSelection,
  profile: AdrenoGpuProfile = DEFAULT_ADRENO_GPU_PROFILE,
): BackendSelection {
  if (selection.backend !== 'webgpu') return selection;
  const spec = ADRENO_PROFILE_SPECS[profile] ?? ADRENO_PROFILE_SPECS[DEFAULT_ADRENO_GPU_PROFILE];
  return {
    ...selection,
    nParallel: WEBGPU_SLOTS_ADRENO,
    nCtx: spec.nCtx ?? WEBGPU_CONTEXT_ADRENO,
    webgpuTuning: [...spec.tuning],
  };
}

/**
 * The selection for a settings choice on this runtime.
 *
 * On Edge for Android without an Adreno GPU, "auto" never picks WebGPU. A phone cannot tell a
 * wrong GPU from a right one before it has translated something, and only Adreno has been
 * fixed and measured. WebGPU stays available as an explicit choice.
 *
 * On an Adreno GPU (phone or Windows on Snapdragon), "auto" picks WebGPU with the settings'
 * Adreno profile (`applyAdrenoProfile`): with the round-6 kernels the POCO F5 Pro translated
 * correctly and faster than its CPU (PLaMo 3 0.8B: total 2.25 s vs 2.91 s). The output guard
 * still watches it, and once WebGPU produced broken output here (`gpuOutputBroken`), "auto"
 * and an explicit GPU choice both run on the CPU until GPU is chosen again in the settings
 * (or the extension is updated, see `background.ts`).
 *
 * 1.3.0: with a GPU-experimental model (`gpuExperimental`: Qwen3, Gemma 3, which drift from the
 * CPU result on Adreno), "auto" on Adreno runs on the CPU; an explicit WebGPU choice still runs
 * the Adreno profile so the model can be tested there.
 *
 * 1.3.0 (phone): a model over 1 GB, or one that crashed in a WebGPU load here, runs on the CPU
 * for "auto" and an explicit WebGPU choice alike (`phoneKeepsOffGpu`). The CPU tiers are kept.
 */
export function resolveSelection(
  preference: TierPreference,
  probe: BackendProbe,
  context: RuntimeContext,
): BackendSelection {
  const adreno = context.adreno === true || probe.adreno === true;
  const broken = context.gpuOutputBroken === true;
  const cpu = (): BackendSelection => selectionForTier('auto', { ...probe, webgpu: false });
  let selection: BackendSelection;
  if ((preference === 'auto' || preference === 'g') && phoneKeepsOffGpu(context)) {
    selection = cpu();
  } else if (adreno) {
    if (broken && (preference === 'auto' || preference === 'g')) selection = cpu();
    else if (preference === 'auto' && context.gpuExperimental === true) selection = cpu();
    else selection = applyAdrenoProfile(selectionForTier(preference, probe), context.gpuProfile);
  } else if (context.android && (preference === 'auto' || (preference === 'g' && broken))) {
    selection = cpu();
  } else {
    selection = selectionForTier(preference, probe);
  }
  return fitSelectionToModel(selection, context);
}

/** Where to run after WebGPU produced broken output: the CPU, with the phone caps. */
export function cpuAfterBrokenOutput(
  selection: BackendSelection,
  context: RuntimeContext,
): BackendSelection {
  const cpu = cpuFallback(selection) ?? selection;
  return fitSelectionToModel(cpu, context);
}

/**
 * True when a WebGPU load ended on the CPU. A manual CPU choice is the same backend on
 * both sides, so it must not be reported as "WebGPU could not load the model".
 */
export function isGpuLoadFallback(requested: BackendSelection, loaded: BackendSelection): boolean {
  return requested.backend === 'webgpu' && loaded.backend === 'cpu-wasm';
}

/**
 * The next lighter place to run after `selection` failed: four slots, then one
 * conservative WebGPU slot (n_ctx 1024), then the CPU.
 */
export function lighterSelection(selection: BackendSelection): BackendSelection | null {
  if (selection.backend === 'webgpu' && selection.nParallel > WEBGPU_SLOTS_PLAIN) {
    return {
      ...selection,
      nParallel: WEBGPU_SLOTS_PLAIN,
      nCtx: WEBGPU_CONTEXT_PER_SLOT * WEBGPU_SLOTS_PLAIN,
    };
  }
  // One Adreno slot (n_ctx 2048, 1.3.0): a smaller KV cache before giving up the GPU.
  if (
    selection.backend === 'webgpu' &&
    selection.nParallel === WEBGPU_SLOTS_CONSERVATIVE &&
    selection.nCtx > WEBGPU_CONTEXT_PER_SLOT
  ) {
    return { ...selection, nCtx: WEBGPU_CONTEXT_PER_SLOT };
  }
  if (selection.backend === 'webgpu' && selection.nParallel > WEBGPU_SLOTS_CONSERVATIVE) {
    return {
      ...selection,
      nParallel: WEBGPU_SLOTS_CONSERVATIVE,
      nCtx: WEBGPU_CONTEXT_PER_SLOT * WEBGPU_SLOTS_CONSERVATIVE,
    };
  }
  return cpuFallback(selection);
}

/** Losses further apart than this are unrelated, such as a driver update or a resume from sleep. */
export const GPU_LOSS_WINDOW_MS = 120_000;

/** A lone GPU loss reloads the same way. A second soon after means this load is too heavy. */
export function selectionAfterGpuLoss(
  selection: BackendSelection,
  sinceLastLossMs: number,
): BackendSelection {
  if (sinceLastLossMs >= GPU_LOSS_WINDOW_MS) return selection;
  return lighterSelection(selection) ?? selection;
}
