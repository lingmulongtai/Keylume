import { test, expect } from '@playwright/test';

test('glassmorphic sidebar toggles clear glass, focus mode, preset flyout and quick search', async ({
  page,
}) => {
  await page.goto('/');
  await expect(page.locator('html')).toHaveAttribute('data-glass', 'frosted');
  await expect(page.locator('html')).toHaveAttribute('data-focus', 'false');

  // Open the glassmorphic preset flyout and select a preset
  await page.getByRole('button', { name: 'プリセット', exact: true }).click();
  const flyout = page.getByRole('dialog', { name: 'プリセットクイックメニュー' });
  await expect(flyout).toBeVisible();
  await flyout.getByRole('button').filter({ hasText: 'アイスリアクティブ' }).click();
  await expect(flyout).toHaveCount(0);
  await expect(page.getByLabel('適用するプリセット')).toContainText('アイスリアクティブ');

  // Toggle Clear glass and Focus mode and verify persistence across reload
  const clearGlass = page.getByRole('switch', { name: 'Clear glass' });
  const focusMode = page.getByRole('switch', { name: 'Focus mode' });
  await clearGlass.check();
  await focusMode.check();
  await expect(page.locator('html')).toHaveAttribute('data-glass', 'clear');
  await expect(page.locator('html')).toHaveAttribute('data-focus', 'true');
  await expect(page.locator('.app-footer')).toHaveCount(0);

  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-glass', 'clear');
  await expect(page.locator('html')).toHaveAttribute('data-focus', 'true');
  await expect(clearGlass).toBeChecked();
  await expect(focusMode).toBeChecked();

  // Quick search jumps to pages and presets
  const search = page.getByLabel('クイック検索');
  await search.fill('コントローラー');
  await page.getByRole('listbox', { name: '検索結果' }).getByRole('button').first().click();
  await expect(page.getByRole('heading', { name: 'コントローラー', exact: true })).toBeVisible();
});
