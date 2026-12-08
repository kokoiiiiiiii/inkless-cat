import { getCustomSectionKey } from '@entities/module';
import { createEmptyResume, deriveSectionsFromResume, useResumeStore } from '@entities/resume';
import { AIProviderProvider, useAIProviderClient } from '@features/ai-provider-settings';
import { AIResumeEnhancementProvider } from '@features/ai-resume-enhancement';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider } from '@shared/ui/feedback';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PCStudioPage from './PCStudioPage';

const installBrowserStubs = (compact = false) => {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: compact ? query.includes('max-width') : query.includes('min-width'),
      media: query,
      onchange: null,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      addListener: vi.fn(),
      removeListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }),
  });
  Object.defineProperty(HTMLElement.prototype, 'scrollTo', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
  Object.defineProperty(globalThis, 'scrollTo', {
    configurable: true,
    writable: true,
    value: vi.fn(),
  });
};

const StudioHarness = () => {
  const provider = useAIProviderClient();
  return (
    <I18nProvider>
      <FeedbackProvider>
        <AIResumeEnhancementProvider provider={provider}>
          <PCStudioPage />
        </AIResumeEnhancementProvider>
      </FeedbackProvider>
    </I18nProvider>
  );
};

const renderPCStudio = () =>
  render(
    <AIProviderProvider>
      <StudioHarness />
    </AIProviderProvider>,
  );

describe('PC Studio custom module creation, visibility status bar, and deletion fallback', () => {
  beforeEach(() => {
    installBrowserStubs(false);
    const resume = createEmptyResume();
    useResumeStore.getState().resetState(resume);
    useResumeStore.setState({ activeSections: deriveSectionsFromResume(resume) });
    useResumeStore.getState().setHasResumeChanges(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    document.body.style.overflow = '';
  });

  it('opens the native dialog without window.prompt, creates a preset custom module, and selects it for editing', async () => {
    const promptSpy = vi.spyOn(globalThis, 'prompt').mockReturnValue('should-not-be-called');
    renderPCStudio();

    const addButton = screen.getByTestId('pc-sidebar-add-module');
    fireEvent.click(addButton);

    expect(promptSpy).not.toHaveBeenCalled();

    const dialog = screen.getByRole('dialog', { name: '新增自定义模块' });
    const nameInput = within(dialog).getByTestId('pc-custom-module-name-input');
    expect(document.activeElement).toBe(nameInput);

    // Close via Escape first and verify focus returns to trigger button.
    fireEvent.keyDown(document, { key: 'Escape' });
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '新增自定义模块' })).toBeNull(),
    );
    expect(document.activeElement).toBe(addButton);

    // Re-open, select a preset and content type, and submit.
    fireEvent.click(addButton);
    const reopenedDialog = screen.getByRole('dialog', { name: '新增自定义模块' });

    const presetButton = within(reopenedDialog).getByRole('button', { name: '开源贡献' });
    fireEvent.click(presetButton);
    expect(presetButton.getAttribute('aria-pressed')).toBe('true');
    expect(
      within(reopenedDialog).getByTestId<HTMLInputElement>('pc-custom-module-name-input').value,
    ).toBe('开源贡献');

    const fieldsModeCard = within(reopenedDialog).getByRole('radio', { name: /键值对/ });
    fireEvent.click(fieldsModeCard);
    expect(fieldsModeCard.getAttribute('aria-checked')).toBe('true');

    fireEvent.click(within(reopenedDialog).getByTestId('pc-custom-module-submit'));

    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '新增自定义模块' })).toBeNull(),
    );

    const state = useResumeStore.getState();
    const createdSection = state.resume.customSections.find((item) => item.title === '开源贡献');
    expect(createdSection).toBeDefined();
    expect(createdSection?.mode).toBe('fields');

    const createdKey = getCustomSectionKey(createdSection?.id ?? '');
    expect(state.activeSections).toContain(createdKey);

    const sidebarButton = screen.getByRole('button', { name: '开源贡献' });
    expect(sidebarButton.getAttribute('aria-current')).toBe('page');

    const editorStage = screen.getByTestId('pc-editor-stage');
    const focusedModule = editorStage.querySelector<HTMLElement>('.pc-focused-module');
    expect(focusedModule?.dataset.module).toBe(createdKey);
    expect(within(editorStage).getByRole('heading', { name: '开源贡献' })).toBeTruthy();
    expect(within(editorStage).getByRole('button', { name: '添加字段' })).toBeTruthy();
  });

  it('blocks empty module name submission, shows required alert, clears on input, and creates after valid input', async () => {
    renderPCStudio();

    fireEvent.click(screen.getByTestId('pc-sidebar-add-module'));
    const dialog = screen.getByRole('dialog', { name: '新增自定义模块' });
    const nameInput = within(dialog).getByTestId<HTMLInputElement>('pc-custom-module-name-input');
    const submitButton = within(dialog).getByTestId('pc-custom-module-submit');

    // Submit while empty -> blocked with validation alert and focus restored to input.
    fireEvent.click(submitButton);
    expect(screen.getByRole('dialog', { name: '新增自定义模块' })).toBeTruthy();
    expect(useResumeStore.getState().resume.customSections).toHaveLength(0);
    expect(nameInput.getAttribute('aria-invalid')).toBe('true');
    const alert = within(dialog).getByRole('alert');
    expect(alert.textContent).toBe('请输入模块名称');
    expect(document.activeElement).toBe(nameInput);

    // Whitespace-only input is also blocked.
    fireEvent.change(nameInput, { target: { value: '   ' } });
    expect(within(dialog).queryByRole('alert')).toBeNull();
    fireEvent.click(submitButton);
    expect(useResumeStore.getState().resume.customSections).toHaveLength(0);
    expect(within(dialog).getByRole('alert').textContent).toBe('请输入模块名称');
    expect(document.activeElement).toBe(nameInput);

    // Entering a valid name clears the alert and allows creation.
    fireEvent.change(nameInput, { target: { value: '技术专利' } });
    expect(within(dialog).queryByRole('alert')).toBeNull();
    expect(nameInput.getAttribute('aria-invalid')).toBeNull();

    fireEvent.click(submitButton);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: '新增自定义模块' })).toBeNull(),
    );
    const createdSection = useResumeStore
      .getState()
      .resume.customSections.find((item) => item.title === '技术专利');
    expect(createdSection).toBeDefined();
  });

  it('shows the hidden banner when a non-personal module is excluded and restores visibility on click', () => {
    renderPCStudio();

    const skillsButton = screen.getByRole('button', { name: '技能特长' });
    fireEvent.click(skillsButton);

    // Desktop visible standard module does not show the status bar.
    expect(screen.queryByTestId('pc-module-status-bar')).toBeNull();

    // Hide skills via sidebar eye toggle.
    const hideToggle = screen.getByRole('button', { name: /隐藏 技能特长/ });
    fireEvent.click(hideToggle);
    expect(useResumeStore.getState().activeSections).not.toContain('skills');

    const banner = screen.getByTestId('pc-module-status-bar');
    expect(banner.dataset.moduleVisible).toBe('false');
    expect(banner.textContent).toContain('当前模块已从简历预览中隐藏');

    fireEvent.click(within(banner).getByRole('button', { name: '恢复显示' }));
    expect(useResumeStore.getState().activeSections).toContain('skills');
    expect(screen.queryByTestId('pc-module-status-bar')).toBeNull();
  });

  it('renders the visibility status bar on compact viewports so standard modules can be hidden and restored', () => {
    installBrowserStubs(true);
    renderPCStudio();

    fireEvent.click(screen.getByRole('button', { name: '技能特长' }));

    const visibleBar = screen.getByTestId('pc-module-status-bar');
    expect(visibleBar.dataset.moduleVisible).toBe('true');
    expect(visibleBar.textContent).toContain('当前已显示在简历中');

    fireEvent.click(within(visibleBar).getByRole('button', { name: '隐藏模块' }));
    expect(useResumeStore.getState().activeSections).not.toContain('skills');

    const hiddenBar = screen.getByTestId('pc-module-status-bar');
    expect(hiddenBar.dataset.moduleVisible).toBe('false');
    fireEvent.click(within(hiddenBar).getByRole('button', { name: '恢复显示' }));
    expect(useResumeStore.getState().activeSections).toContain('skills');
  });

  it('falls back safely to the personal module after deleting the currently selected custom module', async () => {
    const confirmSpy = vi.spyOn(globalThis, 'confirm').mockReturnValue(true);
    renderPCStudio();

    fireEvent.click(screen.getByTestId('pc-sidebar-add-module'));
    const dialog = screen.getByRole('dialog', { name: '新增自定义模块' });
    fireEvent.click(within(dialog).getByRole('button', { name: '证书资质' }));
    fireEvent.click(within(dialog).getByTestId('pc-custom-module-submit'));

    const createdSection = useResumeStore
      .getState()
      .resume.customSections.find((item) => item.title === '证书资质');
    expect(createdSection).toBeDefined();
    const sectionId = createdSection?.id ?? '';

    const deleteButton = screen.getByTestId(`pc-module-delete-${sectionId}`);
    fireEvent.click(deleteButton);

    expect(confirmSpy).toHaveBeenCalledTimes(1);
    expect(useResumeStore.getState().resume.customSections).toHaveLength(0);
    expect(useResumeStore.getState().activeSections).not.toContain(getCustomSectionKey(sectionId));

    await waitFor(() => {
      const editorStage = screen.getByTestId('pc-editor-stage');
      const focusedModule = editorStage.querySelector<HTMLElement>('.pc-focused-module');
      expect(focusedModule?.dataset.module).toBe('personal');
    });

    const personalButton = screen.getByRole('button', { name: '个人信息' });
    expect(personalButton.getAttribute('aria-current')).toBe('page');
    expect(
      within(screen.getByTestId('pc-editor-stage')).getByRole('heading', { name: '个人信息' }),
    ).toBeTruthy();
  });
});
