import { loadWllamaRuntime } from '@sakutto/runtime-wllama/runtime';
import type { RuntimeFactory } from '@sakutto/core/runtime';
import { lastWebGpuAdapterInfo } from '@/shared/capabilities';
import { setWebGpuDebugTuning } from '@/shared/gpu-diagnostic';
import { createWllama } from '../wllama';

export type { CompletionRequest, CompletionResult, LlamaRuntime } from '@sakutto/core';
export { forwardCompletionToken } from '@sakutto/core/runtime';
export {
  clearCachedWebGpuProbe,
  CompletionGate,
  gpuEvidence,
  isGarbledOutputFailure,
  isRuntimeDead,
  lastRuntimeLogTail,
  lastWebGpuLoadLog,
  loadModelWithTimeout,
  setRuntimeLogListener,
  WEBGPU_LOAD_MAX_MS,
  WEBGPU_LOAD_TIMEOUT_MS,
  WEBGPU_PROBE_CACHE_TTL_MS,
} from '@sakutto/runtime-wllama/runtime';

export function webGpuAdapterFingerprint(): string {
  const diagnostic = lastWebGpuAdapterInfo()?.diagnostic;
  if (!diagnostic) return '';
  return [diagnostic.vendor, diagnostic.architecture, diagnostic.device, diagnostic.description]
    .filter((part): part is string => typeof part === 'string' && part.length > 0)
    .join('|');
}

export const createWllamaRuntime: RuntimeFactory = (file, selection) => {
  // Adreno WebGPU profile: the tokens reach ggml-webgpu through the worker's run options,
  // so they have to be in place before the worker starts. An empty list clears an earlier
  // profile when this load is not WebGPU. Unset leaves whatever is already installed.
  if (selection.webgpuTuning !== undefined) {
    setWebGpuDebugTuning(selection.backend === 'webgpu' ? selection.webgpuTuning : []);
  }
  return loadWllamaRuntime(file, selection, createWllama, {
    adapterKey: selection.backend === 'webgpu' ? webGpuAdapterFingerprint() : '',
  });
};
