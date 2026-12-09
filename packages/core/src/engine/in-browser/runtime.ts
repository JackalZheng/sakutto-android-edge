import type { BackendKind, BackendSelection } from './backend';

/** llama.cpp server timings, sent on the last stream chunk. */
export interface CompletionTimings {
  cache_n?: number;
  prompt_n?: number;
  prompt_ms?: number;
  prompt_per_second?: number;
  predicted_n?: number;
  predicted_ms?: number;
  predicted_per_second?: number;
}

export interface CompletionRequest {
  prompt: string;
  maxTokens: number;
  signal: AbortSignal;
  onToken: (text: string) => void;
  /** Stop strings for this request; the PLaMo translation stops when omitted. */
  stop?: readonly string[];
  /** llama.cpp's timings for this request, when the worker sends them. */
  onTimings?: (timings: CompletionTimings) => void;
  /** Overrides prompt-cache reuse; a perf run turns it off to time a warm prompt eval. */
  cachePrompt?: boolean;
}

export interface CompletionResult {
  /** True when decoding stopped at maxTokens instead of EOS or a stop token. */
  hitMaxTokens?: boolean;
}

export interface LlamaRuntime {
  readonly backend: BackendKind;
  readonly threads: number;
  readonly parallel: number;
  complete(request: CompletionRequest): Promise<CompletionResult | void>;
  tokenize?(text: string): Promise<number>;
  dispose(): Promise<void>;
}

export type RuntimeFactory = (file: Blob, selection: BackendSelection) => Promise<LlamaRuntime>;

/** Drops tokens that arrive after the caller cancelled or navigated away. */
export function forwardCompletionToken(
  signal: AbortSignal,
  text: string | undefined,
  onToken: (text: string) => void,
): void {
  if (signal.aborted || !text) return;
  onToken(text);
}
