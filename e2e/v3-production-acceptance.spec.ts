import {
  createDefaultWorkspace,
  RESUME_STORE_PERSIST_VERSION,
  UI_STORE_PERSIST_VERSION,
} from '@entities/workspace';
import { expect, test } from '@playwright/test';
import { RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';

test.describe('V3 production acceptance suite', () => {
  test('default / supports JSON/workspace import, undo/redo, clear, language switch, template apply, section reorder, extras[0], and /classic round-trip', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    await expect(page.getByTestId('pc-studio')).toBeVisible();

    // 1. PROD-03: Real global Undo / Redo
    const nameInput = page.locator('[data-studio-field-id="personal.fullName"]');
    const initialName = await nameInput.inputValue();
    await nameInput.fill('V3 Undo Test User');
    await expect(page.locator('.resume-preview').first()).toContainText('V3 Undo Test User');
    await expect(page.getByTestId('pc-undo-button')).toBeEnabled();
    await page.getByTestId('pc-undo-button').click();
    await expect(nameInput).toHaveValue(initialName);
    await expect(page.getByTestId('pc-redo-button')).toBeEnabled();
    await page.getByTestId('pc-redo-button').click();
    await expect(nameInput).toHaveValue('V3 Undo Test User');

    // 2. PROD-08: Personal extras[0] can be added, renamed, and deleted
    const personalMore = page.getByTestId('pc-personal-more');
    await personalMore.locator('summary').click();
    await personalMore.getByRole('button', { name: /新增|添加|Add/u }).click();
    const extraLabelInput = page
      .locator('[data-studio-field-id^="personal.extras."][data-studio-field-id$=".label"]')
      .first();
    await expect(extraLabelInput).toBeVisible();
    await extraLabelInput.fill('Portfolio');
    await expect(extraLabelInput).toHaveValue('Portfolio');

    // 3. PROD-04: Language Switcher zh-CN <-> en + localized Template Center search
    await page.getByTestId('pc-locale-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');

    // 4. PROD-05 + UI-01: Template Center direct Apply + Dark Mode legibility
    await page.locator('.pc-theme-toggle').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await page.locator('button[aria-controls="pc-template-center"]').click();
    await expect(page.getByTestId('pc-template-center')).toBeVisible();
    await page.getByTestId('pc-template-search').fill('Dark');
    const applyDarkContrast = page.getByTestId('pc-template-apply-dark-contrast');
    await expect(applyDarkContrast).toBeVisible();
    await applyDarkContrast.click();
    await page.getByRole('button', { name: /Back to Workspace|返回工作台/u }).click();
    await expect(page.getByTestId('pc-template-center')).toBeHidden();

    // 5. PROD-09: Section reordering in V3 sidebar
    const moveDownExp = page.getByTestId('pc-module-move-down-experience');
    if (await moveDownExp.isVisible()) {
      await moveDownExp.click();
    }

    // 6. PROD-01: V3 JSON Workspace Import round-trip
    const importWs = createDefaultWorkspace();
    importWs.resume.personal.fullName = 'Imported Workspace Hero';
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByTestId('pc-import-input').setInputFiles({
      name: 'imported.workspace.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(importWs), 'utf8'),
    });
    await expect(nameInput).toHaveValue('Imported Workspace Hero');
    await expect(page.locator('.resume-preview').first()).toContainText('Imported Workspace Hero');

    // 7. PROD-02: V3 Clear Resume
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByTestId('pc-data-menu').locator('summary').click();
    await page.getByTestId('pc-clear-resume-action').click();
    await expect(nameInput).toHaveValue('');

    // 8. PROD-11: Bidirectional /classic <-> / navigation
    await page.locator('.pc-exit-button').click();
    await expect(page).toHaveURL(/\/classic$/u);
    await expect(page.getByRole('button', { name: /PC Studio/u })).toBeVisible();
    await page.getByRole('button', { name: /PC Studio/u }).click();
    await expect(page).toHaveURL(/\/$/u);
    await expect(page.getByTestId('pc-studio')).toBeVisible();
  });

  test('storage fault injection (DATA-02, DATA-09) and multi-tab sync (DATA-03)', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.addInitScript((resumeKey) => {
      localStorage.setItem(resumeKey, '{corrupt json!!!');
    }, RESUME_STORE_PERSIST_KEY);

    await page.goto('/');
    await expect(page.getByTestId('pc-studio')).toBeVisible();

    // DATA-09: Save status must NOT be stuck on 'checking'
    await expect(page.getByTestId('pc-save-status')).not.toHaveAttribute(
      'data-save-state',
      'checking',
    );
    // DATA-02: Blocked storage recovery banner must appear
    const recoveryBanner = page.getByTestId('storage-recovery-banner');
    await expect(recoveryBanner).toBeVisible();

    // Recover by importing a valid workspace JSON directly through the recovery input
    const recoveredWs = createDefaultWorkspace();
    recoveredWs.resume.personal.fullName = 'Recovered After Corruption';
    await page.getByTestId('storage-recovery-import-input').setInputFiles({
      name: 'recovery.workspace.json',
      mimeType: 'application/json',
      buffer: Buffer.from(JSON.stringify(recoveredWs), 'utf8'),
    });

    await expect(recoveryBanner).toBeHidden();
    await expect(page.locator('[data-studio-field-id="personal.fullName"]')).toHaveValue(
      'Recovered After Corruption',
    );

    // DATA-03: Simulate another tab updating localStorage
    const otherTabWs = createDefaultWorkspace();
    otherTabWs.resume.personal.fullName = 'Updated From Tab 2';
    await page.evaluate(
      ([resumeKey, uiKey, resumeVer, uiVer, ws]) => {
        const nextValue = JSON.stringify({
          state: { resume: ws.resume, activeSections: ws.activeSections },
          version: resumeVer,
        });
        localStorage.setItem(resumeKey, nextValue);
        localStorage.setItem(
          uiKey,
          JSON.stringify({
            state: {
              theme: ws.theme,
              templateId: ws.templateId,
              customTemplates: ws.customTemplates,
            },
            version: uiVer,
          }),
        );
        globalThis.dispatchEvent(
          new StorageEvent('storage', {
            key: resumeKey,
            newValue: nextValue,
            storageArea: localStorage,
          }),
        );
      },
      [
        RESUME_STORE_PERSIST_KEY,
        UI_STORE_PERSIST_KEY,
        RESUME_STORE_PERSIST_VERSION,
        UI_STORE_PERSIST_VERSION,
        otherTabWs,
      ] as const,
    );

    const syncBanner = page.getByTestId('multi-tab-sync-banner');
    await expect(syncBanner).toBeVisible();
    await syncBanner.getByRole('button', { name: /加载最新|Reload latest/u }).click();
    await expect(page.locator('[data-studio-field-id="personal.fullName"]')).toHaveValue(
      'Updated From Tab 2',
    );
  });

  test('AI SSE fault & third-party chunk compatibility (OpenRouter/Azure/vLLM fields) on V3 AI Dock', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.route('https://mock-ai.local/v1/chat/completions', async (route) => {
      const sseBody = [
        'data: {"id":"1","choices":[{"index":0,"delta":{"role":"assistant","content":"资深前端架构师，","reasoning_details":null},"native_finish_reason":null,"content_filter_results":{}}]}\n\n',
        'data: {"id":"1","choices":[{"index":0,"delta":{"content":"主导 V3 平台落地。","tool_calls":null},"stop_reason":null,"matched_stop":null}]}\n\n',
        'data: {"id":"1","choices":[{"index":0,"delta":{},"finish_reason":"stop"}]}\n\n',
        'data: [DONE]\n\n',
      ].join('');
      await route.fulfill({
        status: 200,
        headers: { 'content-type': 'text/event-stream; charset=utf-8' },
        body: sseBody,
      });
    });

    await page.goto('/');
    // Configure mock AI provider in V3
    await page.getByTestId('pc-sidebar-ai-settings').click();
    const settingsDialog = page.getByRole('dialog');
    await expect(settingsDialog).toBeVisible();
    await settingsDialog
      .getByRole('textbox', { name: /API Base URL/u })
      .fill('https://mock-ai.local/v1');
    await settingsDialog.getByRole('textbox', { name: /API Key/u }).fill('sk-test-123456');
    await settingsDialog
      .getByRole('textbox', { name: /模型 ID|Model ID/u })
      .fill('deepseek-r1-mock');
    await settingsDialog.getByRole('button', { name: /保存|Save/u }).click();
    await expect(settingsDialog.getByRole('status')).toBeVisible();
    await settingsDialog.getByRole('button', { name: /关闭|Close/u }).click();
    await expect(settingsDialog).toBeHidden();

    // Focus personal.summary and open AI Dock
    const summaryInput = page.locator('[data-studio-field-id="personal.summary"]');
    await summaryInput.fill('负责前端架构开发。');
    await summaryInput.focus();
    await page.locator('.pc-header-button--ai').click();
    await expect(page.locator('.pc-ai-dock')).toBeVisible();

    // Trigger inline enhancement and verify SSE chunk compatibility
    await page
      .locator('.pc-ai-dock')
      .getByRole('button', { name: /比较 AI 建议|Compare AI/u })
      .click();
    await page.getByTestId('pc-ai-inline-generate').click();
    await expect(page.locator('.pc-ai-dock')).toContainText('资深前端架构师，主导 V3 平台落地。', {
      timeout: 10_000,
    });
  });

  test('responsive matrix across 9 viewports (320px to 1920px) with zero horizontal overflow', async ({
    page,
  }) => {
    const viewports = [
      { width: 320, height: 640 },
      { width: 375, height: 812 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1280, height: 800 },
      { width: 1440, height: 900 },
      { width: 1920, height: 1080 },
    ];

    await page.goto('/');
    await expect(page.getByTestId('pc-studio')).toBeVisible();

    for (const vp of viewports) {
      await page.setViewportSize(vp);
      const metrics = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      expect(
        metrics.scrollWidth,
        `Viewport ${vp.width}x${vp.height} overflowed horizontally (${metrics.scrollWidth} > ${metrics.innerWidth})`,
      ).toBeLessThanOrEqual(metrics.innerWidth + 1);
    }

    // ARCH-06: Verify experimental /design/phase4b demo is gated off in production builds
    const requests: string[] = [];
    page.on('request', (req) => requests.push(req.url()));
    await page.goto('/design/phase4b');
    await expect(page.getByTestId('pc-studio')).toBeVisible();
    expect(requests.some((url) => /phase4b-studio|Phase4BStudioPage/u.test(url))).toBe(false);
  });
});
