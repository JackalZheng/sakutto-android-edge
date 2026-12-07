import { expect, test } from '@playwright/test';
import { loadExtension } from './extension';

test.describe('options developer contact', () => {
  test('shows the developer X account and feedback links on the About page', async () => {
    const extension = await loadExtension('en-US');
    try {
      const options = await extension.context.newPage();
      await options.goto(`chrome-extension://${extension.extensionId}/options.html#s-about`);
      await expect(options.getByRole('heading', { name: 'About Sakutto' })).toBeVisible();

      const section = options.locator('[data-developer-contact]');
      await expect(section.getByText('Developer', { exact: true })).toBeVisible();
      await expect(section.getByText('Feedback', { exact: true })).toBeVisible();

      const account = section.getByRole('link', { name: '@jammaru_lab' });
      await expect(account).toBeVisible();
      await expect(account).toHaveAttribute('href', 'https://x.com/jammaru_lab');
      await expect(account).toHaveAttribute('target', '_blank');
      await expect(account).toHaveAttribute('rel', 'noopener noreferrer');

      const issue = section.getByRole('link', { name: 'GitHub Issue' });
      await expect(issue).toBeVisible();
      await expect(issue).toHaveAttribute('href', 'https://github.com/jammaru/sakutto/issues');
      await expect(issue).toHaveAttribute('target', '_blank');
      await expect(issue).toHaveAttribute('rel', 'noopener noreferrer');
      await expect(section).toContainText(
        'For bug reports or requests, feel free to open a GitHub Issue, send a DM on X, or post about Sakutto on X.',
      );
      await options.close();
    } finally {
      await extension.close();
    }
  });

  test('shows the Japanese feedback note on the About page', async () => {
    const extension = await loadExtension('ja');
    try {
      const options = await extension.context.newPage();
      await options.goto(`chrome-extension://${extension.extensionId}/options.html#s-about`);
      await expect(options.getByRole('heading', { name: 'Sakutto について' })).toBeVisible();

      const section = options.locator('[data-developer-contact]');
      await expect(section.getByText('開発者', { exact: true })).toBeVisible();
      await expect(section.getByText('フィードバック', { exact: true })).toBeVisible();
      await expect(section.getByRole('link', { name: '@jammaru_lab' })).toBeVisible();
      await expect(section).toContainText(
        'バグ報告やご要望は、GitHub Issue、X の DM、または Sakutto についてのポストでお気軽にお寄せください。',
      );
      await options.close();
    } finally {
      await extension.close();
    }
  });
});
