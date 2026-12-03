import { browser } from 'wxt/browser';
import { EngineError, isAbortError } from '@sakutto/core/engine/errors';
import {
  TRANSLATION_PORT,
  errorFromPayload,
  isTranslationServerMessage,
  serializeTranslateOptions,
  type TranslationClientMessage,
} from '@/engine/offscreen/protocol';
import { ChunkStream } from '@sakutto/core/engine/queue/chunk-stream';
import { trackContentPort } from './content-port-lifecycle';
import { bindPortDisconnectCleanup, readRuntimeLastError } from './runtime-last-error';
import type {
  TranslateOptions,
  TranslateSegment,
  TranslationChunk,
} from '@sakutto/core/engine/types';

/** Silence window before probing whether the background worker is still alive. */
export const TRANSLATION_PORT_SILENCE_MS = 6_000;
/** Time to wait for a ping reply before declaring the translation port dead. */
export const TRANSLATION_PORT_PONG_TIMEOUT_MS = 5_000;

export interface TranslationPortTiming {
  silenceMs?: number;
  pongTimeoutMs?: number;
}

/**
 * Streams a translation batch through the background broker. The service worker multiplexes
 * this connection onto the single offscreen engine.
 */
export async function* translateViaBackground(
  segments: readonly TranslateSegment[],
  options: TranslateOptions,
  timing: TranslationPortTiming = {},
): AsyncGenerator<TranslationChunk> {
  if (options.signal.aborted || segments.length === 0) return;

  const silenceMs = timing.silenceMs ?? TRANSLATION_PORT_SILENCE_MS;
  const pongTimeoutMs = timing.pongTimeoutMs ?? TRANSLATION_PORT_PONG_TIMEOUT_MS;
  const requestId = crypto.randomUUID();
  let port: ReturnType<typeof browser.runtime.connect>;
  try {
    port = browser.runtime.connect({ name: TRANSLATION_PORT });
  } catch (error) {
    if (options.signal.aborted) return;
    throw new EngineError('offscreen-unavailable', 'The translation connection failed.', {
      cause: error,
    });
  }
  const untrack = trackContentPort(port);
  const stream = new ChunkStream<TranslationChunk>();
  let closed = false;
  let silenceTimer: ReturnType<typeof setTimeout> | null = null;
  let pongTimer: ReturnType<typeof setTimeout> | null = null;

  const clearWatchdog = (): void => {
    if (silenceTimer !== null) {
      clearTimeout(silenceTimer);
      silenceTimer = null;
    }
    if (pongTimer !== null) {
      clearTimeout(pongTimer);
      pongTimer = null;
    }
  };

  const failConnection = (message: string): void => {
    if (closed) return;
    closed = true;
    clearWatchdog();
    stream.fail(new EngineError('offscreen-unavailable', message));
  };

  const sendPing = (): void => {
    silenceTimer = null;
    if (closed || options.signal.aborted) return;
    pongTimer = setTimeout(() => {
      pongTimer = null;
      failConnection('The translation worker stopped responding.');
    }, pongTimeoutMs);
    try {
      port.postMessage({ type: 'ping', requestId } satisfies TranslationClientMessage);
      readRuntimeLastError();
    } catch {
      readRuntimeLastError();
      failConnection('The translation worker stopped responding.');
    }
  };

  const armSilence = (): void => {
    if (closed || options.signal.aborted) return;
    clearWatchdog();
    silenceTimer = setTimeout(sendPing, silenceMs);
  };

  const onMessage = (message: unknown): void => {
    if (!isTranslationServerMessage(message) || message.requestId !== requestId) return;
    if (closed) return;

    if (message.type === 'pong') {
      armSilence();
      return;
    }

    if (message.type === 'chunk') {
      armSilence();
      stream.push(message.chunk);
    } else if (message.type === 'done') {
      closed = true;
      clearWatchdog();
      stream.end();
    } else {
      closed = true;
      clearWatchdog();
      stream.fail(errorFromPayload(message.error));
    }
  };

  port.onMessage.addListener(onMessage);
  bindPortDisconnectCleanup(port, () => {
    failConnection('The translation connection closed.');
  });

  const cancel = (): void => {
    closed = true;
    clearWatchdog();
    try {
      port.postMessage({ type: 'cancel', requestId } satisfies TranslationClientMessage);
    } catch {
      readRuntimeLastError();
      // The port is already gone.
    }
    stream.end();
  };
  options.signal.addEventListener('abort', cancel, { once: true });

  try {
    armSilence();
    port.postMessage({
      type: 'start',
      requestId,
      segments: segments.map((segment) => ({ ...segment })),
      options: serializeTranslateOptions(options),
    } satisfies TranslationClientMessage);

    for await (const chunk of stream) yield chunk;
  } catch (error) {
    if (options.signal.aborted) return;
    if (isAbortError(error)) throw error;
    throw error instanceof EngineError
      ? error
      : new EngineError('offscreen-unavailable', 'The translation connection failed.', {
          cause: error,
        });
  } finally {
    closed = true;
    clearWatchdog();
    options.signal.removeEventListener('abort', cancel);
    untrack();
    try {
      port.disconnect();
    } catch {
      readRuntimeLastError();
      // Already disconnected.
    }
  }
}
