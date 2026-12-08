import { createEmptyResume, useResumeStore } from '@entities/resume';
import { AIProviderProvider, useAIProviderClient } from '@features/ai-provider-settings';
// eslint-disable-next-line no-restricted-imports -- testing direct standard vs pc-studio dialog variant isolation.
import AIProviderSettingsDialog from '@features/ai-provider-settings/ui/AIProviderSettingsDialog';
import { AIResumeEnhancementProvider } from '@features/ai-resume-enhancement';
// eslint-disable-next-line no-restricted-imports -- testing direct standard vs pc-studio enhancement dialog variant isolation.
import { AIResumeEnhancementContext } from '@features/ai-resume-enhancement/model/AIResumeEnhancementContext';
// eslint-disable-next-line no-restricted-imports -- testing direct standard vs pc-studio enhancement dialog variant isolation.
import AIEnhancementDialog from '@features/ai-resume-enhancement/ui/AIEnhancementDialog';
// eslint-disable-next-line no-restricted-imports -- testing direct standard vs pc-studio runtime variant isolation.
import AIResumeInterviewRuntime from '@features/ai-resume-interview/ui/AIResumeInterviewRuntime';
import { I18nProvider } from '@shared/i18n';
import { FeedbackProvider } from '@shared/ui/feedback';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import PCStudioPage from './PCStudioPage';
import WorkspaceSidebar from './WorkspaceSidebar';

const installBrowserStubs = () => {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: query.includes('min-width'),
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

describe('PC Studio AI entry points and dialog variants', () => {
  beforeEach(() => {
    installBrowserStubs();
    useResumeStore.getState().resetState(createEmptyResume());
    useResumeStore.getState().setHasResumeChanges(false);
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
    sessionStorage.clear();
    document.body.style.overflow = '';
  });

  it('renders WorkspaceSidebar AI interview and provider settings buttons with status', () => {
    const onOpenAIInterview = vi.fn();
    const onOpenProviderSettings = vi.fn();
    const { rerender } = render(
      <I18nProvider>
        <WorkspaceSidebar
          modules={[{ key: 'personal', label: '个人信息', count: 0 }]}
          selectedModule="personal"
          activeSections={[]}
          saveStatus="saved"
          resumeName="测试简历"
          aiConfigured={false}
          onSelect={vi.fn()}
          onToggleSection={vi.fn()}
          onOpenAIInterview={onOpenAIInterview}
          onOpenProviderSettings={onOpenProviderSettings}
        />
      </I18nProvider>,
    );

    const interviewButton = screen.getByTestId('pc-sidebar-ai-interview');
    const settingsButton = screen.getByTestId('pc-sidebar-ai-settings');
    expect(interviewButton.getAttribute('aria-haspopup')).toBe('dialog');
    expect(settingsButton.getAttribute('aria-haspopup')).toBe('dialog');
    expect(settingsButton.textContent).toContain('未配置');

    fireEvent.click(interviewButton);
    fireEvent.click(settingsButton);
    expect(onOpenAIInterview).toHaveBeenCalledWith(interviewButton);
    expect(onOpenProviderSettings).toHaveBeenCalledWith(settingsButton);

    rerender(
      <I18nProvider>
        <WorkspaceSidebar
          modules={[{ key: 'personal', label: '个人信息', count: 0 }]}
          selectedModule="personal"
          activeSections={[]}
          saveStatus="saved"
          resumeName="测试简历"
          aiConfigured
          onSelect={vi.fn()}
          onToggleSection={vi.fn()}
          onOpenAIInterview={onOpenAIInterview}
          onOpenProviderSettings={onOpenProviderSettings}
        />
      </I18nProvider>,
    );

    expect(screen.getByTestId('pc-sidebar-ai-settings').textContent).toContain('已配置');
  });

  it('opens PC Studio-themed AI Interview and Provider Settings dialogs and hands off cleanly', async () => {
    renderPCStudio();

    fireEvent.click(screen.getByTestId('pc-sidebar-ai-settings'));
    const settingsDialog = await screen.findByRole('dialog', { name: 'AI 服务设置' });
    expect(settingsDialog.dataset.studioVariant).toBe('pc-studio');
    expect(screen.getByTestId('pc-provider-settings-backdrop').dataset.studioVariant).toBe(
      'pc-studio',
    );

    fireEvent.click(screen.getByRole('button', { name: '关闭 AI 设置' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'AI 服务设置' })).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('pc-sidebar-ai-settings'));

    fireEvent.click(screen.getByTestId('pc-sidebar-ai-interview'));
    const interviewDialog = await screen.findByRole('dialog', { name: 'AI 智能简历访谈' });
    expect(interviewDialog.dataset.studioVariant).toBe('pc-studio');
    expect(screen.getByTestId('pc-interview-backdrop').dataset.studioVariant).toBe('pc-studio');

    // Switch directly from AI Interview to Provider Settings.
    const [interviewSettingsTrigger] = within(interviewDialog).getAllByRole('button', {
      name: '打开 AI 设置',
    });
    if (!interviewSettingsTrigger) {
      throw new Error('Expected interview provider settings trigger button');
    }
    fireEvent.click(interviewSettingsTrigger);
    await waitFor(() =>
      expect(screen.queryByRole('dialog', { name: 'AI 智能简历访谈' })).toBeNull(),
    );
    const switchedSettingsDialog = await screen.findByRole('dialog', { name: 'AI 服务设置' });
    expect(switchedSettingsDialog.dataset.studioVariant).toBe('pc-studio');

    fireEvent.click(screen.getByRole('button', { name: '关闭 AI 设置' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'AI 服务设置' })).toBeNull());
    expect(document.activeElement).toBe(screen.getByTestId('pc-sidebar-ai-interview'));

    // Open AI Workspace Dock and launch interview from inside the dock.
    fireEvent.click(screen.getByRole('button', { name: /AI 助手/ }));
    const dockInterviewButton = screen.getByTestId('pc-dock-ai-interview');
    expect(dockInterviewButton.getAttribute('aria-haspopup')).toBe('dialog');
    fireEvent.click(dockInterviewButton);
    const dockLaunchedInterview = await screen.findByRole('dialog', { name: 'AI 智能简历访谈' });
    expect(dockLaunchedInterview.dataset.studioVariant).toBe('pc-studio');
  });

  it('keeps standard variant free of data-studio-variant while pc-studio sets it', () => {
    const ProviderDialogHarness = ({ variant }: { variant?: 'standard' | 'pc-studio' }) => {
      const triggerRef = useRef<HTMLButtonElement | null>(null);
      return (
        <AIProviderProvider>
          <I18nProvider>
            <button ref={triggerRef} type="button">
              trigger
            </button>
            <AIProviderSettingsDialog
              open
              onClose={vi.fn()}
              triggerRef={triggerRef}
              variant={variant}
            />
          </I18nProvider>
        </AIProviderProvider>
      );
    };

    const renderedProvider = render(<ProviderDialogHarness />);
    expect(screen.getByRole('dialog').dataset.studioVariant).toBeUndefined();
    renderedProvider.rerender(<ProviderDialogHarness variant="pc-studio" />);
    expect(screen.getByRole('dialog').dataset.studioVariant).toBe('pc-studio');
    cleanup();

    const InterviewHarness = ({ variant }: { variant?: 'standard' | 'pc-studio' }) => {
      const openerRef = useRef<HTMLButtonElement | null>(null);
      return (
        <I18nProvider>
          <button ref={openerRef} type="button">
            open
          </button>
          <AIResumeInterviewRuntime
            open
            provider={{
              configuration: null,
              isConfigured: false,
              connectionStatus: 'not_configured',
              streamComplete: () => Promise.resolve({ content: '' }),
            }}
            openerRef={openerRef}
            onPause={vi.fn()}
            onOpenProviderSettings={vi.fn()}
            variant={variant}
          />
        </I18nProvider>
      );
    };

    const renderedInterview = render(<InterviewHarness />);
    expect(screen.getByRole('dialog').dataset.studioVariant).toBeUndefined();
    renderedInterview.rerender(<InterviewHarness variant="pc-studio" />);
    expect(screen.getByRole('dialog').dataset.studioVariant).toBe('pc-studio');
    cleanup();

    const EnhancementHarness = () => {
      const openerRef = useRef<HTMLButtonElement | null>(null);
      return (
        <I18nProvider>
          <AIResumeEnhancementContext.Provider
            value={{
              session: {
                id: 1,
                target: { kind: 'personal-summary' },
                presentation: 'dialog',
                mode: 'professional',
                original: 'Backend developer',
                originalText: 'Backend developer',
                sourceRevision: 1,
                workspaceGeneration: 1,
                selectionRange: null,
                preview: '',
                candidate: '',
                status: 'idle',
              },
              isConfigured: true,
              connectionStatus: 'ready',
              openerRef,
              open: vi.fn(),
              close: vi.fn(),
              setMode: vi.fn(),
              setCandidate: vi.fn(),
              generate: vi.fn<() => Promise<void>>().mockResolvedValue(),
              cancelGeneration: vi.fn(),
              apply: vi.fn(),
              reject: vi.fn(),
            }}
          >
            <AIEnhancementDialog />
          </AIResumeEnhancementContext.Provider>
        </I18nProvider>
      );
    };

    render(<EnhancementHarness />);
    expect(screen.getByRole('dialog').dataset.studioVariant).toBeUndefined();
    cleanup();

    const studioRoot = document.createElement('div');
    studioRoot.dataset.testid = 'pc-studio';
    document.body.append(studioRoot);
    render(<EnhancementHarness />);
    expect(screen.getByRole('dialog').dataset.studioVariant).toBe('pc-studio');
    studioRoot.remove();
  });
});
