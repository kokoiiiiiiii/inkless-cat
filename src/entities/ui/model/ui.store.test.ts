import { createEmptyResume } from '@entities/resume';
import { DEFAULT_TEMPLATE_ID, type ResumeTemplate } from '@entities/template';
import { UI_STORE_PERSIST_KEY } from '@shared/lib/storage';
import { unblockPersistenceWrites } from '@shared/lib/store';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useUIStore } from './ui.store';

const resetUIStoreState = () => {
  unblockPersistenceWrites(UI_STORE_PERSIST_KEY);
  useUIStore.setState({
    theme: 'light',
    templateId: '',
    customTemplates: [],
    templatePanelOpen: false,
    modulePanelOpen: false,
    mobileView: 'editor',
    uiRevision: 0,
  });
  useUIStore.persist?.clearStorage();
};

const mockTemplate: ResumeTemplate = {
  id: 'custom-1',
  name: 'Custom Template',
  description: 'Test template',
  previewStyle: 'modern',
  accentColor: '#2563eb',
  sample: createEmptyResume(),
};

describe('ui store', () => {
  beforeEach(() => {
    resetUIStoreState();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    unblockPersistenceWrites(UI_STORE_PERSIST_KEY);
  });

  it('switches theme and syncs document attributes', () => {
    const { setTheme } = useUIStore.getState();
    setTheme('dark');
    const state = useUIStore.getState();
    expect(state.theme).toBe('dark');
    expect(document.documentElement.classList.contains('dark')).toBe(true);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('handles functional updates for custom templates', () => {
    const { setCustomTemplates } = useUIStore.getState();
    setCustomTemplates((prev) => [...prev, mockTemplate]);
    const state = useUIStore.getState();
    expect(state.customTemplates).toHaveLength(1);
    expect(state.customTemplates[0]?.id).toBe('custom-1');
  });

  it('resets panel states without writing to localStorage', () => {
    const setItemSpy = vi.spyOn(localStorage, 'setItem');
    const { setTemplatePanelOpen, setModulePanelOpen, setMobileView, resetPanels } =
      useUIStore.getState();
    setTemplatePanelOpen(true);
    setModulePanelOpen(true);
    setMobileView('preview');
    resetPanels();

    const state = useUIStore.getState();
    expect(state.templatePanelOpen).toBe(false);
    expect(state.modulePanelOpen).toBe(false);
    expect(state.mobileView).toBe('preview');
    expect(setItemSpy).not.toHaveBeenCalled();
  });

  it('persists ui state to storage', () => {
    const { setTemplateId, setTemplatePanelOpen, setMobileView } = useUIStore.getState();
    setTemplateId('template-123');
    setTemplatePanelOpen(true);
    setMobileView('preview');
    const stored = localStorage.getItem(UI_STORE_PERSIST_KEY);
    expect(stored).not.toBeNull();
    expect(stored ?? '').toContain('template-123');
    expect(stored ?? '').not.toContain('templatePanelOpen');
    expect(stored ?? '').not.toContain('mobileView');
  });

  it('commits replaceUIState atomically in a single storage write and guards dangling templateId', () => {
    useUIStore.getState().setTemplatePanelOpen(true);
    const setItemSpy = vi.spyOn(localStorage, 'setItem');

    useUIStore.getState().replaceUIState({
      theme: 'dark',
      templateId: 'non-existent-dangling-id',
      customTemplates: [mockTemplate],
      resetPanels: true,
      mobileView: 'editor',
    });

    expect(setItemSpy).toHaveBeenCalledTimes(1);
    const state = useUIStore.getState();
    expect(state.theme).toBe('dark');
    expect(state.templateId).toBe(DEFAULT_TEMPLATE_ID);
    expect(state.customTemplates).toHaveLength(1);
    expect(state.templatePanelOpen).toBe(false);
    expect(document.documentElement.dataset.theme).toBe('dark');
  });

  it('keeps valid templates when recovering a same-version state with one invalid template and resets dangling templateId', async () => {
    const raw = JSON.stringify({
      state: {
        theme: 'dark',
        templateId: 'broken',
        customTemplates: [mockTemplate, { id: 'broken', name: 'Broken', sample: null }],
      },
      version: 1,
    });
    localStorage.setItem(UI_STORE_PERSIST_KEY, raw);

    await useUIStore.persist?.rehydrate();

    expect(useUIStore.getState().customTemplates.map((template) => template.id)).toEqual([
      mockTemplate.id,
    ]);
    expect(useUIStore.getState().templateId).toBe(DEFAULT_TEMPLATE_ID);
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBe(raw);

    useUIStore.getState().setTheme('light');
    expect(localStorage.getItem(`${UI_STORE_PERSIST_KEY}/recovery`)).toBe(raw);
  });

  it('restores blank-named templates with a fallback and preserves the original recovery copy', async () => {
    const sample = createEmptyResume();
    sample.personal.fullName = 'Synthetic saved sample';
    const blankNamedTemplate: ResumeTemplate = {
      ...mockTemplate,
      id: 'custom-legacy-blank-name',
      name: '   ',
      accentColor: '#6d28d9',
      previewStyle: 'custom',
      theme: { accent: '#6d28d9', background: '#fffaf0', heading: '#312e81' },
      sample,
    };
    const unaffectedTemplate: ResumeTemplate = {
      ...mockTemplate,
      id: 'custom-unaffected',
      name: 'Unaffected Template',
    };
    const raw = JSON.stringify({
      state: {
        theme: 'light',
        templateId: blankNamedTemplate.id,
        customTemplates: [blankNamedTemplate, unaffectedTemplate],
      },
      version: 1,
    });
    localStorage.setItem(UI_STORE_PERSIST_KEY, raw);

    await useUIStore.persist?.rehydrate();

    const recoveredTemplates = useUIStore.getState().customTemplates;
    expect(recoveredTemplates.map(({ id }) => id)).toEqual([
      blankNamedTemplate.id,
      unaffectedTemplate.id,
    ]);
    expect(recoveredTemplates[0]).toMatchObject({
      name: '未命名模板',
      id: blankNamedTemplate.id,
      sample: { personal: { fullName: 'Synthetic saved sample' } },
      previewStyle: 'custom',
      accentColor: '#6d28d9',
      theme: { background: '#fffaf0', heading: '#312e81' },
    });
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBe(raw);

    useUIStore.getState().setTheme('dark');

    expect(localStorage.getItem(`${UI_STORE_PERSIST_KEY}/recovery`)).toBe(raw);
    const persisted = JSON.parse(localStorage.getItem(UI_STORE_PERSIST_KEY) ?? 'null') as {
      state?: { customTemplates?: Array<{ id: string; name: string }> };
    };
    expect(persisted.state?.customTemplates).toEqual([
      expect.objectContaining({ id: blankNamedTemplate.id, name: '未命名模板' }),
      expect.objectContaining({ id: unaffectedTemplate.id, name: 'Unaffected Template' }),
    ]);
  });

  it('rejects future-version and malformed UI envelopes without overwriting localStorage', async () => {
    const futureRaw = JSON.stringify({
      state: { theme: 'dark', templateId: DEFAULT_TEMPLATE_ID, customTemplates: [] },
      version: 2,
    });
    localStorage.setItem(UI_STORE_PERSIST_KEY, futureRaw);

    await useUIStore.persist?.rehydrate();
    useUIStore.getState().setTheme('light');
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBe(futureRaw);

    unblockPersistenceWrites(UI_STORE_PERSIST_KEY);
    const malformedRaw = '[]';
    localStorage.setItem(UI_STORE_PERSIST_KEY, malformedRaw);

    await useUIStore.persist?.rehydrate();
    useUIStore.getState().setTheme('dark');
    expect(localStorage.getItem(UI_STORE_PERSIST_KEY)).toBe(malformedRaw);
  });
});
