import { loadWllamaRuntime } from '@sakutto/runtime-wllama/runtime';
import type { RuntimeFactory } from '@sakutto/core/runtime';
import { createWllama } from '../wllama';

export type { CompletionRequest, CompletionResult, LlamaRuntime } from '@sakutto/core';
export { forwardCompletionToken } from '@sakutto/core/runtime';
export {
  CompletionGate,
  gpuEvidence,
  isRuntimeDead,
  lastWebGpuLoadLog,
  loadModelWithTimeout,
  WEBGPU_LOAD_MAX_MS,
  WEBGPU_LOAD_TIMEOUT_MS,
} from '@sakutto/runtime-wllama/runtime';

export const createWllamaRuntime: RuntimeFactory = (file, selection) =>
  loadWllamaRuntime(file, selection, createWllama);
