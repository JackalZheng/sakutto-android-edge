import { defineContentScript } from 'wxt/utils/define-content-script';
import { browser } from 'wxt/browser';
import { contentMain } from '@/content/main';
import { noteEngineParallelForLiveSessions } from '@/dom/session';
import { isModelProgressMessage, requestEngineStatus } from '@/shared/messages';
import { warmBeforePageCommand } from '@/shared/mobile';

/**
 * Upstream starts the page from `contentMain` (captions, mail, folder grant, invalidation).
 * A touch runtime still needs the phone session: `PageSession` creates the floating button,
 * and a warm-up must not take the only inference slot ahead of the translation just asked for.
 * The slot count is applied here because the upstream startup only forwards the tier.
 */
export default defineContentScript({
  registration: 'runtime',
  main() {
    installTouchSessionStartup();
    contentMain();
  },
});

function installTouchSessionStartup(): void {
  if (!warmBeforePageCommand()) suppressEngineWarm();
  const applySlots = (): void => {
    void requestEngineStatus()
      .then((status) => {
        if (status) noteEngineParallelForLiveSessions(status.parallel);
      })
      .catch(() => undefined);
  };
  applySlots();
  browser.runtime.onMessage.addListener((message) => {
    if (isModelProgressMessage(message)) applySlots();
  });
}

function suppressEngineWarm(): void {
  const runtime = browser.runtime;
  const send = runtime.sendMessage.bind(runtime);
  runtime.sendMessage = ((...args: Parameters<typeof runtime.sendMessage>) => {
    const [message] = args;
    if (isWarmMessage(message)) return Promise.resolve(false);
    return send(...args);
  }) as typeof runtime.sendMessage;
}

function isWarmMessage(message: unknown): boolean {
  return (
    typeof message === 'object' &&
    message !== null &&
    'type' in message &&
    (message as { type?: unknown }).type === 'engine:warm'
  );
}
