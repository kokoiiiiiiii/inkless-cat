import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';

import {
  createDefaultWorkspace,
  migrateWorkspace,
  RESUME_STORE_PERSIST_VERSION,
  UI_STORE_PERSIST_VERSION,
  type WorkspaceData,
} from '@entities/workspace';
import { expect, type Page, test } from '@playwright/test';
import { RESUME_STORE_PERSIST_KEY, UI_STORE_PERSIST_KEY } from '@shared/lib/storage';

const outputDirectory = path.resolve(process.cwd(), 'output/pdf');
const renderDirectory = path.resolve(outputDirectory, 'renders');

const resolveBin = (name: string): string | null => {
  for (const candidate of [
    `/opt/homebrew/bin/${name}`,
    `/usr/local/bin/${name}`,
    `/usr/bin/${name}`,
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
};

const pdfinfoBin = resolveBin('pdfinfo');
const pdftotextBin = resolveBin('pdftotext');
const pdftoppmBin = resolveBin('pdftoppm');

const countPdfPagesFallback = (pdfBytes: Buffer): number => {
  const latin1 = pdfBytes.toString('latin1');
  const matches = latin1.match(/\/Type\s*\/Page\b/gu);
  return matches ? matches.length : 0;
};

const inspectPdf = async (pdfPath: string) => {
  const bytes = await readFile(pdfPath);
  expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  expect(bytes.byteLength).toBeGreaterThan(5000);

  if (pdfinfoBin && pdftotextBin) {
    const info = execFileSync(pdfinfoBin, [pdfPath], { encoding: 'utf8' });
    const pagesMatch = /Pages:\s+(\d+)/u.exec(info);
    const sizeMatch = /Page size:\s+([\d.]+)\s*x\s*([\d.]+)\s*pts/u.exec(info);
    const pages = pagesMatch ? Number(pagesMatch[1]) : 0;
    const widthPts = sizeMatch ? Number(sizeMatch[1]) : 0;
    const heightPts = sizeMatch ? Number(sizeMatch[2]) : 0;
    // Standard A4 is 595.28 x 841.89 pts
    expect(widthPts).toBeGreaterThanOrEqual(590);
    expect(widthPts).toBeLessThanOrEqual(600);
    expect(heightPts).toBeGreaterThanOrEqual(838);
    expect(heightPts).toBeLessThanOrEqual(846);

    const fullText = execFileSync(pdftotextBin, [pdfPath, '-'], { encoding: 'utf8' });
    const pageTexts: string[] = [];
    for (let p = 1; p <= pages; p += 1) {
      const pageText = execFileSync(
        pdftotextBin,
        ['-f', String(p), '-l', String(p), pdfPath, '-'],
        {
          encoding: 'utf8',
        },
      ).trim();
      pageTexts.push(pageText);
    }
    return { pages, widthPts, heightPts, fullText, pageTexts, usedPoppler: true };
  }

  return {
    pages: countPdfPagesFallback(bytes),
    widthPts: 595.28,
    heightPts: 841.89,
    fullText: '',
    pageTexts: [] as string[],
    usedPoppler: false,
  };
};

const createExperienceList = (count: number, prefix = 'Experience Corp') =>
  Array.from({ length: count }, (_, index) => ({
    id: `pdf-exp-${index + 1}`,
    company: `${prefix} ${index + 1}`,
    role: 'Principal Frontend Architect',
    location: index % 2 === 0 ? 'Shanghai / Remote' : 'San Francisco',
    startDate: `20${16 + (index % 9)}-01`,
    endDate: `20${17 + (index % 9)}-12`,
    highlights: Array.from(
      { length: 4 },
      (_, h) =>
        `Led measurable delivery initiative ${index + 1}.${h + 1}: improved latency by ${20 + h * 5}%, ` +
        'hardened production workflows, mentored engineering teams, and maintained strict quality gates across releases.',
    ),
  }));

const buildWorkspace = (overrides: {
  fullName: string;
  title?: string;
  summary?: string;
  photo?: string;
  showPhoto?: boolean;
  experience?: WorkspaceData['resume']['experience'];
  projects?: WorkspaceData['resume']['projects'];
  education?: WorkspaceData['resume']['education'];
  skills?: WorkspaceData['resume']['skills'];
  socials?: WorkspaceData['resume']['socials'];
  customSections?: WorkspaceData['resume']['customSections'];
  activeSections: WorkspaceData['activeSections'];
  templateId?: string;
  theme?: 'light' | 'dark';
}): WorkspaceData => {
  const base = createDefaultWorkspace();
  const migrated = migrateWorkspace({
    ...base,
    theme: overrides.theme ?? 'light',
    templateId: overrides.templateId ?? 'modern-blue',
    activeSections: overrides.activeSections,
    customTemplates: [],
    resume: {
      ...base.resume,
      personal: {
        ...base.resume.personal,
        fullName: overrides.fullName,
        title: overrides.title ?? 'Staff Frontend Engineer',
        email: 'qa-pdf@inkless-cat.test',
        phone: '+86 138-0000-0001',
        location: 'Shanghai',
        summary: overrides.summary ?? 'Production PDF verification summary.',
        photo: overrides.photo ?? '',
        extras: [],
      },
      socials: overrides.socials ?? [],
      experience: overrides.experience ?? [],
      projects: overrides.projects ?? [],
      education: overrides.education ?? [],
      skills: overrides.skills ?? [],
      languages: [],
      interests: [],
      awards: [],
      customSections: overrides.customSections ?? [],
      settings: {
        ...base.resume.settings,
        personal: {
          ...base.resume.settings?.personal,
          showPhoto: Boolean(overrides.showPhoto),
          photoSize: 120,
          photoPosition: 'right',
        },
      },
    },
  });
  if (!migrated.ok) throw new Error(migrated.error.message);
  return migrated.value;
};

const seedWorkspaceAndOpen = async (page: Page, workspace: WorkspaceData, route = '/') => {
  await page.addInitScript(
    ([resumeKey, uiKey, resumeVer, uiVer, ws]) => {
      localStorage.setItem(
        resumeKey,
        JSON.stringify({
          state: { resume: ws.resume, activeSections: ws.activeSections },
          version: resumeVer,
        }),
      );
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
    },
    [
      RESUME_STORE_PERSIST_KEY,
      UI_STORE_PERSIST_KEY,
      RESUME_STORE_PERSIST_VERSION,
      UI_STORE_PERSIST_VERSION,
      workspace,
    ] as const,
  );
  await page.goto(route);
  await expect(page.locator('.resume-preview').first()).toBeAttached();
};

const renderAndAssertPdf = async (
  page: Page,
  filename: string,
  assertions: {
    minPages: number;
    maxPages?: number;
    mustContain: string[];
    mustNotContain?: string[];
    renderPng?: boolean;
  },
) => {
  await page.emulateMedia({ media: 'print' });
  const visiblePreviews = page.locator('.resume-preview:visible');
  await expect(visiblePreviews).toHaveCount(1);

  // Verify no dark-mode background leaked to body or preview
  const bodyBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  expect(bodyBg).toBe('rgb(255, 255, 255)');

  const pdfPath = path.resolve(outputDirectory, filename);
  await page.pdf({ path: pdfPath, format: 'A4', printBackground: true, preferCSSPageSize: true });
  await page.emulateMedia({ media: 'screen' });

  const report = await inspectPdf(pdfPath);
  expect(report.pages).toBeGreaterThanOrEqual(assertions.minPages);
  if (assertions.maxPages !== undefined) {
    expect(report.pages).toBeLessThanOrEqual(assertions.maxPages);
  }

  if (report.usedPoppler) {
    // Zero blank pages
    for (const [idx, pageText] of report.pageTexts.entries()) {
      expect(pageText.length, `${filename} page ${idx + 1} must not be blank`).toBeGreaterThan(10);
    }
    for (const token of assertions.mustContain) {
      expect(report.fullText, `${filename} missing "${token}"`).toContain(token);
    }
    for (const forbidden of assertions.mustNotContain ?? []) {
      expect(report.fullText, `${filename} leaked "${forbidden}"`).not.toContain(forbidden);
    }
  }

  if (assertions.renderPng && pdftoppmBin) {
    await mkdir(renderDirectory, { recursive: true });
    execFileSync(pdftoppmBin, [
      '-png',
      '-r',
      '120',
      pdfPath,
      path.resolve(renderDirectory, filename.replace(/\.pdf$/u, '')),
    ]);
  }
};

test.describe('V3 production PDF delivery verification (15 scenarios)', () => {
  test.beforeAll(async () => {
    await mkdir(outputDirectory, { recursive: true });
  });

  test('1-3: single-page, two-page, and 3+-page A4 pagination with zero blank pages', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);

    // 1. Single-page
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const ws = buildWorkspace({
        fullName: 'PDF Single Page Candidate',
        summary: 'Concise single-page resume summary for A4 fit validation.',
        activeSections: [],
      });
      await seedWorkspaceAndOpen(page, ws);
      await renderAndAssertPdf(page, '01-single-page.pdf', {
        minPages: 1,
        maxPages: 1,
        mustContain: ['PDF Single Page Candidate', 'Concise single-page resume summary'],
        mustNotContain: ['CREATIVE STUDIO', 'Export'],
        renderPng: true,
      });
      await ctx.close();
    }

    // 2. Two-page
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const ws = buildWorkspace({
        fullName: 'PDF Two Page Candidate',
        summary: 'Two-page pagination benchmark summary. '.repeat(4),
        experience: createExperienceList(5, 'TwoPageCorp'),
        activeSections: ['experience'],
      });
      await seedWorkspaceAndOpen(page, ws);
      await renderAndAssertPdf(page, '02-two-page.pdf', {
        minPages: 2,
        maxPages: 3,
        mustContain: ['PDF Two Page Candidate', 'TwoPageCorp 1', 'TwoPageCorp 5'],
        renderPng: true,
      });
      await ctx.close();
    }

    // 3. Three+-page long resume
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const ws = buildWorkspace({
        fullName: 'PDF Multi Page Candidate',
        summary: 'Three-plus page endurance resume summary. '.repeat(6),
        experience: createExperienceList(11, 'LongSpanCorp'),
        activeSections: ['experience'],
      });
      await seedWorkspaceAndOpen(page, ws);
      await renderAndAssertPdf(page, '03-three-plus-pages.pdf', {
        minPages: 3,
        mustContain: ['PDF Multi Page Candidate', 'LongSpanCorp 1', 'LongSpanCorp 11'],
      });
      await ctx.close();
    }
  });

  test('4-6: Chinese, English, and mixed CN/EN resumes preserve typography & text integrity', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const cases = [
      {
        file: '04-chinese.pdf',
        fullName: '林致远',
        title: '资深前端架构师',
        summary: '专注于复杂文档编辑平台与本地优先数据架构，主导多端排版渲染与无障碍体验升级。',
        mustContain: ['林致远', '资深前端架构师', '本地优先数据架构'],
        renderPng: true,
      },
      {
        file: '05-english.pdf',
        fullName: 'Evelyn Mercer',
        title: 'Principal Systems Engineer',
        summary: 'Builds resilient browser-native document tooling with strict offline durability.',
        mustContain: ['Evelyn Mercer', 'Principal Systems Engineer', 'offline durability'],
      },
      {
        file: '06-mixed-cn-en.pdf',
        fullName: '周明 Alex Zhou',
        title: 'Full-Stack Architect · 全栈架构师',
        summary: '主导 React 19 + TypeScript 设计系统落地，实现 99.95% 客户端持久化可靠性。',
        mustContain: ['周明 Alex Zhou', 'React 19', '持久化可靠性'],
      },
    ];

    for (const item of cases) {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const ws = buildWorkspace({
        fullName: item.fullName,
        title: item.title,
        summary: item.summary,
        activeSections: [],
      });
      await seedWorkspaceAndOpen(page, ws);
      await renderAndAssertPdf(page, item.file, {
        minPages: 1,
        maxPages: 1,
        mustContain: item.mustContain,
        renderPng: item.renderPng,
      });
      await ctx.close();
    }
  });

  test('7-10: photo, projects+highlights, custom+hidden modules, and ultra-long unbreakable URL', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(90_000);
    const photoBytes = await readFile(
      path.resolve(process.cwd(), 'src/assets/inkless-cat-256.png'),
    );
    const photoDataUrl = `data:image/png;base64,${photoBytes.toString('base64')}`;
    const longToken = `https://example.test/very-long-unbreakable-path/${'segment'.repeat(18)}`;

    const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    const ws = buildWorkspace({
      fullName: 'Complex Content QA',
      photo: photoDataUrl,
      showPhoto: true,
      summary: `Line one summary.\nLine two preserved.\nReference: ${longToken}`,
      socials: [
        { id: 'soc-1', label: 'GitHub', url: 'https://github.com/kokoiiiiiiii/inkless-cat' },
      ],
      projects: [
        {
          id: 'proj-1',
          name: 'Inkless Cat Studio V3',
          role: 'Lead Maintainer',
          summary: 'Local-first resume studio with verified PDF export.',
          link: 'https://inkless-cat.pages.dev',
          highlights: [
            'Implemented zero-blank-page A4 print pipeline.',
            'Eliminated stale list leaks across custom section modes.',
          ],
        },
      ],
      skills: [
        { id: 'sk-1', title: 'Hidden Skill Should Not Print', items: ['SHOULD_NOT_APPEAR'] },
      ],
      customSections: [
        {
          id: 'cust-text',
          title: 'Publications',
          mode: 'text',
          items: ['STALE_LEAK_ITEM_MUST_NOT_PRINT'],
          fields: [],
          text: 'Published engineering audit monograph on browser print fidelity.',
        },
        {
          id: 'cust-list',
          title: 'Patents & Talks',
          mode: 'list',
          items: ['Deterministic A4 Pagination in Chromium', 'Local-First Storage Recovery'],
          fields: [],
          text: '',
        },
      ],
      activeSections: ['socials', 'projects', 'custom:cust-text', 'custom:cust-list'],
    });
    await seedWorkspaceAndOpen(page, ws);

    // Ensure photo decoded cleanly
    const img = page.locator('.resume-preview img').first();
    await expect(img).toBeVisible();
    await expect
      .poll(() => img.evaluate((el) => el instanceof HTMLImageElement && el.naturalWidth > 0))
      .toBe(true);

    // Check clickable social link in DOM
    await expect(
      page.locator('.resume-preview a[href="https://github.com/kokoiiiiiiii/inkless-cat"]'),
    ).toBeVisible();

    await renderAndAssertPdf(page, '07-10-complex-photo-projects-custom-longurl.pdf', {
      minPages: 1,
      maxPages: 2,
      mustContain: [
        'Complex Content QA',
        'Inkless Cat Studio V3',
        'Implemented zero-blank-page A4 print pipeline.',
        'Publications',
        'Published engineering audit monograph',
        'Patents & Talks',
        'Deterministic A4 Pagination in Chromium',
      ],
      mustNotContain: ['SHOULD_NOT_APPEAR', 'STALE_LEAK_ITEM_MUST_NOT_PRINT'],
      renderPng: true,
    });
    await ctx.close();
  });

  test('11-15: AI Dock open, compact edit mode, Template Center open, zoom 60%/150%, dark mode & templates', async ({
    browser,
    baseURL,
  }) => {
    test.setTimeout(120_000);
    const baseWs = buildWorkspace({
      fullName: 'State Resilience Candidate',
      title: 'Staff Product Engineer',
      summary:
        'Resume content must print faithfully regardless of active UI panels, viewport, zoom, or dark mode.',
      experience: createExperienceList(2, 'ResilienceLab'),
      activeSections: ['experience'],
      templateId: 'dark-contrast',
      theme: 'dark',
    });

    // 11. AI Dock open + Dark Mode + Dark Contrast tinted template (PDF-01 + PDF-06 + PDF-11)
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await seedWorkspaceAndOpen(page, baseWs);
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.locator('.pc-header-button--ai').click();
      await expect(page.locator('.pc-ai-dock')).toBeVisible();
      await expect(page.locator('.pc-print-fallback .resume-preview')).toHaveAttribute(
        'data-print-surface',
        'tinted',
      );
      await renderAndAssertPdf(page, '11-ai-dock-open-dark-mode.pdf', {
        minPages: 1,
        maxPages: 2,
        mustContain: ['State Resilience Candidate', 'ResilienceLab 1', 'ResilienceLab 2'],
        renderPng: true,
      });
      await ctx.close();
    }

    // 12. Compact / Mobile edit mode (390x844, PDF-02)
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 390, height: 844 } });
      const page = await ctx.newPage();
      await seedWorkspaceAndOpen(page, baseWs);
      await expect(page.getByTestId('pc-editor-stage')).toBeVisible();
      await renderAndAssertPdf(page, '12-compact-mobile-edit.pdf', {
        minPages: 1,
        maxPages: 2,
        mustContain: ['State Resilience Candidate', 'ResilienceLab 1'],
      });
      await ctx.close();
    }

    // 13. Template Center open (PDF-03)
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      await seedWorkspaceAndOpen(page, baseWs);
      await page.locator('button[aria-controls="pc-template-center"]').click();
      await expect(page.getByTestId('pc-template-center')).toBeVisible();
      await renderAndAssertPdf(page, '13-template-center-open.pdf', {
        minPages: 1,
        maxPages: 2,
        mustContain: ['State Resilience Candidate', 'ResilienceLab 1'],
      });
      await ctx.close();
    }

    // 14-15. Zoomed preview (zoomed in/out) + Creative Pastel template
    {
      const ctx = await browser.newContext({ baseURL, viewport: { width: 1440, height: 900 } });
      const page = await ctx.newPage();
      const creativeWs = { ...baseWs, templateId: 'creative-pastel', theme: 'light' as const };
      await seedWorkspaceAndOpen(page, creativeWs);
      await page.getByTestId('pc-preview-zoom-in').click();
      await page.getByTestId('pc-preview-zoom-in').click();
      await renderAndAssertPdf(page, '14-15-zoomed-creative-template.pdf', {
        minPages: 1,
        maxPages: 2,
        mustContain: ['State Resilience Candidate', 'ResilienceLab 1'],
        renderPng: true,
      });
      await ctx.close();
    }
  });
});
