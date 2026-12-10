import { expect, test, type Page } from '@playwright/test';
import { loadExtension } from './extension';
import { FIXTURE_ORIGIN, commandPage, resetExtensionStorage, waitTranslated } from './page';

type Reveal = 'sentence' | 'smooth' | 'stream';

interface StorageChrome {
  storage: { local: { get(key: string): Promise<Record<string, unknown>> } };
}

async function storedReveal(page: Page): Promise<unknown> {
  return page.evaluate(async () => {
    const chrome = (globalThis as unknown as { chrome: StorageChrome }).chrome;
    const stored = await chrome.storage.local.get('settings');
    return (stored.settings as { translationReveal?: unknown } | undefined)?.translationReveal;
  });
}

test.describe('translation display setting', () => {
  for (const mode of ['smooth', 'stream'] as const satisfies readonly Reveal[]) {
    test(`the options dropdown changes how the lead paragraph appears: ${mode}`, async () => {
      const extension = await loadExtension('en-US');
      try {
        // Start from the other mode so the dropdown has to do the work.
        await resetExtensionStorage(extension.worker, {
          translationReveal: mode === 'smooth' ? 'stream' : 'smooth',
        });
        const options = await extension.context.newPage();
        await options.goto(
          `chrome-extension://${extension.extensionId}/options.html#s-translation`,
        );
        await options.locator('#translation-reveal').selectOption(mode);
        await expect.poll(() => storedReveal(options)).toBe(mode);
        await options.close();

        const page = await extension.context.newPage();
        await page.goto(`${FIXTURE_ORIGIN}/article.html`);
        await page.evaluate(() => {
          document.documentElement.setAttribute(
            'data-bench-pace',
            JSON.stringify({ ttfbMs: 30, msPerChar: 60, deltas: 6 }),
          );
          const seen: string[] = [];
          (globalThis as unknown as { __leadWrites: string[] }).__leadWrites = seen;
          const lead = document.querySelector('#lead');
          if (!lead) throw new Error('missing lead paragraph');
          new MutationObserver(() => {
            const text = lead.textContent ?? '';
            if (seen[seen.length - 1] !== text) seen.push(text);
          }).observe(lead, { subtree: true, childList: true, characterData: true });
        });
        await commandPage(extension.worker, page, 'toggle');
        await waitTranslated(page);
        const writes = await page.evaluate(
          () => (globalThis as unknown as { __leadWrites: string[] }).__leadWrites,
        );
        // smooth: the source stays until the finished text replaces it, in one write.
        // stream: the decoded text grows write by write.
        if (mode === 'smooth') expect(writes).toHaveLength(1);
        else expect(writes.length).toBeGreaterThan(2);
        await page.close();
      } finally {
        await extension.close();
      }
    });
  }
});
