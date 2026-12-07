import { createEmptyResume, deriveSectionsFromResume, useResumeStore } from '@entities/resume';
import { AIProviderProvider } from '@features/ai-provider-settings';
import { I18nProvider, useI18n } from '@shared/i18n';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useRef, useState } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import AIProviderSettingsDialog from '../../ai-provider-settings/ui/AIProviderSettingsDialog';
import { AIResumeInterviewProvider } from '../model/AIResumeInterviewProvider';
import type { AIInterviewProviderClient } from '../model/types';
import AIResumeInterviewRuntime from './AIResumeInterviewRuntime';
import CreateResumeWithAIButton from './CreateResumeWithAIButton';

const provider: AIInterviewProviderClient = {
  configuration: null,
  isConfigured: false,
  connectionStatus: 'not_configured',
  streamComplete: () => Promise.resolve({ content: '' }),
};

const Harness = () => {
  const [open, setOpen] = useState(false);
  const openerRef = useRef<HTMLButtonElement | null>(null);
  return (
    <I18nProvider>
      <button ref={openerRef} type="button" onClick={() => setOpen(true)}>
        打开访谈
      </button>
      <AIResumeInterviewRuntime
        open={open}
        provider={provider}
        openerRef={openerRef}
        onPause={() => setOpen(false)}
        onOpenProviderSettings={() => {}}
      />
    </I18nProvider>
  );
};

describe('AIResumeInterviewRuntime accessibility and answer budget', () => {
  afterEach(() => cleanup());

  it('moves focus into the cancel alertdialog, traps Tab both ways, and restores focus on Escape', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开访谈' }));
    const dialog = screen.getByRole('dialog', { name: 'AI 智能简历访谈' });
    expect(document.activeElement).toBe(dialog.querySelector('[aria-label="暂停访谈并关闭"]'));

    fireEvent.click(screen.getByRole('button', { name: '使用基础问题开始' }));
    const cancelButton = screen.getByRole('button', { name: '取消访谈' });
    fireEvent.click(cancelButton);

    const alertdialog = screen.getByRole('alertdialog', { name: '要丢弃本次访谈吗？' });
    const keepButton = screen.getByRole('button', { name: '继续访谈' });
    const discardButton = screen.getByRole('button', { name: '丢弃回答' });
    expect(alertdialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(keepButton);
    expect(dialog.getAttribute('aria-hidden')).toBe('true');
    expect(dialog.hasAttribute('inert')).toBe(true);

    fireEvent.keyDown(keepButton, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(discardButton);
    fireEvent.keyDown(discardButton, { key: 'Tab' });
    expect(document.activeElement).toBe(keepButton);
    fireEvent.keyDown(keepButton, { key: 'Escape' });

    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog', { name: 'AI 智能简历访谈' })).toBeTruthy();
    expect(document.activeElement).toBe(cancelButton);
    expect(screen.getByRole('button', { name: '取消访谈' })).toBeTruthy();
  });

  it('restores focus after confirming discard and supports pausing and reopening the main dialog', () => {
    render(<Harness />);
    const opener = screen.getByRole('button', { name: '打开访谈' });
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('button', { name: '使用基础问题开始' }));
    fireEvent.click(screen.getByRole('button', { name: '取消访谈' }));
    fireEvent.click(screen.getByRole('button', { name: '丢弃回答' }));

    const closeOnlyButton = screen.getByRole('button', { name: /^关闭$/u });
    expect(document.activeElement).toBe(closeOnlyButton);
    fireEvent.click(closeOnlyButton);
    expect(screen.queryByRole('dialog', { name: 'AI 智能简历访谈' })).toBeNull();
    expect(document.activeElement).toBe(opener);

    fireEvent.click(opener);
    expect(screen.getByRole('dialog', { name: 'AI 智能简历访谈' })).toBeTruthy();
  });

  it('keeps an over-budget answer draft intact, explains the limit, and blocks submission', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开访谈' }));
    const dialog = screen.getByRole('dialog', { name: 'AI 智能简历访谈' });
    fireEvent.click(screen.getByRole('button', { name: '使用基础问题开始' }));

    const answerBox = screen.getByRole('textbox', { name: '你的回答' });
    const overBudgetAnswer = '项目'.repeat(251);
    fireEvent.change(answerBox, { target: { value: overBudgetAnswer } });

    expect((answerBox as HTMLTextAreaElement).value).toBe(overBudgetAnswer);
    expect(
      screen.getByText('这条回答超过 AI 的 500 字符上限。草稿仍完整保留，请自行精简后再发送。'),
    ).toBeTruthy();
    const submitButton = screen.getByRole('button', { name: '发送回答' });
    expect((submitButton as HTMLButtonElement).disabled).toBe(true);
    fireEvent.submit(answerBox.closest('form') as HTMLFormElement);
    expect((answerBox as HTMLTextAreaElement).value).toBe(overBudgetAnswer);
    expect(dialog.querySelector('textarea')).toBe(answerBox);

    fireEvent.change(answerBox, { target: { value: 'Backend engineer' } });
    expect((submitButton as HTMLButtonElement).disabled).toBe(false);
    fireEvent.click(submitButton);
    expect(screen.queryByRole('textbox', { name: '你的回答' })).not.toBeNull();
  });

  it('blocks Enter submission when over budget or draft limit exceeded and exposes settings button on mobile', () => {
    render(<Harness />);
    fireEvent.click(screen.getByRole('button', { name: '打开访谈' }));
    const dialog = screen.getByRole('dialog', { name: 'AI 智能简历访谈' });
    const header = dialog.querySelector('header');
    expect(header).not.toBeNull();
    const settingsButton = within(header!).getByRole('button', { name: '打开 AI 设置' });
    expect(settingsButton.classList.contains('hidden')).toBe(false);

    fireEvent.click(screen.getByRole('button', { name: '使用基础问题开始' }));
    const answerBox = screen.getByRole('textbox', { name: '你的回答' });

    fireEvent.change(answerBox, { target: { value: 'a'.repeat(501) } });
    fireEvent.keyDown(answerBox, { key: 'Enter' });
    expect((answerBox as HTMLTextAreaElement).value).toBe('a'.repeat(501));

    fireEvent.change(answerBox, { target: { value: 'Valid draft' } });
    fireEvent.change(answerBox, { target: { value: 'b'.repeat(20_001) } });
    expect(screen.getByRole('alert').textContent).toContain('20,000');
    fireEvent.keyDown(answerBox, { key: 'Enter' });
    expect((answerBox as HTMLTextAreaElement).value).toBe('Valid draft');
  });

  it('preserves built/edited draft and undo state across pausing and reopening the interview', () => {
    const existing = createEmptyResume();
    existing.personal.fullName = 'Existing Resume';
    useResumeStore.setState({
      resume: existing,
      activeSections: deriveSectionsFromResume(existing),
      hasResumeChanges: false,
      workspaceGeneration: 0,
    });

    render(<Harness />);
    const opener = screen.getByRole('button', { name: '打开访谈' });
    fireEvent.click(opener);
    fireEvent.click(screen.getByRole('button', { name: '使用基础问题开始' }));

    const answerBox = screen.getByRole('textbox', { name: '你的回答' });
    fireEvent.change(answerBox, { target: { value: 'Backend engineer' } });
    fireEvent.click(screen.getByRole('button', { name: '发送回答' }));

    fireEvent.click(screen.getByRole('button', { name: '手动整理事实' }));
    const sourceSelect = screen.getByLabelText<HTMLSelectElement>('来源回答');
    const sourceAnswerId = sourceSelect.options[1]?.value ?? '';
    expect(sourceAnswerId).toBeTruthy();
    fireEvent.change(sourceSelect, { target: { value: sourceAnswerId } });
    fireEvent.change(screen.getByLabelText('目标岗位'), { target: { value: 'Backend engineer' } });
    fireEvent.click(screen.getByRole('button', { name: '添加待核实事实' }));
    fireEvent.click(screen.getByRole('button', { name: '我已核对这些字段' }));

    fireEvent.click(screen.getByRole('button', { name: '构建草稿' }));
    fireEvent.click(screen.getByText('编辑候选简历', { exact: true }));
    fireEvent.change(screen.getByLabelText('姓名'), { target: { value: 'Edited Candidate' } });
    fireEvent.click(screen.getByRole('button', { name: '检查并替换当前简历' }));
    fireEvent.click(screen.getByRole('checkbox', { name: /理解这会替换当前正式简历/u }));
    fireEvent.click(screen.getByRole('button', { name: '确认替换正式简历' }));
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Edited Candidate');

    fireEvent.click(screen.getByRole('button', { name: '暂停访谈并关闭' }));
    expect(screen.queryByRole('dialog', { name: 'AI 智能简历访谈' })).toBeNull();

    fireEvent.click(opener);
    expect(screen.getByTestId('generated-resume-draft')).toBeTruthy();
    expect(screen.getByLabelText<HTMLInputElement>('姓名').value).toBe('Edited Candidate');
    fireEvent.click(screen.getByRole('button', { name: '撤销并恢复原简历' }));
    expect(useResumeStore.getState().resume.personal.fullName).toBe('Existing Resume');
  });

  it('hands off focus and body overflow cleanly to AIProviderSettingsDialog without stealing focus back', async () => {
    const HandoffInner = () => {
      const { loadAIProviderTranslations } = useI18n();
      const [settingsOpen, setSettingsOpen] = useState(false);
      const settingsTriggerRef = useRef<HTMLButtonElement | null>(null);
      const openSettings = () => {
        void loadAIProviderTranslations().then(() => setSettingsOpen(true));
      };
      return (
        <AIResumeInterviewProvider provider={provider} onOpenProviderSettings={openSettings}>
          <CreateResumeWithAIButton />
          <button ref={settingsTriggerRef} type="button" onClick={openSettings}>
            AI 设置
          </button>
          <AIProviderSettingsDialog
            open={settingsOpen}
            onClose={() => setSettingsOpen(false)}
            triggerRef={settingsTriggerRef}
          />
        </AIResumeInterviewProvider>
      );
    };

    const HandoffHarness = () => (
      <AIProviderProvider>
        <I18nProvider>
          <HandoffInner />
        </I18nProvider>
      </AIProviderProvider>
    );

    render(<HandoffHarness />);
    const interviewTrigger = screen.getByRole('button', { name: 'AI 创建简历' });
    fireEvent.click(interviewTrigger);

    const interviewDialog = await waitFor(() =>
      screen.getByRole('dialog', { name: 'AI 智能简历访谈' }),
    );
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.click(
      within(interviewDialog.querySelector('header')!).getByRole('button', {
        name: '打开 AI 设置',
      }),
    );
    await waitFor(() => expect(screen.getByRole('dialog', { name: 'AI 服务设置' })).toBeTruthy());
    expect(screen.queryByRole('dialog', { name: 'AI 智能简历访谈' })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'API Base URL' }));
    expect(document.activeElement).not.toBe(interviewTrigger);
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.click(screen.getByRole('button', { name: '关闭 AI 设置' }));
    expect(screen.queryByRole('dialog', { name: 'AI 服务设置' })).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });
});
