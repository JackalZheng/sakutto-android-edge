export type EngineErrorCode =
  | 'invalid-input'
  | 'unsupported-language'
  | 'model-missing'
  | 'model-folder-permission'
  | 'model-integrity'
  | 'model-load-failed'
  | 'gpu-unavailable'
  | 'gpu-lost'
  | 'degenerate-output'
  | 'download-failed'
  | 'storage-insufficient'
  | 'chrome-unavailable'
  | 'chrome-not-ready'
  | 'offscreen-unavailable'
  | 'server-unavailable'
  | 'server-timeout'
  | 'server-model-missing'
  | 'server-ollama-origins'
  | 'server-failed'
  | 'server-remote-unconfirmed'
  | 'aborted'
  | 'model-changed'
  | 'unknown';

export class EngineError extends Error {
  override readonly name = 'EngineError';
  readonly code: EngineErrorCode;
  readonly retryable: boolean;
  readonly detail?: string;

  constructor(
    code: EngineErrorCode,
    message: string,
    options?: { cause?: unknown; retryable?: boolean; detail?: string },
  ) {
    super(message);
    this.code = code;
    if (options && 'cause' in options) this.cause = options.cause;
    this.retryable = options?.retryable ?? true;
    if (typeof options?.detail === 'string') this.detail = options.detail;
  }
}

export function isEngineError(value: unknown): value is EngineError {
  return value instanceof EngineError;
}

/**
 * `EngineError.detail` of a 'gpu-lost' error whose real cause is garbled GPU output: the
 * tokens decoded to invalid UTF-8 and the worker failed on them. Recovery treats it like
 * output the guard flagged as broken, not like a lost device.
 */
export const GARBLED_OUTPUT_DETAIL = 'garbled-output';

export function isGarbledOutputError(value: unknown): value is EngineError {
  return isEngineError(value) && value.detail === GARBLED_OUTPUT_DETAIL;
}

/**
 * `EngineError.detail` of a 'gpu-lost' error whose real cause is a WebGPU validation error:
 * the browser rejected a command the backend built, and ggml aborted. The same load would
 * build the same command again, so recovery goes straight to the CPU instead of reloading.
 */
export const WEBGPU_VALIDATION_DETAIL = 'webgpu-validation';

export function isWebGpuValidationError(value: unknown): value is EngineError {
  return isEngineError(value) && value.detail === WEBGPU_VALIDATION_DETAIL;
}

const ENGINE_ERROR_CODES: ReadonlySet<string> = new Set<EngineErrorCode>([
  'invalid-input',
  'unsupported-language',
  'model-missing',
  'model-folder-permission',
  'model-integrity',
  'model-load-failed',
  'gpu-unavailable',
  'gpu-lost',
  'degenerate-output',
  'download-failed',
  'storage-insufficient',
  'chrome-unavailable',
  'chrome-not-ready',
  'offscreen-unavailable',
  'server-unavailable',
  'server-timeout',
  'server-model-missing',
  'server-ollama-origins',
  'server-failed',
  'server-remote-unconfirmed',
  'aborted',
  'model-changed',
  'unknown',
]);

export function isEngineErrorCode(value: unknown): value is EngineErrorCode {
  return typeof value === 'string' && ENGINE_ERROR_CODES.has(value);
}

export function isAbortError(value: unknown): boolean {
  if (value instanceof EngineError) return value.code === 'aborted';
  if (typeof value !== 'object' || value === null) return false;
  const name = 'name' in value && typeof value.name === 'string' ? value.name : '';
  return name === 'AbortError' || name === 'WllamaAbortError';
}

export function abortError(message = 'The operation was aborted.'): EngineError {
  return new EngineError('aborted', message);
}

export function modelChangedError(message = 'The selected model changed.'): EngineError {
  return new EngineError('model-changed', message);
}

export function isModelChangedError(value: unknown): value is EngineError {
  return isEngineError(value) && value.code === 'model-changed';
}

const LOCAL_SERVER_CODES: ReadonlySet<EngineErrorCode> = new Set([
  'server-unavailable',
  'server-timeout',
  'server-model-missing',
  'server-ollama-origins',
  'server-failed',
  'server-remote-unconfirmed',
]);

export function isLocalServerError(value: unknown): value is EngineError {
  return isEngineError(value) && LOCAL_SERVER_CODES.has(value.code);
}

export function isFolderPermissionError(value: unknown): value is EngineError {
  return isEngineError(value) && value.code === 'model-folder-permission';
}

export function folderPermissionError(
  message = 'The shared model folder needs permission.',
): EngineError {
  return new EngineError('model-folder-permission', message, { retryable: true });
}

/** llama.cpp `finish_reason: length` — the completion filled max_tokens. */
export function isLengthTruncation(error: unknown): boolean {
  return isEngineError(error) && error.code === 'server-failed' && error.detail === 'length';
}

export function toEngineError(value: unknown): EngineError {
  if (isEngineError(value)) return value;
  if (isAbortError(value)) return abortError();
  const message = value instanceof Error ? value.message : String(value);
  return new EngineError('unknown', message, { cause: value });
}
