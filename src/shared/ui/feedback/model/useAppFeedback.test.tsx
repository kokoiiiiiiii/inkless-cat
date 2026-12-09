import { I18nProvider, useI18n } from '@shared/i18n';
import { createAppError } from '@shared/lib/errors';
import { act, render, renderHook, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FeedbackViewport } from '../ui/FeedbackViewport';
import { useFeedbackActions, useFeedbackStore } from './feedback.store';
import { useAppFeedback } from './useAppFeedback';

const wrapper = ({ children }: { children: ReactNode }) => <I18nProvider>{children}</I18nProvider>;

describe('useAppFeedback', () => {
  beforeEach(() => {
    localStorage.clear();
    useFeedbackStore.getState().clearFeedback();
  });

  it('keeps useFeedbackActions referentially stable across feedback store updates', () => {
    const { result } = renderHook(() => useFeedbackActions());
    const initial = result.current;

    let id = '';
    act(() => {
      id = result.current.pushFeedback({ tone: 'info', message: 'Hello', durationMs: 0 });
    });
    expect(result.current).toBe(initial);

    act(() => {
      result.current.dismissFeedback(id);
    });
    expect(result.current).toBe(initial);
  });

  it('interpolates LIMIT_EXCEEDED with details.limit and never renders raw {limit}', () => {
    const { result } = renderHook(
      () => ({
        feedback: useAppFeedback(),
        i18n: useI18n(),
      }),
      { wrapper },
    );

    act(() => {
      result.current.feedback.showError(
        createAppError('LIMIT_EXCEEDED', '已达到内容上限（{limit}），未应用这次修改。', {
          details: { limit: 20 },
        }),
      );
    });

    let items = useFeedbackStore.getState().items;
    expect(items).toHaveLength(1);
    expect(items[0]?.message).toContain('20');
    expect(items[0]?.message).not.toContain('{limit}');

    act(() => {
      useFeedbackStore.getState().clearFeedback();
      result.current.i18n.setLocale('en');
    });

    act(() => {
      result.current.feedback.showError(
        createAppError('LIMIT_EXCEEDED', '', {
          details: { limit: 20 },
        }),
      );
    });

    items = useFeedbackStore.getState().items;
    expect(items[0]?.message).toBe(
      'The content limit (20) has been reached. This change was not applied.',
    );
    expect(items[0]?.message).not.toContain('{limit}');
  });

  it('falls back gracefully for LIMIT_EXCEEDED without details.limit', () => {
    const { result } = renderHook(() => useAppFeedback(), { wrapper });

    act(() => {
      result.current.showError(
        createAppError('LIMIT_EXCEEDED', '已达到内容上限（{limit}），未应用这次修改。'),
      );
    });
    expect(useFeedbackStore.getState().items[0]?.message).not.toContain('{limit}');
    expect(useFeedbackStore.getState().items[0]?.message.length).toBeGreaterThan(0);

    act(() => {
      useFeedbackStore.getState().clearFeedback();
      result.current.showError(createAppError('LIMIT_EXCEEDED', 'Custom explicit limit notice'));
    });
    expect(useFeedbackStore.getState().items[0]?.message).toBe('Custom explicit limit notice');
  });

  it('prefers details.messageKey and optional details.messageVars over generic error code mapping', () => {
    const { result } = renderHook(() => useAppFeedback(), { wrapper });

    act(() => {
      result.current.showError(
        createAppError('FILE_TOO_LARGE', 'fallback', {
          details: { messageKey: 'modules.personal.photo.errors.oversize' },
        }),
      );
      result.current.showError(
        createAppError('FILE_READ_FAILED', 'fallback', {
          details: { messageKey: 'modules.personal.photo.errors.dimensions' },
        }),
      );
      result.current.showError(
        createAppError('OPERATION_FAILED', 'fallback', {
          details: {
            messageKey: 'common.errors.limitExceeded',
            messageVars: { limit: 12 },
          },
        }),
      );
    });

    const messages = useFeedbackStore.getState().items.map((item) => item.message);
    expect(messages).toEqual([
      '图片大小超过 2MB，请选择更小的文件。',
      '图片尺寸过大，请选择尺寸更小的图片。',
      '已达到内容上限（12），未应用这次修改。',
    ]);
  });

  it('preserves specific pre-translated error.message for generic codes without cause while translating wrapped exceptions', () => {
    const { result } = renderHook(() => useAppFeedback(), { wrapper });

    act(() => {
      result.current.showError(
        createAppError('OPERATION_FAILED', '自定义模板颜色格式不正确，请使用十六进制色值。'),
      );
      result.current.showError(
        createAppError('STORAGE_FAILED', '存储空间不足，请先清理自定义模板。'),
      );
      result.current.showError(
        createAppError('OPERATION_FAILED', 'raw internal exception', {
          cause: new Error('boom'),
        }),
      );
    });

    const messages = useFeedbackStore.getState().items.map((item) => item.message);
    expect(messages).toEqual([
      '自定义模板颜色格式不正确，请使用十六进制色值。',
      '存储空间不足，请先清理自定义模板。',
      '操作失败，之前的数据已恢复。',
    ]);
  });

  it('uses standard ERROR_MESSAGE_KEYS translations for import errors', () => {
    const { result } = renderHook(() => useAppFeedback(), { wrapper });

    act(() => {
      result.current.showError(createAppError('INVALID_JSON', 'raw parse error'));
      result.current.showError(createAppError('INVALID_RESUME', 'raw schema error'));
      result.current.showError(createAppError('FILE_TOO_LARGE', 'raw file size error'));
    });

    const messages = useFeedbackStore.getState().items.map((item) => item.message);
    expect(messages).toEqual([
      '导入失败，文件不是合法的 JSON。',
      '导入失败，简历数据结构不合法。',
      '文件过大，请选择更小的文件。',
    ]);
  });

  it('renders FeedbackViewport above modals with valid action and dismiss buttons', () => {
    const onUndo = vi.fn();
    render(
      <I18nProvider>
        <FeedbackViewport />
      </I18nProvider>,
    );

    act(() => {
      useFeedbackStore.getState().pushFeedback({
        tone: 'info',
        title: '可短暂撤销此操作',
        message: '已删除区块',
        action: { label: '撤销', onClick: onUndo },
        durationMs: 0,
      });
    });

    const status = screen.getByRole('status');
    expect(status.parentElement?.className).toContain('z-[90]');
    const undoBtn = screen.getByRole('button', { name: '撤销' });
    expect(undoBtn.className).not.toContain('border-current/20');
    const dismissBtn = screen.getByRole('button', { name: '关闭提示' });
    expect(dismissBtn.className).not.toContain('text-current/70');
  });
});
