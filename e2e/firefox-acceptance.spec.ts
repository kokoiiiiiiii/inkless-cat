import { expect, test } from '@playwright/test';

test('Firefox validates default V3 (/) editing, dark mode, compact preview, print styles, and AI interview', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');

  await expect(page.getByTestId('pc-studio')).toBeVisible();
  const nameInput = page.locator('[data-studio-field-id="personal.fullName"]');
  await expect(nameInput).toBeVisible();
  await nameInput.fill('Firefox V3 验收');
  await expect(page.locator('.resume-preview').first()).toContainText('Firefox V3 验收');

  // Toggle dark mode
  await page.locator('.pc-theme-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');

  // Compact viewport (390px) edit -> preview & zero horizontal overflow
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  // Print media works even in compact edit mode (PDF-02 + PDF-06)
  await page.emulateMedia({ media: 'print' });
  await expect(page.locator('.resume-preview').first()).toBeVisible();
  await expect(page.locator('.resume-preview').first()).toContainText('Firefox V3 验收');
  await page.emulateMedia({ media: 'screen' });

  // Open AI interview without configured provider
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.getByTestId('pc-sidebar-ai-interview').click();
  const interview = page.getByRole('dialog');
  await expect(interview).toBeVisible();
  await expect(interview.getByText(/尚未配置|未配置|not configured/iu)).toBeVisible();
  await interview
    .getByRole('button', { name: /使用基础问题开始|Start with basic questions/u })
    .click();
  await expect(interview.getByRole('textbox', { name: /你的回答|Your answer/u })).toBeVisible();
});

test('Firefox validates /classic fallback editor, dark mode, mobile preview, and print styles', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/classic');

  const name = page.getByRole('textbox', { name: '姓名' });
  await expect(name).toHaveValue('陈情');
  await name.fill('Firefox Classic 验收');
  await expect(page.getByRole('heading', { name: 'Firefox Classic 验收' })).toBeVisible();

  await page.getByRole('button', { name: '夜间模式' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(2, 6, 23)');

  await page.setViewportSize({ width: 390, height: 844 });
  const previewToggle = page.getByRole('button', { name: '实时预览' });
  await expect(previewToggle).toBeVisible();
  await previewToggle.click();
  await expect(previewToggle).toHaveAttribute('aria-pressed', 'true');
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.emulateMedia({ media: 'print' });
  const preview = page.locator('.resume-preview').first();
  await expect(preview).toBeVisible();
  await expect(preview).toHaveCSS('min-height', '0px');
  await expect(page.getByRole('heading', { name: '编辑器' })).toBeHidden();
});
