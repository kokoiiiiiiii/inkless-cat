import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

import { type ActiveSectionKey, createEmptyResume, type ResumeData } from '@entities/resume';
import { type ResumeTemplate, templates } from '@entities/template';
import {
  createDefaultWorkspace,
  migrateWorkspace,
  RESUME_STORE_PERSIST_VERSION,
  UI_STORE_PERSIST_VERSION,
} from '@entities/workspace';
import { expect, test } from '@playwright/test';
import { LOCALE_KEY } from '@shared/i18n';
import { MAX_RESUME_TEXT_LENGTH, MAX_TEMPLATE_NAME_LENGTH } from '@shared/lib/limits';
import { RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';

const pcStudioEnabled = process.env.VITE_ENABLE_PC_STUDIO !== 'false';
const screenshotDirectory = path.resolve('artifacts/pc-d4-d1/screenshots');
const d2S1ScreenshotDirectory = path.resolve('artifacts/pc-d4-d2/d2-s1/screenshots');
const d2S1MatrixDirectory = path.resolve('artifacts/pc-d4-d2/d2-s1/visual-matrix');
const customTemplateId = 'pc-d4-d1-fictional-custom-template';
const currentTemplateId = templates[0]?.id ?? 'modern-blue';
const storageOperationKey = '__pcD4StorageOperationsV2';
const storagePhaseKey = '__pcD4StoragePhase';
const storageWorkspaceKey = '__pcD4StorageWorkspaceIdentity';

type StorageOperation = {
  sequence: number;
  phase: string;
  key: string | null;
  method: 'setItem' | 'removeItem' | 'clear';
  previousValue: string | null;
  nextValue: string | null;
  workspaceIdentity: string;
  source: string;
  callStack: string;
  businessFieldsBefore: unknown;
  businessFieldsAfter: unknown;
  businessFieldsChanged: boolean | null;
  result: 'completed' | 'threw';
};

const getExecutionIdentity = () => ({
  kind: process.env.GITHUB_RUN_ID ? 'github-actions' : 'local',
  runId: process.env.GITHUB_RUN_ID ?? 'local-' + process.pid,
  attempt: process.env.GITHUB_RUN_ATTEMPT ?? '1',
});
const fictionalCustomTemplate: ResumeTemplate = {
  id: customTemplateId,
  name: 'Fictional Product Designer Portfolio',
  description:
    'D1 fictional fixture search phrase. A compact layout for a product designer with a clear visual hierarchy and focused sections.',
  accentColor: '#2563eb',
  previewStyle: 'modern',
  sample: createEmptyResume(),
};

const installFixture = async (
  page: import('@playwright/test').Page,
  options: {
    templateId?: string;
    customTemplates?: ResumeTemplate[];
    resume?: ResumeData;
    activeSections?: ActiveSectionKey[];
    locale?: 'en' | 'zh-CN';
    fixtureIdentity?: string;
  } = {},
) => {
  const defaults = createDefaultWorkspace();
  const emptyResume = createEmptyResume();
  const normalized = migrateWorkspace({
    ...defaults,
    resume: options.resume ?? emptyResume,
    activeSections: options.activeSections ?? [],
    customTemplates: options.customTemplates ?? [fictionalCustomTemplate],
  });
  if (!normalized.ok) {
    throw new Error(
      `${normalized.error.message} details=${JSON.stringify(normalized.error.details ?? null)}`,
    );
  }

  await page.addInitScript(
    ({
      resumeKey,
      uiKey,
      localeKey,
      locale,
      resumeState,
      uiState,
      fixtureIdentity,
      operationKey,
      phaseKey,
      workspaceKey,
    }) => {
      const fixtureSeedKey = '__pcD4FixtureSeeded';
      const storage = globalThis.localStorage;
      const restoredOperations = sessionStorage.getItem(operationKey);
      let operations: StorageOperation[] = [];
      try {
        operations = JSON.parse(restoredOperations ?? '[]') as StorageOperation[];
      } catch {
        operations = [];
      }
      const writes = operations
        .filter((operation) => operation.method === 'setItem' && operation.key !== null)
        .map((operation) => operation.key as string);
      const originalSetItem = Object.getOwnPropertyDescriptor(Storage.prototype, 'setItem')
        ?.value as Storage['setItem'] | undefined;
      const originalRemoveItem = Object.getOwnPropertyDescriptor(Storage.prototype, 'removeItem')
        ?.value as Storage['removeItem'] | undefined;
      const originalClear = Object.getOwnPropertyDescriptor(Storage.prototype, 'clear')?.value as
        | Storage['clear']
        | undefined;
      if (!originalSetItem || !originalRemoveItem || !originalClear) {
        throw new Error('Storage write methods are unavailable.');
      }

      const readBusinessFields = (key: string | null, value: string | null): unknown => {
        if (value === null || (key !== resumeKey && key !== uiKey)) return null;
        try {
          const parsed = JSON.parse(value) as { state?: Record<string, unknown> };
          const state = parsed.state ?? {};
          if (key === resumeKey) {
            return {
              resume: state.resume ?? null,
              activeSections: state.activeSections ?? null,
            };
          }
          return {
            theme: state.theme ?? null,
            templateId: state.templateId ?? null,
            customTemplates: state.customTemplates ?? null,
          };
        } catch {
          return { invalidJson: true };
        }
      };
      const currentPhase = () => sessionStorage.getItem(phaseKey) ?? 'APPLICATION_BOOTSTRAP';
      const recordOperation = (
        method: StorageOperation['method'],
        key: string | null,
        previousValue: string | null,
        nextValue: string | null,
        result: StorageOperation['result'],
      ) => {
        const callStack = new Error('localStorage operation').stack ?? '';
        const frames = callStack.split('\n').map((frame) => frame.trim());
        const source =
          frames.find(
            (frame, index) =>
              index > 1 &&
              !frame.includes('recordOperation') &&
              !frame.includes('Storage.setItem') &&
              !frame.includes('Storage.removeItem') &&
              !frame.includes('Storage.clear'),
          ) ?? 'UNATTRIBUTED';
        const before = readBusinessFields(key, previousValue);
        const after = readBusinessFields(key, nextValue);
        const event: StorageOperation = {
          sequence: operations.length + 1,
          phase: currentPhase(),
          key,
          method,
          previousValue,
          nextValue,
          workspaceIdentity: sessionStorage.getItem(workspaceKey) ?? fixtureIdentity,
          source,
          callStack,
          businessFieldsBefore: before,
          businessFieldsAfter: after,
          businessFieldsChanged:
            before === null || after === null
              ? null
              : JSON.stringify(before) !== JSON.stringify(after),
          result,
        };
        operations.push(event);
        if (method === 'setItem' && key !== null) writes.push(key);
        try {
          sessionStorage.setItem(operationKey, JSON.stringify(operations));
        } catch {
          // The localStorage operation remains captured in memory even if sessionStorage is full.
        }
      };

      Storage.prototype.setItem = function (this: Storage, key: string, value: string) {
        if (this === storage) {
          const previousValue = storage.getItem(key);
          try {
            originalSetItem.call(this, key, value);
            recordOperation('setItem', key, previousValue, value, 'completed');
          } catch (error) {
            recordOperation('setItem', key, previousValue, value, 'threw');
            throw error;
          }
          return;
        }
        originalSetItem.call(this, key, value);
      };
      Storage.prototype.removeItem = function (this: Storage, key: string) {
        if (this === storage) {
          const previousValue = storage.getItem(key);
          try {
            originalRemoveItem.call(this, key);
            recordOperation('removeItem', key, previousValue, null, 'completed');
          } catch (error) {
            recordOperation('removeItem', key, previousValue, null, 'threw');
            throw error;
          }
          return;
        }
        originalRemoveItem.call(this, key);
      };
      Storage.prototype.clear = function (this: Storage) {
        if (this === storage) {
          const previousValue = JSON.stringify(
            Object.fromEntries(
              Array.from({ length: storage.length }, (_, index) => storage.key(index))
                .filter((key): key is string => key !== null)
                .sort()
                .map((key) => [key, storage.getItem(key)]),
            ),
          );
          try {
            originalClear.call(this);
            recordOperation('clear', null, previousValue, '{}', 'completed');
          } catch (error) {
            recordOperation('clear', null, previousValue, null, 'threw');
            throw error;
          }
          return;
        }
        originalClear.call(this);
      };
      Object.defineProperty(globalThis, '__pcD4SetStoragePhase', {
        configurable: true,
        value: (phase: string) => sessionStorage.setItem(phaseKey, phase),
      });
      Object.defineProperty(globalThis, '__pcD4StorageWrites', {
        configurable: true,
        value: writes,
      });
      Object.defineProperty(globalThis, '__pcD4StorageOperations', {
        configurable: true,
        value: operations,
      });

      const seeded = sessionStorage.getItem(fixtureSeedKey) === 'true';
      if (!seeded) {
        sessionStorage.setItem(phaseKey, 'TEST_FIXTURE_INITIALIZATION');
        sessionStorage.setItem(workspaceKey, fixtureIdentity);
        localStorage.setItem(resumeKey, JSON.stringify(resumeState));
        localStorage.setItem(uiKey, JSON.stringify(uiState));
        localStorage.setItem(localeKey, locale);
        sessionStorage.setItem(fixtureSeedKey, 'true');
        sessionStorage.setItem(phaseKey, 'APPLICATION_BOOTSTRAP');
      } else if (!sessionStorage.getItem(phaseKey)) {
        sessionStorage.setItem(phaseKey, 'APPLICATION_BOOTSTRAP');
      }
    },
    {
      resumeKey: RESUME_STORE_PERSIST_KEY,
      uiKey: UI_STORE_PERSIST_KEY,
      localeKey: LOCALE_KEY,
      locale: options.locale ?? 'en',
      fixtureIdentity: options.fixtureIdentity ?? 'pc-d4-template-center-e2e-fixture',
      operationKey: storageOperationKey,
      phaseKey: storagePhaseKey,
      workspaceKey: storageWorkspaceKey,
      resumeState: {
        state: {
          resume: normalized.value.resume,
          activeSections: normalized.value.activeSections,
        },
        version: RESUME_STORE_PERSIST_VERSION,
      },
      uiState: {
        state: {
          theme: 'light',
          templateId: options.templateId ?? currentTemplateId,
          customTemplates: normalized.value.customTemplates,
        },
        version: UI_STORE_PERSIST_VERSION,
      },
    },
  );
};

const readPersistedWorkspace = (page: import('@playwright/test').Page) =>
  page.evaluate(
    ({ resumeKey, uiKey }) => ({
      resume: JSON.parse(localStorage.getItem(resumeKey) ?? 'null') as {
        state: { resume: unknown; activeSections: unknown };
      } | null,
      ui: JSON.parse(localStorage.getItem(uiKey) ?? 'null') as {
        state: { templateId: string; customTemplates: unknown };
      } | null,
    }),
    { resumeKey: RESUME_STORE_PERSIST_KEY, uiKey: UI_STORE_PERSIST_KEY },
  );

const clearStorageWriteLog = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const monitor = globalThis as typeof globalThis & {
      __pcD4StorageWrites?: string[];
      __pcD4StorageOperations?: StorageOperation[];
    };
    if (monitor.__pcD4StorageWrites) monitor.__pcD4StorageWrites.length = 0;
    if (monitor.__pcD4StorageOperations) monitor.__pcD4StorageOperations.length = 0;
    sessionStorage.setItem('__pcD4StorageOperationsV2', '[]');
  });

const setStorageTracePhase = (page: import('@playwright/test').Page, phase: string) =>
  page.evaluate((nextPhase) => {
    const monitor = globalThis as typeof globalThis & {
      __pcD4SetStoragePhase?: (value: string) => void;
    };
    if (!monitor.__pcD4SetStoragePhase) throw new Error('Storage phase monitor is unavailable.');
    monitor.__pcD4SetStoragePhase(nextPhase);
  }, phase);

const readStorageWriteLog = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      (globalThis as typeof globalThis & { __pcD4StorageWrites?: string[] }).__pcD4StorageWrites ??
      [],
  );

const readStorageOperationLog = (page: import('@playwright/test').Page) =>
  page.evaluate(
    () =>
      (
        globalThis as typeof globalThis & {
          __pcD4StorageOperations?: StorageOperation[];
        }
      ).__pcD4StorageOperations ?? [],
  );

const classifyStorageOperation = (operation: StorageOperation) => {
  const isBusinessStore = [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY].includes(
    operation.key ?? '',
  );
  if (operation.phase === 'TEST_FIXTURE_INITIALIZATION') return 'TEST_FIXTURE_INITIALIZATION';
  if (isBusinessStore && ['READ_ONLY_BROWSING', 'POST_RELOAD_BROWSING'].includes(operation.phase)) {
    return 'UNAUTHORIZED_BUSINESS_MUTATION';
  }
  if (
    isBusinessStore &&
    ['APPLICATION_BOOTSTRAP', 'RELOAD_REHYDRATION'].includes(operation.phase) &&
    operation.method === 'setItem' &&
    operation.businessFieldsChanged === false &&
    /hydrate|rehydrat/iu.test(operation.callStack)
  ) {
    return 'LEGITIMATE_REHYDRATION';
  }
  if (
    isBusinessStore &&
    operation.method === 'setItem' &&
    operation.previousValue === operation.nextValue
  ) {
    return 'IDENTICAL_VALUE_REWRITE';
  }
  if (operation.phase === 'AUTHORIZED_UI_STATE_CHANGE') return 'AUTHORIZED_UI_STATE_CHANGE';
  return 'UNATTRIBUTED';
};

const readLocalStorageSnapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(() =>
    Object.fromEntries(
      Object.keys(localStorage)
        .sort()
        .map((key) => [key, localStorage.getItem(key)]),
    ),
  );

const readRuntimeStoreSnapshot = (page: import('@playwright/test').Page) =>
  page.evaluate(
    ([resumeKey, uiKey]) => {
      const parseState = (key: string) => {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        try {
          const parsed = JSON.parse(raw) as { state?: unknown };
          return parsed.state ?? null;
        } catch {
          return raw;
        }
      };

      return {
        resume: parseState(resumeKey),
        ui: parseState(uiKey),
        themeAttr: document.documentElement.dataset.theme ?? null,
        htmlClass: document.documentElement.className,
      };
    },
    [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY] as const,
  );

const exportCanonicalWorkspace = async (page: import('@playwright/test').Page) => {
  await page.locator('.pc-export-menu summary').click();
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('menuitem', { name: 'Export Workspace' }).click(),
  ]);
  const path = await download.path();
  if (!path) throw new Error('Playwright did not provide a workspace download.');
  const migrated = migrateWorkspace(JSON.parse(await readFile(path, 'utf8')) as unknown);
  if (!migrated.ok) throw new Error(migrated.error.message);
  return migrated.value;
};

const openStudio = async (page: import('@playwright/test').Page) => {
  await page.goto('/pc-studio');
  await expect(page.getByTestId('pc-studio')).toBeVisible();
  await expect(page.getByTestId('pc-save-status')).toHaveAttribute(
    'data-save-state',
    /^(ready|saved)$/u,
  );
};

const measureHeaderGeometry = (page: import('@playwright/test').Page) =>
  page.evaluate(() => {
    const header = document.querySelector<HTMLElement>('.pc-studio-header');
    if (!header) throw new Error('PC Studio header is missing.');

    const rect = (element: Element) => {
      const bounds = element.getBoundingClientRect();
      return {
        left: bounds.left,
        right: bounds.right,
        top: bounds.top,
        bottom: bounds.bottom,
        width: bounds.width,
        height: bounds.height,
      };
    };
    const isVisible = (element: Element) => {
      const bounds = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return (
        style.display !== 'none' &&
        style.visibility !== 'hidden' &&
        bounds.width > 0 &&
        bounds.height > 0
      );
    };
    const describe = (element: HTMLElement) => ({
      label:
        element.getAttribute('aria-label') ||
        (element.textContent ?? '').trim().replaceAll(/\s+/gu, ' ') ||
        element.tagName.toLowerCase(),
      className: element.className,
      rect: rect(element),
    });

    const selectors = {
      brand: '.pc-brand-lockup',
      context: '.pc-resume-context',
      save: '.pc-save-status',
      actions: '.pc-header-actions',
    } as const;
    const segments = Object.fromEntries(
      Object.entries(selectors).map(([name, selector]) => {
        const element = header.querySelector<HTMLElement>(selector);
        if (!element) throw new Error(`PC Studio header segment is missing: ${name}`);
        return [name, element];
      }),
    ) as Record<keyof typeof selectors, HTMLElement>;
    const visibleSegments = Object.entries(segments).filter(([, element]) => isVisible(element));
    const controls = [
      ...segments.actions.querySelectorAll<HTMLElement>(
        ':scope > button, :scope > .pc-history-controls > button, :scope > .pc-data-menu > details > summary, :scope > .pc-export-menu > details > summary',
      ),
    ].filter((element) => isVisible(element));
    const overlaps: string[] = [];
    const overlapDetails: Array<{
      pair: string;
      overlapWidth: number;
      overlapHeight: number;
      first: ReturnType<typeof describe>;
      second: ReturnType<typeof describe>;
    }> = [];
    const recordOverlap = (
      firstName: string,
      firstElement: HTMLElement,
      secondName: string,
      secondElement: HTMLElement,
    ) => {
      const first = rect(firstElement);
      const second = rect(secondElement);
      const overlapWidth = Math.min(first.right, second.right) - Math.max(first.left, second.left);
      const overlapHeight = Math.min(first.bottom, second.bottom) - Math.max(first.top, second.top);
      if (overlapWidth <= 0.5 || overlapHeight <= 0.5) return;

      const pair = `${firstName}:${secondName}`;
      overlaps.push(pair);
      overlapDetails.push({
        pair,
        overlapWidth: Math.round(overlapWidth * 100) / 100,
        overlapHeight: Math.round(overlapHeight * 100) / 100,
        first: describe(firstElement),
        second: describe(secondElement),
      });
    };

    for (let first = 0; first < visibleSegments.length; first += 1) {
      for (let second = first + 1; second < visibleSegments.length; second += 1) {
        const [firstName, firstElement] = visibleSegments[first]!;
        const [secondName, secondElement] = visibleSegments[second]!;
        recordOverlap(firstName, firstElement, secondName, secondElement);
      }
    }

    const nonActionSegments = visibleSegments.filter(([name]) => name !== 'actions');
    for (const [segmentName, segment] of nonActionSegments) {
      for (const [index, control] of controls.entries()) {
        recordOverlap(segmentName, segment, `control-${index}`, control);
      }
    }
    for (let first = 0; first < controls.length; first += 1) {
      for (let second = first + 1; second < controls.length; second += 1) {
        recordOverlap(`control-${first}`, controls[first]!, `control-${second}`, controls[second]!);
      }
    }

    const headerBounds = rect(header);
    const actionBounds = rect(segments.actions);
    const outsideHeader: number[] = [];
    const outsideActions: number[] = [];
    const unhitTargets: number[] = [];
    const controlDiagnostics: Array<{
      index: number;
      label: string;
      className: string;
      rect: ReturnType<typeof rect>;
      hitTarget: string | null;
    }> = [];
    for (const [index, control] of controls.entries()) {
      const bounds = rect(control);
      if (
        bounds.left < headerBounds.left - 0.5 ||
        bounds.right > headerBounds.right + 0.5 ||
        bounds.top < headerBounds.top - 0.5 ||
        bounds.bottom > headerBounds.bottom + 0.5
      ) {
        outsideHeader.push(index);
      }
      if (bounds.left < actionBounds.left - 0.5 || bounds.right > actionBounds.right + 0.5) {
        outsideActions.push(index);
      }
      const hitTarget = document.elementFromPoint(
        bounds.left + bounds.width / 2,
        bounds.top + bounds.height / 2,
      );
      controlDiagnostics.push({
        index,
        ...describe(control),
        hitTarget: hitTarget instanceof HTMLElement ? describe(hitTarget).label : null,
      });
      if (!hitTarget || (hitTarget !== control && !control.contains(hitTarget))) {
        unhitTargets.push(index);
      }
    }

    const coreControls = [
      { name: 'Template Center', selector: 'button[aria-controls="pc-template-center"]' },
      { name: 'AI Assistant', selector: '.pc-header-button--ai' },
      { name: 'Preview', selector: '.pc-header-button[aria-pressed]' },
      { name: 'Export', selector: '.pc-export-menu summary' },
      { name: 'Theme', selector: '.pc-theme-toggle' },
      { name: 'Back to Editor', selector: '.pc-exit-button' },
    ] as const;
    const missingCoreControls = coreControls
      .filter(({ selector }) => {
        const control = header.querySelector<HTMLElement>(selector);
        return !control || !isVisible(control);
      })
      .map(({ name }) => name);
    const saveStatus = segments.save;
    return {
      viewport: {
        width: window.innerWidth,
        height: window.innerHeight,
        devicePixelRatio: window.devicePixelRatio,
      },
      documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
      segmentRects: Object.fromEntries(
        Object.entries(segments).map(([name, element]) => [name, rect(element)]),
      ),
      controlRects: controlDiagnostics,
      overlaps,
      overlapDetails,
      outsideHeader,
      outsideActions,
      unhitTargets,
      missingCoreControls,
      saveState: saveStatus.dataset.saveState,
      saveLive: saveStatus.getAttribute('aria-live'),
      saveText: saveStatus.textContent?.trim(),
    };
  });

type HeaderGeometry = Awaited<ReturnType<typeof measureHeaderGeometry>>;
type HeaderViewport = { width: number; height: number };
type HeaderFailureRecord = {
  locale: 'en' | 'zh-CN';
  fixture: string;
  viewport: HeaderViewport;
  issues: string[];
  geometry: HeaderGeometry;
};

const inspectHeaderGeometry = (
  geometry: HeaderGeometry,
  viewport: HeaderViewport,
  locale: 'en' | 'zh-CN',
) => {
  const issues: string[] = [];
  const label = locale + ' at ' + viewport.width + 'x' + viewport.height;
  if (geometry.viewport.width !== viewport.width || geometry.viewport.height !== viewport.height) {
    issues.push(label + ': viewport did not settle to the requested dimensions');
  }
  if (geometry.viewport.devicePixelRatio <= 0) issues.push(label + ': invalid device pixel ratio');
  if (geometry.documentOverflow > 0) issues.push(label + ': document has horizontal overflow');
  if (geometry.overlaps.length > 0)
    issues.push(label + ': overlapping header segments or controls');
  if (geometry.outsideHeader.length > 0)
    issues.push(label + ': controls extend outside the header');
  if (geometry.outsideActions.length > 0)
    issues.push(label + ': controls extend outside the actions region');
  if (geometry.unhitTargets.length > 0)
    issues.push(label + ': visible controls do not own their hit targets');
  if (geometry.missingCoreControls.length > 0)
    issues.push(
      label + ': missing visible core controls ' + geometry.missingCoreControls.join(', '),
    );
  if (geometry.saveState !== 'saved') issues.push(label + ': save state is ' + geometry.saveState);
  if (geometry.saveLive !== 'polite')
    issues.push(label + ': save status is not announced politely');
  const expectedSaveText = locale === 'en' ? 'Saved on this device' : '已保存到此设备';
  if (geometry.saveText !== expectedSaveText) issues.push(label + ': unexpected save status text');
  return issues;
};

const attachHeaderFailureEvidence = async (options: {
  page: import('@playwright/test').Page;
  browser: import('@playwright/test').Browser;
  testInfo: import('@playwright/test').TestInfo;
  locale: 'en' | 'zh-CN';
  fixture: string;
  viewport: HeaderViewport;
  geometry: HeaderGeometry;
  issues: string[];
}) => {
  const { page, browser, testInfo, locale, fixture, viewport, geometry, issues } = options;
  const base = 'header-' + fixture + '-' + locale + '-' + viewport.width + 'x' + viewport.height;
  const pagePath = testInfo.outputPath(base + '-page.png');
  const headerPath = testInfo.outputPath(base + '-header.png');
  const geometryPath = testInfo.outputPath(base + '-geometry.json');
  await mkdir(path.dirname(pagePath), { recursive: true });
  await page.screenshot({ path: pagePath, fullPage: true });
  await page.locator('.pc-studio-header').screenshot({ path: headerPath });
  const [pagePng, headerPng] = await Promise.all([readFile(pagePath), readFile(headerPath)]);
  const metadata = {
    testedGitSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    testedTreeSha: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim(),
    dirtyStatus: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
    execution: getExecutionIdentity(),
    attempt: getExecutionIdentity().attempt,
    nodeVersion: process.version,
    browserName: browser.browserType().name(),
    browserVersion: browser.version(),
    testTitle: testInfo.title,
    testResult: 'failed',
    locale,
    fixture,
    viewport: geometry.viewport,
    failures: issues,
    geometry: {
      segmentRects: geometry.segmentRects,
      controlRects: geometry.controlRects,
      overlaps: geometry.overlapDetails,
      outsideHeader: geometry.outsideHeader,
      outsideActions: geometry.outsideActions,
      unhitTargets: geometry.unhitTargets,
      missingCoreControls: geometry.missingCoreControls,
      saveState: geometry.saveState,
      saveLive: geometry.saveLive,
      saveText: geometry.saveText,
    },
    screenshots: {
      pagePath: path.relative(process.cwd(), pagePath),
      pageSha256: createHash('sha256').update(pagePng).digest('hex'),
      headerPath: path.relative(process.cwd(), headerPath),
      headerSha256: createHash('sha256').update(headerPng).digest('hex'),
    },
  };
  await writeFile(geometryPath, JSON.stringify(metadata, null, 2) + '\n');
  await testInfo.attach(base + '-page.png', { path: pagePath, contentType: 'image/png' });
  await testInfo.attach(base + '-header.png', { path: headerPath, contentType: 'image/png' });
  await testInfo.attach(base + '-geometry.json', {
    path: geometryPath,
    contentType: 'application/json',
  });
};

const captureScreenshot = async (
  page: import('@playwright/test').Page,
  label: string,
  viewport: { width: number; height: number },
) => {
  const dismissFeedback = page.locator(
    'button[aria-label="Dismiss notification"], button[aria-label="关闭提示"]',
  );
  if ((await dismissFeedback.count()) > 0) await dismissFeedback.first().click();
  await mkdir(screenshotDirectory, { recursive: true });
  await page.screenshot({
    path: path.join(screenshotDirectory, `${label}-${viewport.width}x${viewport.height}.png`),
    fullPage: false,
  });
};

const captureD2S1Screenshot = async (options: {
  page: import('@playwright/test').Page;
  browser: import('@playwright/test').Browser;
  label: string;
  viewport: { width: number; height: number };
  fixture: string;
  locale: 'en' | 'zh-CN';
  scrollContainer: string;
}) => {
  const { page, browser, label, viewport, fixture, locale, scrollContainer } = options;
  await mkdir(d2S1ScreenshotDirectory, { recursive: true });
  const screenshotPath = path.join(
    d2S1ScreenshotDirectory,
    `${label}-${viewport.width}x${viewport.height}.png`,
  );
  await page.screenshot({
    path: screenshotPath,
    fullPage: false,
  });
  const screenshot = await readFile(screenshotPath);
  const [viewportMetrics, scrollMetrics] = await Promise.all([
    page.evaluate(() => ({
      width: window.innerWidth,
      height: window.innerHeight,
      devicePixelRatio: window.devicePixelRatio,
    })),
    page.locator(scrollContainer).evaluate((element) => ({
      scrollTop: element.scrollTop,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
      scrollLeft: element.scrollLeft,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    })),
  ]);
  const metadata = {
    testedGitSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    testedTreeSha: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim(),
    dirtyStatus: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
    execution: getExecutionIdentity(),
    attempt: getExecutionIdentity().attempt,
    nodeVersion: process.version,
    browserName: browser.browserType().name(),
    browserVersion: browser.version(),
    viewport: viewportMetrics,
    fixture,
    locale,
    scrollContainer,
    scrollPosition: { top: scrollMetrics.scrollTop, left: scrollMetrics.scrollLeft },
    scrollMetrics,
    screenshotPath: path.relative(process.cwd(), screenshotPath),
    screenshotSha256: createHash('sha256').update(screenshot).digest('hex'),
  };
  await writeFile(
    path.join(d2S1ScreenshotDirectory, `${label}-${viewport.width}x${viewport.height}.json`),
    `${JSON.stringify(metadata, null, 2)}\n`,
  );
};

const createD2S1MatrixResume = (fixture: 'standard' | 'long'): ResumeData => {
  const isLong = fixture === 'long';
  const resume = createEmptyResume();
  resume.personal.fullName =
    fixture === 'standard' ? 'D2 Standard Synthetic Candidate' : 'D2 Long Synthetic Candidate';
  resume.personal.title = 'Product Designer / 产品设计师';
  resume.personal.email = 'd2-synthetic@example.invalid';
  resume.personal.phone = '+1 555 0100';
  resume.personal.location = 'Shanghai / 上海';
  resume.personal.summary = isLong
    ? 'Fictional long-form profile with bilingual content. Led accessible design systems, cross-platform product research, and measurable workflow improvements across distributed teams. This paragraph intentionally includes mixed English and 中文内容 to exercise line wrapping, punctuation, and text boundaries in the live resume preview. '.repeat(
        2,
      )
    : 'Fictional product designer focused on accessible systems, practical research, and bilingual experiences. 中英文混排内容用于验证文本换行与预览边界。';
  resume.experience = Array.from({ length: isLong ? 10 : 4 }, (_, index) => ({
    id: `${fixture}-experience-${index + 1}`,
    company: `Synthetic Studio ${index + 1}`,
    role: index % 2 === 0 ? 'Senior Product Designer' : 'Product Design Lead',
    location: index % 2 === 0 ? 'Shanghai / 上海' : 'Remote · North America',
    startDate: `${2015 + index}-01`,
    endDate: index === 0 ? 'Present' : `${2018 + index}-12`,
    highlights: Array.from(
      { length: isLong ? 4 : 3 },
      (_, highlightIndex) =>
        `Fictional achievement ${index + 1}.${highlightIndex + 1}: improved a measurable product workflow, documented accessibility decisions, and shipped localized interface patterns for multiple teams. 包含中英文混排。`,
    ),
  }));
  resume.education = Array.from({ length: isLong ? 4 : 2 }, (_, index) => ({
    id: `${fixture}-education-${index + 1}`,
    school: `Synthetic University ${index + 1}`,
    degree: index % 2 === 0 ? 'M.Des. Interaction Design' : 'B.A. Visual Communication',
    startDate: `${2008 + index}-09`,
    endDate: `${2012 + index}-06`,
    details:
      'Fictional coursework in research, typography, inclusive systems, and prototyping. 课程项目均为虚构。',
  }));
  resume.projects = Array.from({ length: isLong ? 5 : 2 }, (_, index) => ({
    id: `${fixture}-project-${index + 1}`,
    name: `Synthetic Project ${index + 1}`,
    role: 'Design systems and research',
    summary:
      'Fictional project summary with enough text to exercise line wrapping in a real resume preview. 项目说明使用虚构数据。',
    link: `https://example.invalid/project-${index + 1}`,
    highlights: [
      'Mapped user needs to accessible interaction patterns and verified the handoff with fictional teams.',
      'Recorded bilingual decisions and implementation notes for the synthetic case study.',
    ],
  }));
  resume.skills = Array.from({ length: isLong ? 6 : 3 }, (_, index) => ({
    id: `${fixture}-skill-${index + 1}`,
    title: `Practice ${index + 1}`,
    items: ['Research synthesis', 'Accessible UI systems', '中文内容设计', 'Prototyping'],
  }));
  resume.languages = [
    { id: `${fixture}-language-en`, name: 'English', level: 'Fluent' },
    { id: `${fixture}-language-zh`, name: '中文', level: 'Native' },
  ];
  resume.awards = Array.from({ length: isLong ? 3 : 1 }, (_, index) => ({
    id: `${fixture}-award-${index + 1}`,
    name: `Synthetic Design Award ${index + 1}`,
    issuer: 'Fictional Design Association',
    year: `${2020 + index}`,
  }));
  return resume;
};

const captureD2S1MatrixState = async (options: {
  page: import('@playwright/test').Page;
  browser: import('@playwright/test').Browser;
  fixture: 'standard' | 'long';
  viewportName: 'desktop' | 'mobile';
  viewport: { width: number; height: number };
  scrollStage: 'top' | 'middle' | 'bottom';
}) => {
  const { page, browser, fixture, viewportName, viewport, scrollStage } = options;
  const center = page.locator('.pc-template-center');
  const initialMetrics = await center.evaluate((element) => ({
    scrollTop: element.scrollTop,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
  }));
  const maxScroll = initialMetrics.scrollHeight - initialMetrics.clientHeight;
  expect(
    maxScroll,
    `${fixture}/${viewportName} must have a real internal scroll range for top/middle/bottom evidence`,
  ).toBeGreaterThan(200);
  const targetScrollTop =
    scrollStage === 'top' ? 0 : scrollStage === 'middle' ? Math.round(maxScroll / 2) : maxScroll;
  await center.evaluate((element, scrollTop) => {
    element.scrollTop = scrollTop;
  }, targetScrollTop);
  await expect.poll(() => center.evaluate((element) => element.scrollTop)).toBe(targetScrollTop);
  const scrollMetrics = await center.evaluate((element) => ({
    scrollTop: element.scrollTop,
    scrollHeight: element.scrollHeight,
    clientHeight: element.clientHeight,
    scrollWidth: element.scrollWidth,
    clientWidth: element.clientWidth,
    documentScrollWidth: document.documentElement.scrollWidth,
    documentClientWidth: document.documentElement.clientWidth,
  }));
  const actualMaxScroll = scrollMetrics.scrollHeight - scrollMetrics.clientHeight;
  expect(scrollMetrics.scrollWidth - scrollMetrics.clientWidth).toBeLessThanOrEqual(0);
  expect(scrollMetrics.documentScrollWidth - scrollMetrics.documentClientWidth).toBeLessThanOrEqual(
    0,
  );
  if (scrollStage === 'middle') {
    expect(scrollMetrics.scrollTop).toBeGreaterThan(0);
    expect(scrollMetrics.scrollTop).toBeLessThan(actualMaxScroll);
  } else if (scrollStage === 'bottom') {
    expect(scrollMetrics.scrollTop).toBeGreaterThanOrEqual(actualMaxScroll - 1);
  } else {
    expect(scrollMetrics.scrollTop).toBe(0);
  }

  await mkdir(d2S1MatrixDirectory, { recursive: true });
  const fileBase = `${fixture}-${viewportName}-${scrollStage}-${viewport.width}x${viewport.height}`;
  const screenshotPath = path.join(d2S1MatrixDirectory, `${fileBase}.png`);
  await page.screenshot({ path: screenshotPath, fullPage: false });
  const screenshot = await readFile(screenshotPath);
  const viewportMetrics = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
  }));
  const metadata = {
    testedGitSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
    testedTreeSha: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], { encoding: 'utf8' }).trim(),
    dirtyStatus: execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim(),
    execution: getExecutionIdentity(),
    attempt: getExecutionIdentity().attempt,
    nodeVersion: process.version,
    browserName: browser.browserType().name(),
    browserVersion: browser.version(),
    viewport: viewportMetrics,
    fixture,
    locale: 'en',
    scrollContainer: '.pc-template-center',
    scrollStage,
    scrollMetrics,
    screenshotPath: path.relative(process.cwd(), screenshotPath),
    screenshotSha256: createHash('sha256').update(screenshot).digest('hex'),
  };
  await writeFile(
    path.join(d2S1MatrixDirectory, `${fileBase}.json`),
    `${JSON.stringify(metadata, null, 2)}\n`,
  );
};

if (pcStudioEnabled) {
  test('desktop header geometry stays disjoint and controls remain reachable in both locales', async ({
    page,
    browser,
  }, testInfo) => {
    const discreteViewports = [
      { width: 1024, height: 768 },
      { width: 1199, height: 800 },
      { width: 1200, height: 800 },
      { width: 1280, height: 800 },
      { width: 1366, height: 768 },
      { width: 1399, height: 800 },
      { width: 1400, height: 800 },
      { width: 1401, height: 800 },
      { width: 1440, height: 900 },
      { width: 1479, height: 900 },
      { width: 1480, height: 900 },
      { width: 1920, height: 1080 },
    ];
    const continuousWidths: number[] = [];
    for (let width = 1200; width <= 1920; width += 20) continuousWidths.push(width);
    const viewportByWidth = new Map(
      discreteViewports.map((viewport) => [viewport.width, viewport]),
    );
    const widths = [
      ...new Set([
        ...discreteViewports.map((viewport) => viewport.width),
        ...continuousWidths,
        1201,
        1481,
      ]),
    ].sort((first, second) => first - second);
    const viewports = widths.map((width) => viewportByWidth.get(width) ?? { width, height: 900 });
    const rows: Array<{
      locale: 'en' | 'zh-CN';
      fixture: string;
      viewport: HeaderViewport;
      geometry: HeaderGeometry;
      issues: string[];
    }> = [];
    const failures: HeaderFailureRecord[] = [];
    const captureFailures: Array<{ locale: string; viewport: HeaderViewport; error: string }> = [];
    const capturedLocales = new Set<string>();

    for (const locale of ['en', 'zh-CN'] as const) {
      const localePage = await page.context().newPage();
      let currentViewport = viewports[0]!;
      try {
        await installFixture(localePage, { locale });
        await localePage.setViewportSize(currentViewport);
        await openStudio(localePage);

        for (const viewport of viewports) {
          currentViewport = viewport;
          await localePage.setViewportSize(viewport);
          const geometry = await measureHeaderGeometry(localePage);
          const issues = inspectHeaderGeometry(geometry, viewport, locale);
          rows.push({ locale, fixture: 'standard', viewport, geometry, issues });
          if (issues.length === 0) continue;

          failures.push({ locale, fixture: 'standard', viewport, geometry, issues });
          if (capturedLocales.has(locale)) continue;
          capturedLocales.add(locale);
          try {
            await attachHeaderFailureEvidence({
              page: localePage,
              browser,
              testInfo,
              locale,
              fixture: 'standard',
              viewport,
              geometry,
              issues,
            });
          } catch (error) {
            captureFailures.push({ locale, viewport, error: String(error) });
          }
        }

        const actionNames =
          locale === 'en'
            ? ['Template Center', 'AI Assistant', 'Preview', 'Back to editor']
            : ['模板中心', 'AI 助手', '预览', '返回编辑器'];
        for (const name of actionNames) {
          await expect(localePage.getByRole('button', { name, exact: true })).toBeVisible();
        }

        const templateButton = localePage.getByRole('button', {
          name: actionNames[0]!,
          exact: true,
        });
        const aiButton = localePage.getByRole('button', { name: actionNames[1]!, exact: true });
        const previewButton = localePage.getByRole('button', {
          name: actionNames[2]!,
          exact: true,
        });
        const exportButton = localePage.locator('.pc-export-menu summary');
        const dataButton = localePage.locator('.pc-data-menu summary');
        const localeButton = localePage.getByTestId('pc-locale-toggle');
        const themeButton = localePage.locator('.pc-theme-toggle');
        const exitButton = localePage.getByRole('button', { name: actionNames[3]!, exact: true });
        const keyboardOrder = [
          templateButton,
          aiButton,
          previewButton,
          exportButton,
          dataButton,
          localeButton,
          themeButton,
          exitButton,
        ];

        await templateButton.focus();
        for (const [index, control] of keyboardOrder.entries()) {
          if (index > 0) await localePage.keyboard.press('Tab');
          await expect(control, locale + ' header Tab order item ' + (index + 1)).toBeFocused();
        }
      } catch (error) {
        if (!capturedLocales.has(locale)) {
          try {
            const geometry = await measureHeaderGeometry(localePage);
            const issues = ['test error: ' + String(error)];
            await attachHeaderFailureEvidence({
              page: localePage,
              browser,
              testInfo,
              locale,
              fixture: 'standard',
              viewport: currentViewport,
              geometry,
              issues,
            });
            capturedLocales.add(locale);
          } catch (captureError) {
            captureFailures.push({
              locale,
              viewport: currentViewport,
              error: String(captureError),
            });
          }
        }
        throw error;
      } finally {
        await localePage.close();
      }
    }

    const execution = getExecutionIdentity();
    const scanPath = testInfo.outputPath('header-responsive-scan.json');
    await mkdir(path.dirname(scanPath), { recursive: true });
    await writeFile(
      scanPath,
      JSON.stringify(
        {
          testedGitSha: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(),
          testedTreeSha: execFileSync('git', ['rev-parse', 'HEAD^{tree}'], {
            encoding: 'utf8',
          }).trim(),
          execution,
          attempt: execution.attempt,
          nodeVersion: process.version,
          browserName: browser.browserType().name(),
          browserVersion: browser.version(),
          localeCount: 2,
          continuousWidthCountPerLocale: continuousWidths.length,
          testedWidthCountPerLocale: viewports.length,
          testedStateCount: rows.length,
          viewports,
          failures: failures.map(({ locale, fixture, viewport, issues, geometry }) => ({
            locale,
            fixture,
            viewport,
            issues,
            geometry,
          })),
          failureEvidenceCaptureFailures: captureFailures,
        },
        null,
        2,
      ) + '\n',
    );
    await testInfo.attach('header-responsive-scan.json', {
      path: scanPath,
      contentType: 'application/json',
    });
    expect(viewports.length, 'unique responsive width count').toBe(45);
    expect(rows.length, 'bilingual responsive state count').toBe(90);
    expect(
      failures.map(({ locale, fixture, viewport, issues }) => ({
        locale,
        fixture,
        viewport,
        issues,
      })),
      'responsive header geometry failures',
    ).toEqual([]);
    expect(captureFailures, 'header failure evidence capture failures').toEqual([]);
  });

  test('desktop header remains stable with long resume and template names in both locales', async ({
    page,
    browser,
  }, testInfo) => {
    const fillName = (value: string, length: number) =>
      value.repeat(Math.ceil(length / value.length)).slice(0, length);
    const pressureFixtures = [
      {
        id: 'english-long',
        resumeName:
          'Senior Product Designer ' + 'with an intentionally long candidate name '.repeat(4),
        templateName: fillName(
          'Custom Portfolio Template for International Product Designers ',
          MAX_TEMPLATE_NAME_LENGTH,
        ),
      },
      {
        id: 'chinese-long',
        resumeName: '资深产品设计师'.repeat(12),
        templateName: fillName('高级作品集模板·国际产品设计师', MAX_TEMPLATE_NAME_LENGTH),
      },
      {
        id: 'continuous-string',
        resumeName: 'Candidate' + 'W'.repeat(500),
        templateName: 'T'.repeat(MAX_TEMPLATE_NAME_LENGTH),
      },
    ] as const;
    const viewports = [
      { width: 1200, height: 800 },
      { width: 1400, height: 800 },
      { width: 1480, height: 900 },
      { width: 1920, height: 1080 },
    ];
    const failures: HeaderFailureRecord[] = [];
    const captureFailures: Array<{ locale: string; viewport: HeaderViewport; error: string }> = [];

    for (const locale of ['en', 'zh-CN'] as const) {
      for (const fixture of pressureFixtures) {
        expect(fixture.resumeName.length).toBeLessThanOrEqual(MAX_RESUME_TEXT_LENGTH);
        expect(fixture.templateName.length).toBe(MAX_TEMPLATE_NAME_LENGTH);
        const resume = createEmptyResume();
        resume.personal.fullName = fixture.resumeName;
        const longTemplate = {
          ...fictionalCustomTemplate,
          id: `pc-d4-d2-s1-header-pressure-${fixture.id}-${locale}`,
          name: fixture.templateName,
        };
        const localePage = await page.context().newPage();
        let currentViewport = viewports[0]!;
        let evidenceCaptured = false;
        try {
          await installFixture(localePage, {
            locale,
            resume,
            templateId: longTemplate.id,
            customTemplates: [longTemplate],
            fixtureIdentity: `header-pressure-${fixture.id}-${locale}`,
          });
          await localePage.setViewportSize(currentViewport);
          await openStudio(localePage);
          await expect(localePage.locator('.pc-resume-context')).toContainText(longTemplate.name);
          await expect(localePage.locator('.pc-resume-context')).toContainText(fixture.resumeName);
          const truncationStyles = await localePage
            .locator('.pc-resume-context > span, .pc-resume-context > strong')
            .evaluateAll((elements) =>
              elements.map((element) => {
                const style = getComputedStyle(element);
                return {
                  overflow: style.overflow,
                  textOverflow: style.textOverflow,
                  whiteSpace: style.whiteSpace,
                };
              }),
            );
          expect(truncationStyles).toHaveLength(2);
          expect(
            truncationStyles.every(
              (style) =>
                style.overflow === 'hidden' &&
                style.textOverflow === 'ellipsis' &&
                style.whiteSpace === 'nowrap',
            ),
          ).toBe(true);

          for (const viewport of viewports) {
            currentViewport = viewport;
            await localePage.setViewportSize(viewport);
            const geometry = await measureHeaderGeometry(localePage);
            const issues = inspectHeaderGeometry(geometry, viewport, locale);
            if (issues.length === 0) continue;
            failures.push({ locale, fixture: fixture.id, viewport, geometry, issues });
            if (evidenceCaptured) continue;
            evidenceCaptured = true;
            try {
              await attachHeaderFailureEvidence({
                page: localePage,
                browser,
                testInfo,
                locale,
                fixture: fixture.id,
                viewport,
                geometry,
                issues,
              });
            } catch (error) {
              captureFailures.push({ locale, viewport, error: String(error) });
            }
          }

          await localePage.setViewportSize(viewports[0]!);
          const actionNames =
            locale === 'en'
              ? ['Template Center', 'AI Assistant', 'Preview', 'Back to editor']
              : ['模板中心', 'AI 助手', '预览', '返回编辑器'];
          for (const name of actionNames) {
            await expect(localePage.getByRole('button', { name, exact: true })).toBeVisible();
          }
        } catch (error) {
          if (!evidenceCaptured) {
            try {
              const geometry = await measureHeaderGeometry(localePage);
              await attachHeaderFailureEvidence({
                page: localePage,
                browser,
                testInfo,
                locale,
                fixture: fixture.id,
                viewport: currentViewport,
                geometry,
                issues: ['test error: ' + String(error)],
              });
              evidenceCaptured = true;
            } catch (captureError) {
              captureFailures.push({
                locale,
                viewport: currentViewport,
                error: String(captureError),
              });
            }
          }
          throw error;
        } finally {
          await localePage.close();
        }
      }
    }

    expect(
      failures.map(({ locale, fixture, viewport, issues }) => ({
        locale,
        fixture,
        viewport,
        issues,
      })),
      'long-name header geometry failures',
    ).toEqual([]);
    expect(captureFailures, 'long-name failure evidence capture failures').toEqual([]);
  });

  test('mobile header, Export, and return path remain reachable in both locales @d2-s1', async ({
    page,
    browser,
  }) => {
    for (const locale of ['en', 'zh-CN'] as const) {
      const mobilePage = await page.context().newPage();
      try {
        await installFixture(mobilePage, { locale });
        await mobilePage.setViewportSize({ width: 390, height: 844 });
        await openStudio(mobilePage);
        await captureD2S1Screenshot({
          page: mobilePage,
          browser,
          label: `mobile-header-${locale}`,
          viewport: { width: 390, height: 844 },
          fixture: 'fictional-header',
          locale,
          scrollContainer: '.pc-header-actions',
        });

        const headerMetrics = await mobilePage.evaluate(() => {
          const header = document.querySelector<HTMLElement>('.pc-studio-header');
          const actions = document.querySelector<HTMLElement>('.pc-header-actions');
          if (!header || !actions) throw new Error('PC Studio mobile header is missing.');
          return {
            viewport: { width: window.innerWidth, height: window.innerHeight },
            documentOverflow: document.documentElement.scrollWidth - window.innerWidth,
            actionsOverflow: getComputedStyle(actions).overflowX,
            actionsScrollWidth: actions.scrollWidth,
            actionsClientWidth: actions.clientWidth,
            actionsScrollLeft: actions.scrollLeft,
            headerBounds: header.getBoundingClientRect().toJSON(),
          };
        });
        expect(headerMetrics.viewport).toEqual({ width: 390, height: 844 });
        expect(headerMetrics.documentOverflow).toBeLessThanOrEqual(0);
        expect(headerMetrics.actionsOverflow).toMatch(/^(auto|scroll)$/u);
        expect(headerMetrics.actionsScrollWidth).toBeGreaterThanOrEqual(
          headerMetrics.actionsClientWidth,
        );

        const exportSummary = mobilePage.locator('.pc-export-menu summary');
        await exportSummary.scrollIntoViewIfNeeded();
        const exportBounds = await exportSummary.boundingBox();
        const actionsBounds = await mobilePage.locator('.pc-header-actions').boundingBox();
        const actionScrollLeft = await mobilePage
          .locator('.pc-header-actions')
          .evaluate((element) => element.scrollLeft);
        expect(exportBounds).not.toBeNull();
        expect(actionsBounds).not.toBeNull();
        expect(actionScrollLeft).toBeGreaterThanOrEqual(0);
        expect(exportBounds!.x).toBeGreaterThanOrEqual(actionsBounds!.x - 1);
        expect(exportBounds!.x + exportBounds!.width).toBeLessThanOrEqual(
          actionsBounds!.x + actionsBounds!.width + 1,
        );
        expect(exportBounds!.x).toBeGreaterThanOrEqual(0);
        expect(exportBounds!.x + exportBounds!.width).toBeLessThanOrEqual(390);
        await exportSummary.focus();
        await expect(exportSummary).toBeFocused();
        await mobilePage.keyboard.press('Enter');
        const exportOptions = mobilePage.locator('.pc-export-options');
        await expect(exportOptions).toBeVisible();
        const exportNames =
          locale === 'en'
            ? ['JSON', 'Export Workspace', 'Export Markdown', 'Print / PDF']
            : ['JSON', '导出工作区', '导出 Markdown', '打印 / PDF'];
        await expect(exportOptions.getByRole('menuitem')).toHaveCount(exportNames.length);
        for (const name of exportNames) {
          const item = exportOptions.getByRole('menuitem', { name, exact: true });
          await expect(item).toHaveCount(1);
          await expect(item).toBeVisible();
        }
        const menuBounds = await exportOptions.boundingBox();
        expect(menuBounds).not.toBeNull();
        expect(menuBounds!.x).toBeGreaterThanOrEqual(0);
        expect(menuBounds!.x + menuBounds!.width).toBeLessThanOrEqual(390);
        expect(menuBounds!.y).toBeGreaterThanOrEqual(0);
        expect(menuBounds!.y + menuBounds!.height).toBeLessThanOrEqual(844);
        for (const name of exportNames) {
          await mobilePage.keyboard.press('Tab');
          await expect(exportOptions.getByRole('menuitem', { name, exact: true })).toBeFocused();
        }
        await mobilePage.keyboard.press('Escape');
        await expect(exportOptions).toBeHidden();
        await expect(exportSummary).toBeFocused();

        // Verify mobile Data menu dropdown renders unclipped inside viewport bounds (FINDING-H2)
        const dataSummary = mobilePage.locator('.pc-data-menu summary');
        await dataSummary.scrollIntoViewIfNeeded();
        await dataSummary.focus();
        await expect(dataSummary).toBeFocused();
        await mobilePage.keyboard.press('Enter');
        const dataOptions = mobilePage.locator('.pc-data-options');
        await expect(dataOptions).toBeVisible();
        const dataBounds = await dataOptions.boundingBox();
        expect(dataBounds).not.toBeNull();
        expect(dataBounds!.x).toBeGreaterThanOrEqual(0);
        expect(dataBounds!.x + dataBounds!.width).toBeLessThanOrEqual(390);
        expect(dataBounds!.y).toBeGreaterThanOrEqual(0);
        expect(dataBounds!.y + dataBounds!.height).toBeLessThanOrEqual(844);
        await expect(dataOptions.getByRole('menuitem')).toHaveCount(4);
        await mobilePage.keyboard.press('Escape');
        await expect(dataOptions).toBeHidden();
        await expect(dataSummary).toBeFocused();

        // Verify real mobile download execution (FINDING-M1)
        await exportSummary.scrollIntoViewIfNeeded();
        await exportSummary.click();
        await expect(exportOptions).toBeVisible();
        const [mobileDownload] = await Promise.all([
          mobilePage.waitForEvent('download'),
          exportOptions.getByRole('menuitem', { name: exportNames[0]!, exact: true }).click(),
        ]);
        expect(mobileDownload.suggestedFilename()).toMatch(/\.resume\.json$/u);

        const templateCenterName = locale === 'en' ? 'Template Center' : '模板中心';
        const templateCenterTrigger = mobilePage.getByRole('button', {
          name: templateCenterName,
          exact: true,
        });
        await templateCenterTrigger.scrollIntoViewIfNeeded();
        await templateCenterTrigger.focus();
        await mobilePage.keyboard.press('Enter');
        const backName = locale === 'en' ? 'Back to Workspace' : '返回工作区';
        const backButton = mobilePage.getByRole('button', { name: backName, exact: true });
        await expect(backButton).toBeVisible();
        const backBounds = await backButton.boundingBox();
        expect(backBounds).not.toBeNull();
        expect(backBounds!.x).toBeGreaterThanOrEqual(0);
        expect(backBounds!.x + backBounds!.width).toBeLessThanOrEqual(390);
        await backButton.focus();
        await mobilePage.keyboard.press('Enter');
        await expect(mobilePage.getByTestId('pc-studio')).toBeVisible();
        await expect(templateCenterTrigger).toBeFocused();
      } finally {
        await mobilePage.close();
      }
    }
  });

  test('Gallery browsing preserves persisted resume, sections, templateId and custom templates', async ({
    page,
  }) => {
    await installFixture(page);
    await page.setViewportSize({ width: 1440, height: 900 });
    await openStudio(page);

    const before = await readPersistedWorkspace(page);
    const canonicalBefore = await exportCanonicalWorkspace(page);
    const fixtureDirectory = path.resolve('artifacts/pc-d4-d1/fixtures');
    await mkdir(fixtureDirectory, { recursive: true });
    await writeFile(
      path.join(fixtureDirectory, 'fictional-review-workspace.json'),
      `${JSON.stringify(canonicalBefore, null, 2)}\n`,
    );

    const monitorProbeKey = '__pcD4StorageMonitorProbe';
    await page.evaluate((key) => localStorage.setItem(key, 'monitor-probe'), monitorProbeKey);
    expect(await readStorageWriteLog(page)).toContain(monitorProbeKey);
    await page.evaluate((key) => localStorage.removeItem(key), monitorProbeKey);
    await clearStorageWriteLog(page);
    expect(await readStorageWriteLog(page)).toEqual([]);

    const headerTemplateButton = page.getByRole('button', { name: 'Template Center' });
    await headerTemplateButton.focus();
    await page.keyboard.press('Enter');
    const center = page.getByTestId('pc-template-center');
    await expect(center).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Template Gallery' })).toBeFocused();
    await expect(center.locator(`[data-template-id="${currentTemplateId}"]`)).toContainText(
      'Current',
    );
    await expect(center.locator(`[data-template-id="${customTemplateId}"]`)).toBeVisible();

    for (const viewport of [
      { width: 1920, height: 1080 },
      { width: 1440, height: 900 },
      { width: 1280, height: 800 },
      { width: 1024, height: 768 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(center).toBeVisible();
      const overflow = await page.evaluate(() => ({
        document: document.documentElement.scrollWidth - window.innerWidth,
        studio:
          (document.querySelector('.pc-studio') as HTMLElement).scrollWidth -
          (document.querySelector('.pc-studio') as HTMLElement).clientWidth,
        gallery:
          (document.querySelector('[data-testid="pc-template-center"]') as HTMLElement)
            .scrollWidth -
          (document.querySelector('[data-testid="pc-template-center"]') as HTMLElement).clientWidth,
      }));
      expect(
        overflow.document,
        `document overflow at ${viewport.width}x${viewport.height}`,
      ).toBeLessThanOrEqual(0);
      expect(
        overflow.studio,
        `Studio overflow at ${viewport.width}x${viewport.height}`,
      ).toBeLessThanOrEqual(0);
      expect(
        overflow.gallery,
        `Gallery overflow at ${viewport.width}x${viewport.height}`,
      ).toBeLessThanOrEqual(0);
      await captureScreenshot(page, 'gallery', viewport);
    }

    const search = page.getByTestId('pc-template-search');
    await search.fill('D1 fictional fixture search phrase');
    await expect(center.locator(`[data-template-id="${customTemplateId}"]`)).toBeVisible();
    await expect(center.locator(`[data-template-id="${currentTemplateId}"]`)).toHaveCount(0);
    await search.fill('no-matching-template-result');
    await expect(center.getByRole('status')).toContainText(/no templates|no results/i);
    await page.getByRole('button', { name: /clear search/i }).click();
    await expect(search).toHaveValue('');

    await page.getByRole('button', { name: /^Custom$/i }).click();
    const customCard = center.locator(`[data-template-id="${customTemplateId}"]`);
    await customCard.getByRole('button', { name: /view details/i }).click();
    await expect(center.getByRole('heading', { name: fictionalCustomTemplate.name })).toBeVisible();
    await expect(center).toContainText('D1 fictional fixture search phrase');
    await expect(center).toContainText(/illustrative thumbnail/i);
    const detailThumbnailViewport = center.locator('.pc-template-detail__thumbnail');
    const detailThumbnailLabel = center.locator('[data-testid="template-thumbnail"] > span').last();
    const [thumbnailViewportBox, thumbnailLabelBox] = await Promise.all([
      detailThumbnailViewport.boundingBox(),
      detailThumbnailLabel.boundingBox(),
    ]);
    expect(thumbnailViewportBox).not.toBeNull();
    expect(thumbnailLabelBox).not.toBeNull();
    expect(thumbnailLabelBox!.y + thumbnailLabelBox!.height).toBeLessThanOrEqual(
      thumbnailViewportBox!.y + thumbnailViewportBox!.height + 1,
    );
    await captureScreenshot(page, 'details', { width: 1024, height: 768 });
    await center.getByRole('button', { name: /back to gallery/i }).click();
    await expect(customCard.getByRole('button', { name: /view details/i })).toBeFocused();

    await page.getByRole('button', { name: /^Built-in$/i }).click();
    await expect(center.locator(`[data-template-id="${currentTemplateId}"]`)).toBeVisible();
    await center.getByRole('button', { name: /back to workspace/i }).click();
    await expect(page.getByTestId('pc-editor-stage')).toBeVisible();
    await expect(headerTemplateButton).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(center).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Template Gallery' })).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('button', { name: /manage templates/i })).toBeFocused();

    const keyboardDetailButton = center.getByRole('button', { name: /view details/i }).first();
    await keyboardDetailButton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Template Details' })).toBeFocused();
    const keyboardBackToGallery = center.getByRole('button', { name: /back to gallery/i });
    await keyboardBackToGallery.focus();
    await page.keyboard.press('Space');
    await expect(keyboardDetailButton).toBeFocused();

    await page.getByRole('button', { name: /back to workspace/i }).focus();
    await page.keyboard.press('Enter');
    await expect(headerTemplateButton).toBeFocused();

    const after = await readPersistedWorkspace(page);
    expect(after.resume?.state.resume).toEqual(before.resume?.state.resume);
    expect(after.resume?.state.activeSections).toEqual(before.resume?.state.activeSections);
    expect(after.ui?.state.templateId).toBe(before.ui?.state.templateId);
    expect(after.ui?.state.customTemplates).toEqual(before.ui?.state.customTemplates);
    const writes = await readStorageWriteLog(page);
    expect(writes).not.toContain(RESUME_STORE_PERSIST_KEY);
    expect(writes).not.toContain(UI_STORE_PERSIST_KEY);

    const canonicalAfter = await exportCanonicalWorkspace(page);
    expect(canonicalAfter.resume).toEqual(canonicalBefore.resume);
    expect(canonicalAfter.activeSections).toEqual(canonicalBefore.activeSections);
    expect(canonicalAfter.templateId).toBe(canonicalBefore.templateId);
    expect(canonicalAfter.customTemplates).toEqual(canonicalBefore.customTemplates);
  });

  test('read-only live preview uses canonical resume data and preserves stores and persistence @d2-s1', async ({
    page,
    browser,
  }, testInfo) => {
    const canonicalResume = createEmptyResume();
    canonicalResume.personal.fullName = 'D2-S1 Live Candidate';
    canonicalResume.personal.summary = 'Canonical resume summary for a real live preview.';
    canonicalResume.experience = [
      {
        id: 'd2-s1-canonical-role',
        company: 'Canonical Resume Labs',
        role: 'Product Engineer',
        startDate: '2022',
        endDate: 'Present',
        highlights: ['This experience belongs to the current resume.'],
      },
    ];

    const sample = createEmptyResume();
    sample.personal.fullName = 'Template Sample Must Not Appear';
    sample.personal.summary = 'This sample snapshot must never be used in preview.';
    const primaryCustomId = 'pc-d4-d2-s1-primary-custom';
    const customDuplicate = {
      ...fictionalCustomTemplate,
      id: primaryCustomId,
      name: 'Custom Duplicate Candidate',
      description: 'A custom fixture for read-only live preview checks.',
      previewStyle: 'creative',
      sample,
    } satisfies ResumeTemplate;
    const alternateCustom = {
      ...fictionalCustomTemplate,
      id: 'pc-d4-d2-s1-alternate-custom',
      name: 'Alternate Custom Candidate',
      description: 'A second custom candidate for switching checks.',
      previewStyle: 'classic',
      sample,
    } satisfies ResumeTemplate;

    await installFixture(page, {
      templateId: currentTemplateId,
      customTemplates: [customDuplicate, alternateCustom],
      resume: canonicalResume,
      activeSections: ['experience'],
      fixtureIdentity: 'd2-s1-canonical-live-preview-fixture',
    });
    await page.setViewportSize({ width: 390, height: 844 });
    await openStudio(page);

    const monitorProbeKey = '__pcD4D2S1StorageMonitorProbe';
    await page.evaluate((key) => localStorage.setItem(key, 'monitor-probe'), monitorProbeKey);
    expect(await readStorageWriteLog(page)).toContain(monitorProbeKey);
    await page.evaluate((key) => localStorage.removeItem(key), monitorProbeKey);
    const allProbeOperations = await readStorageOperationLog(page);
    const probeOperations = allProbeOperations.filter(
      (operation) => operation.key === monitorProbeKey,
    );
    expect(probeOperations.map((operation) => operation.method)).toEqual(['setItem', 'removeItem']);
    expect(
      probeOperations.every(
        (operation) => operation.workspaceIdentity === 'd2-s1-canonical-live-preview-fixture',
      ),
    ).toBe(true);
    await setStorageTracePhase(page, 'READ_ONLY_BROWSING');

    const mobileBefore = await readPersistedWorkspace(page);
    const mobileRuntimeBefore = await readRuntimeStoreSnapshot(page);
    const mobileStorageBefore = await readLocalStorageSnapshot(page);
    await page.getByRole('button', { name: 'Template Center' }).click();
    const mobileCenter = page.getByTestId('pc-template-center');
    await expect(mobileCenter).toBeVisible();
    await mobileCenter.getByRole('button', { name: 'Custom', exact: true }).click();
    const mobileDuplicateCard = mobileCenter.locator(
      `[data-template-source="custom"][data-template-id="${primaryCustomId}"]`,
    );
    await mobileDuplicateCard.getByRole('button', { name: 'View Details' }).click();
    await mobileCenter.getByRole('button', { name: 'Live Preview' }).click();
    const mobileLivePreview = page.getByTestId('pc-template-live-preview');
    await expect(mobileLivePreview).toBeVisible();
    await expect(mobileLivePreview).toContainText('D2-S1 Live Candidate');
    await expect(mobileLivePreview).not.toContainText('Template Sample Must Not Appear');
    const previewOverflow = await page.evaluate(() => {
      const paper = document.querySelector<HTMLElement>('.pc-template-live-preview__paper');
      if (!paper) throw new Error('The live preview paper is missing.');
      return {
        document: document.documentElement.scrollWidth - window.innerWidth,
        paper: paper.scrollWidth - paper.clientWidth,
        paperWidth: paper.getBoundingClientRect().width,
      };
    });
    expect(previewOverflow.document).toBeLessThanOrEqual(0);
    expect(previewOverflow.paper).toBeLessThanOrEqual(0);
    expect(previewOverflow.paperWidth).toBeLessThanOrEqual(390);
    await captureD2S1Screenshot({
      page,
      browser,
      label: 'custom-live-preview-mobile',
      viewport: { width: 390, height: 844 },
      fixture: 'canonical-d2-s1',
      locale: 'en',
      scrollContainer: '.pc-template-center',
    });
    await page.getByRole('button', { name: 'Back to Workspace' }).click();
    await expect(page.getByTestId('pc-template-center')).toHaveCount(0);
    const mobileAfter = await readPersistedWorkspace(page);
    expect(mobileAfter).toEqual(mobileBefore);
    expect(await readRuntimeStoreSnapshot(page)).toEqual(mobileRuntimeBefore);
    expect(await readLocalStorageSnapshot(page)).toEqual(mobileStorageBefore);
    const allMobileStorageOperations = await readStorageOperationLog(page);
    const mobileStorageOperations = allMobileStorageOperations.filter(
      (operation) => operation.phase === 'READ_ONLY_BROWSING',
    );
    expect(mobileStorageOperations).not.toContainEqual({ method: 'clear', key: null });
    expect(
      mobileStorageOperations.filter((operation) =>
        [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY].includes(operation.key ?? ''),
      ),
    ).toEqual([]);

    await setStorageTracePhase(page, 'AUTHORIZED_UI_STATE_CHANGE');
    await page.setViewportSize({ width: 1440, height: 900 });
    await expect(page.getByTestId('pc-studio')).toBeVisible();
    await expect(page.getByTestId('pc-save-status')).toHaveAttribute(
      'data-save-state',
      /^(ready|saved)$/u,
    );
    const allBreakpointOperations = await readStorageOperationLog(page);
    const breakpointOperations = allBreakpointOperations.filter(
      (operation) => operation.phase === 'AUTHORIZED_UI_STATE_CHANGE',
    );
    const breakpointStoreOperations = breakpointOperations.filter((operation) =>
      [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY].includes(operation.key ?? ''),
    );
    expect(breakpointStoreOperations).toEqual([]);
    expect(await readRuntimeStoreSnapshot(page)).toEqual(mobileRuntimeBefore);
    expect(await readLocalStorageSnapshot(page)).toEqual(mobileStorageBefore);
    await setStorageTracePhase(page, 'READ_ONLY_BROWSING');
    const before = await readPersistedWorkspace(page);
    expect(before).toEqual(mobileBefore);
    const runtimeBefore = await readRuntimeStoreSnapshot(page);
    const storageSnapshotBefore = await readLocalStorageSnapshot(page);

    const templateCenterTrigger = page.getByRole('button', { name: 'Template Center' });
    await templateCenterTrigger.focus();
    await page.keyboard.press('Enter');
    const center = page.getByTestId('pc-template-center');
    await expect(center).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Template Gallery' })).toBeFocused();
    await center.getByRole('button', { name: 'Custom', exact: true }).click();

    const customDuplicateCard = center.locator(
      `[data-template-source="custom"][data-template-id="${primaryCustomId}"]`,
    );
    await expect(customDuplicateCard).toHaveCount(1);
    const duplicateDetailsButton = customDuplicateCard.getByRole('button', {
      name: 'View Details',
    });
    await duplicateDetailsButton.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: 'Template Details' })).toBeFocused();
    await expect(center.getByRole('heading', { name: 'Custom Duplicate Candidate' })).toBeVisible();
    await center.getByRole('button', { name: 'Live Preview' }).focus();
    await page.keyboard.press('Enter');

    const livePreview = page.getByTestId('pc-template-live-preview');
    await expect(livePreview).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Live Resume Preview' })).toBeFocused();
    await expect(livePreview).toHaveAttribute('data-template-id', primaryCustomId);
    await expect(livePreview).toHaveAttribute('data-template-source', 'custom');
    await expect(livePreview).toHaveAttribute('data-preview-style', 'creative');
    await expect(livePreview).toContainText('D2-S1 Live Candidate');
    await expect(livePreview).toContainText('Canonical resume summary for a real live preview.');
    await expect(livePreview).toContainText('This experience belongs to the current resume.');
    await expect(livePreview).not.toContainText('Template Sample Must Not Appear');
    await expect(livePreview).not.toContainText(
      'This sample snapshot must never be used in preview.',
    );
    await expect(center.getByRole('status')).toContainText('Preview only');
    await expect(center.getByTestId('pc-template-preview-apply')).toBeVisible();
    await expect(center.getByRole('button', { name: /Load Sample/i })).toHaveCount(0);
    await captureD2S1Screenshot({
      page,
      browser,
      label: 'custom-live-preview',
      viewport: { width: 1440, height: 900 },
      fixture: 'canonical-d2-s1',
      locale: 'en',
      scrollContainer: '.pc-template-center',
    });

    await page.getByRole('button', { name: 'Back to Gallery' }).click();
    await expect(livePreview).toHaveCount(0);
    await expect(duplicateDetailsButton).toBeFocused();

    await center.getByRole('button', { name: 'All templates' }).click();
    const appliedBuiltInCard = center.locator(
      `[data-template-source="built-in"][data-template-id="${currentTemplateId}"]`,
    );
    await appliedBuiltInCard.getByRole('button', { name: 'View Details' }).click();
    await expect(center.getByRole('status').filter({ hasText: 'Currently applied' })).toBeVisible();
    await center.getByRole('button', { name: 'Live Preview' }).click();
    await expect(page.getByTestId('pc-template-live-preview')).toHaveAttribute(
      'data-template-source',
      'built-in',
    );
    await expect(page.getByTestId('pc-template-live-preview')).toHaveAttribute(
      'data-preview-style',
      'modern',
    );
    await page.getByRole('button', { name: 'Back to Gallery' }).click();

    await center.getByRole('button', { name: 'Custom', exact: true }).click();
    const alternateCard = center.locator(
      '[data-template-source="custom"][data-template-id="pc-d4-d2-s1-alternate-custom"]',
    );
    await alternateCard.getByRole('button', { name: 'View Details' }).click();
    await center.getByRole('button', { name: 'Live Preview' }).click();
    await expect(page.getByTestId('pc-template-live-preview')).toHaveAttribute(
      'data-template-id',
      'pc-d4-d2-s1-alternate-custom',
    );
    await expect(page.getByTestId('pc-template-live-preview')).toHaveAttribute(
      'data-preview-style',
      'classic',
    );
    await page.getByRole('button', { name: 'Back to Workspace' }).click();
    await expect(page.getByTestId('pc-template-center')).toHaveCount(0);
    await expect(page.getByTestId('pc-editor-stage')).toBeVisible();

    const after = await readPersistedWorkspace(page);
    expect(after).toEqual(before);
    expect(await readRuntimeStoreSnapshot(page)).toEqual(runtimeBefore);
    expect(await readLocalStorageSnapshot(page)).toEqual(storageSnapshotBefore);
    const allReadOnlyOperations = await readStorageOperationLog(page);
    const readOnlyOperations = allReadOnlyOperations.filter(
      (operation) => operation.phase === 'READ_ONLY_BROWSING',
    );
    expect(readOnlyOperations.some((operation) => operation.method === 'clear')).toBe(false);
    expect(
      readOnlyOperations.filter((operation) =>
        [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY].includes(operation.key ?? ''),
      ),
    ).toEqual([]);

    await page.getByRole('button', { name: 'Template Center' }).click();
    await expect(center).toBeVisible();
    await expect(page.getByTestId('pc-template-live-preview')).toHaveCount(0);
    await center.getByRole('button', { name: 'Custom', exact: true }).click();
    await center
      .locator('[data-template-source="custom"][data-template-id="pc-d4-d2-s1-alternate-custom"]')
      .getByRole('button', { name: 'View Details' })
      .click();
    await center.getByRole('button', { name: 'Live Preview' }).click();
    await expect(page.getByTestId('pc-template-live-preview')).toBeVisible();
    await setStorageTracePhase(page, 'RELOAD_REHYDRATION');
    await page.reload();
    await expect(page.getByTestId('pc-studio')).toBeVisible();
    await expect(page.getByTestId('pc-save-status')).toHaveAttribute(
      'data-save-state',
      /^(ready|saved)$/u,
    );
    await expect(page.getByTestId('pc-template-center')).toHaveCount(0);
    await setStorageTracePhase(page, 'POST_RELOAD_BROWSING');
    await page.getByRole('button', { name: 'Template Center' }).click();
    await expect(page.getByTestId('pc-template-center')).toBeVisible();
    await expect(page.getByTestId('pc-template-live-preview')).toHaveCount(0);
    const persistedAfterReload = await readPersistedWorkspace(page);
    expect(persistedAfterReload).toEqual(before);
    expect(await readRuntimeStoreSnapshot(page)).toEqual(runtimeBefore);
    expect(await readLocalStorageSnapshot(page)).toEqual(storageSnapshotBefore);
    const completeOperationLog = await readStorageOperationLog(page);
    const reloadOperations = completeOperationLog.filter(
      (operation) => operation.phase === 'RELOAD_REHYDRATION',
    );
    const reloadStoreOperations = reloadOperations.filter((operation) =>
      [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY].includes(operation.key ?? ''),
    );
    const reloadUIOperations = reloadStoreOperations.filter(
      (operation) => operation.key === UI_STORE_PERSIST_KEY,
    );
    const postReloadOperations = completeOperationLog.filter(
      (operation) => operation.phase === 'POST_RELOAD_BROWSING',
    );
    await testInfo.attach('d2-s1-storage-operation-log.json', {
      body: JSON.stringify(
        {
          workspaceIdentity: 'd2-s1-canonical-live-preview-fixture',
          persistedBefore: before,
          persistedAfterReload,
          runtimeBefore,
          runtimeAfterReload: await readRuntimeStoreSnapshot(page),
          storageBefore: storageSnapshotBefore,
          storageAfterReload: await readLocalStorageSnapshot(page),
          operations: completeOperationLog.map((operation) => ({
            ...operation,
            classification: classifyStorageOperation(operation),
          })),
        },
        null,
        2,
      ),
      contentType: 'application/json',
    });
    expect(reloadOperations.some((operation) => operation.method === 'clear')).toBe(false);
    expect(postReloadOperations.some((operation) => operation.method === 'clear')).toBe(false);
    expect(
      reloadStoreOperations.filter((operation) => operation.key === RESUME_STORE_PERSIST_KEY),
    ).toEqual([]);
    expect(reloadUIOperations).toEqual([]);
    expect(
      postReloadOperations.filter((operation) =>
        [RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY].includes(operation.key ?? ''),
      ),
    ).toEqual([]);
  });

  test('a missing persisted template is never relabeled as Current or silently repaired', async ({
    page,
  }) => {
    const missingTemplateId = 'pc-d4-d1-missing-template-fixture';
    await installFixture(page, { templateId: missingTemplateId, customTemplates: [] });
    await page.setViewportSize({ width: 1280, height: 800 });
    await openStudio(page);
    const before = await readPersistedWorkspace(page);
    await clearStorageWriteLog(page);

    await page.getByRole('button', { name: 'Template Center' }).click();
    const center = page.getByTestId('pc-template-center');
    await expect(center.getByText(/Missing Template/i)).toBeVisible();
    await expect(center).toContainText(missingTemplateId);
    const cardText = await center.locator('[data-template-id]').allTextContents();
    expect(cardText.every((text) => !text.includes('Current'))).toBe(true);
    await expect(center).toContainText(/fallback/i);

    const beforeClose = await readPersistedWorkspace(page);
    expect(beforeClose.ui?.state.templateId).toBe(missingTemplateId);
    await page.getByRole('button', { name: /back to workspace/i }).click();
    const after = await readPersistedWorkspace(page);
    expect(after.resume?.state.resume).toEqual(before.resume?.state.resume);
    expect(after.resume?.state.activeSections).toEqual(before.resume?.state.activeSections);
    expect(after.ui?.state.templateId).toBe(missingTemplateId);
    expect(await readStorageWriteLog(page)).not.toContain(RESUME_STORE_PERSIST_KEY);
    expect(await readStorageWriteLog(page)).not.toContain(UI_STORE_PERSIST_KEY);
  });

  test('legacy template management remains an explicit separate flow with sample confirmation', async ({
    page,
  }) => {
    await installFixture(page);
    await openStudio(page);
    const before = await readPersistedWorkspace(page);

    await page.getByRole('button', { name: 'Template Center' }).click();
    const center = page.getByTestId('pc-template-center');
    await expect(center.getByRole('button', { name: /load sample/i })).toHaveCount(0);
    expect(await center.getByRole('button', { name: /apply/i }).count()).toBeGreaterThan(0);
    await page.getByRole('button', { name: /manage templates/i }).click();

    const manager = page.getByRole('dialog', { name: 'Choose a resume template' });
    await expect(manager).toBeVisible();
    await expect(manager.getByRole('button', { name: /load sample/i }).first()).toBeVisible();

    let confirmation = '';
    page.once('dialog', async (dialog) => {
      confirmation = dialog.message();
      await dialog.dismiss();
    });
    await manager
      .getByRole('button', { name: /load sample/i })
      .first()
      .click();
    expect(confirmation).toMatch(/replace your current resume/i);

    const after = await readPersistedWorkspace(page);
    expect(after.resume?.state.resume).toEqual(before.resume?.state.resume);
    expect(after.resume?.state.activeSections).toEqual(before.resume?.state.activeSections);
    expect(after.ui?.state.templateId).toBe(before.ui?.state.templateId);
  });

  const matrixViewports = [
    { name: 'desktop', viewport: { width: 1440, height: 900 } },
    { name: 'mobile', viewport: { width: 390, height: 844 } },
  ] as const;
  const matrixScrollStages = ['top', 'middle', 'bottom'] as const;
  const matrixActiveSections: ActiveSectionKey[] = [
    'experience',
    'education',
    'projects',
    'skills',
    'languages',
    'awards',
  ];

  for (const fixture of ['standard', 'long'] as const) {
    for (const viewportCase of matrixViewports) {
      for (const scrollStage of matrixScrollStages) {
        test(`D2-S1 visual matrix ${fixture}/${viewportCase.name}/${scrollStage} @d2-s1`, async ({
          page,
          browser,
        }) => {
          const resume = createD2S1MatrixResume(fixture);
          await installFixture(page, { resume, activeSections: matrixActiveSections });
          await page.setViewportSize(viewportCase.viewport);
          await openStudio(page);
          await page.getByRole('button', { name: 'Template Center', exact: true }).click();

          const center = page.getByTestId('pc-template-center');
          await expect(center).toBeVisible();
          const builtInCard = center.locator(
            `[data-template-source="built-in"][data-template-id="${currentTemplateId}"]`,
          );
          await builtInCard.getByRole('button', { name: 'View Details' }).click();
          await center.getByRole('button', { name: 'Live Preview' }).click();
          const livePreview = page.getByTestId('pc-template-live-preview');
          await expect(livePreview).toBeVisible();
          await expect(livePreview).toContainText(resume.personal.fullName ?? '');
          await captureD2S1MatrixState({
            page,
            browser,
            fixture,
            viewportName: viewportCase.name,
            viewport: viewportCase.viewport,
            scrollStage,
          });
        });
      }
    }
  }
} else {
  test('PC Studio remains unavailable while the feature gate is off', async ({ page }) => {
    await page.goto('/pc-studio');
    await expect(page.getByTestId('pc-studio')).toHaveCount(0);
    await expect(page.getByTestId('pc-template-center')).toHaveCount(0);
  });
}
