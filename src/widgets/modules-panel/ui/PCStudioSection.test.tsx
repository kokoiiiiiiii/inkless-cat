import { createEmptyResume, type ResumeCustomSection, type ResumeData } from '@entities/resume';
import { AIResumeEnhancementProvider } from '@features/ai-resume-enhancement';
import { type SectionFocusHandler, useModulesPanelController } from '@features/modules-panel';
import { I18nProvider, LOCALE_KEY } from '@shared/i18n';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { produce } from 'immer';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { FocusedModulesPanel } from './FocusedModulesPanel';

const mockAIProvider = {
  configuration: null,
  isConfigured: false,
  connectionStatus: 'not_configured',
  complete: vi.fn().mockResolvedValue({ content: '' }),
  streamComplete: vi.fn().mockResolvedValue({ content: '' }),
} satisfies Parameters<typeof AIResumeEnhancementProvider>[0]['provider'];

const buildSeededResume = (): ResumeData => {
  const resume = createEmptyResume();
  resume.experience = [
    {
      id: 'exp-1',
      company: 'Acme Tech',
      role: 'Staff Engineer',
      location: 'Shanghai',
      startDate: '2021-01',
      endDate: '2024-06',
      highlights: ['Built design system', 'Reduced build time by 40%'],
    },
  ];
  resume.projects = [
    {
      id: 'proj-1',
      name: 'Inkless Studio',
      role: 'Lead Architect',
      link: 'https://inkless.example.com',
      summary: 'Interactive resume workspace',
      highlights: [],
    },
  ];
  resume.education = [
    {
      id: 'edu-1',
      school: 'Fudan University',
      degree: 'B.S. Computer Science',
      startDate: '2014',
      endDate: '2018',
      details: 'Dean list & honors thesis',
    },
  ];
  resume.skills = [
    {
      id: 'skill-1',
      title: 'Frontend Architecture',
      items: ['TypeScript', 'React', 'CSS Modules'],
    },
  ];
  resume.languages = [{ id: 'lang-1', name: 'English', level: 'Fluent' }];
  resume.awards = [{ id: 'award-1', name: 'Best Hack', issuer: 'Global Conf', year: '2023' }];
  resume.socials = [{ id: 'soc-1', label: 'GitHub', url: 'https://github.com/acme' }];
  resume.interests = [{ id: 'int-1', name: 'Typography' }];
  resume.customSections = [
    {
      id: 'cust-1',
      title: 'Publications',
      mode: 'list',
      items: ['Paper A', 'Paper B'],
      fields: [{ id: 'field-1', label: 'Role', value: 'First Author' }],
      text: 'Long form bio paragraph',
    },
  ];
  return resume;
};

type HarnessProps = {
  initialResume?: ResumeData;
  selectedKey: Parameters<typeof FocusedModulesPanel>[0]['selectedKey'];
  personalPresentation?: 'standard' | 'pc-studio';
  onFieldFocus?: SectionFocusHandler;
  onRemoveCustomSection?: (sectionId: string) => void;
};

const StudioPanelInner = ({
  initialResume,
  selectedKey,
  personalPresentation = 'pc-studio',
  onFieldFocus,
  onRemoveCustomSection,
}: HarnessProps) => {
  const [resume, setResume] = useState<ResumeData>(() => initialResume ?? buildSeededResume());
  const controller = useModulesPanelController({
    resume,
    onChange: (updater) => {
      setResume((prev) => produce(prev, updater));
    },
    onFieldFocus,
    onRemoveCustomSection: (sectionId) => {
      onRemoveCustomSection?.(sectionId);
      setResume((prev) =>
        produce(prev, (draft) => {
          draft.customSections = (draft.customSections ?? []).filter(
            (item) => item.id !== sectionId,
          );
        }),
      );
    },
  });

  return (
    <FocusedModulesPanel
      selectedKey={selectedKey}
      resume={resume}
      controller={controller}
      personalPresentation={personalPresentation}
    />
  );
};

const StudioPanelHarness = (props: HarnessProps) => (
  <I18nProvider>
    <AIResumeEnhancementProvider provider={mockAIProvider}>
      <StudioPanelInner {...props} />
    </AIResumeEnhancementProvider>
  </I18nProvider>
);

describe('PCStudioSection (pc-studio presentation)', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('renders experience in studio presentation with header count, live summary, AI enhance, line count, and focus identity', () => {
    const onFieldFocus = vi.fn();
    const { container } = render(
      <StudioPanelHarness selectedKey="experience" onFieldFocus={onFieldFocus} />,
    );

    const section = container.querySelector('[data-studio-presentation="pc-studio"]');
    expect(section).not.toBeNull();
    expect(screen.getByRole('heading', { name: '工作经历' })).toBeTruthy();
    expect(screen.getByTestId('pc-section-count-experience').textContent).toBe('1');
    expect(screen.getByText('#01')).toBeTruthy();
    expect(screen.getByText('Acme Tech · Staff Engineer')).toBeTruthy();
    expect(screen.getByText('2 行')).toBeTruthy();
    expect(screen.getByRole('button', { name: '为工作经历 · 重点成果打开 AI 润色' })).toBeTruthy();

    const companyInput = container.querySelector(
      '[data-studio-field-id="experience.exp-1.company"]',
    ) as HTMLInputElement;
    fireEvent.focus(companyInput);
    expect(onFieldFocus).toHaveBeenCalledWith('experience', 'exp-1', 'experience.exp-1.company');

    fireEvent.change(companyInput, { target: { value: 'Nova Labs' } });
    expect(screen.getByText('Nova Labs · Staff Engineer')).toBeTruthy();

    const highlightsInput = container.querySelector(
      '[data-studio-field-id="experience.exp-1.highlights"]',
    ) as HTMLTextAreaElement;
    fireEvent.focus(highlightsInput);
    expect(onFieldFocus).toHaveBeenCalledWith('experience', 'exp-1', 'experience.exp-1.highlights');
    fireEvent.change(highlightsInput, { target: { value: 'Line 1\nLine 2\nLine 3' } });
    expect(screen.getByText('3 行')).toBeTruthy();

    for (const field of ['role', 'location', 'startDate', 'endDate']) {
      expect(
        container.querySelector(`[data-studio-field-id="experience.exp-1.${field}"]`),
      ).not.toBeNull();
    }

    fireEvent.click(screen.getByRole('button', { name: '添加' }));
    expect(screen.getByTestId('pc-section-count-experience').textContent).toBe('2');
    expect(screen.getByText('#02')).toBeTruthy();
    expect(screen.getByText('#2')).toBeTruthy();

    const deleteButtons = screen.getAllByRole('button', { name: '删除' });
    fireEvent.click(deleteButtons[0]!);
    expect(screen.getByTestId('pc-section-count-experience').textContent).toBe('1');
  });

  it('renders empty state when standard section has no items and allows adding an item', () => {
    const emptyResume = createEmptyResume();
    emptyResume.experience = [];
    render(<StudioPanelHarness initialResume={emptyResume} selectedKey="experience" />);

    expect(screen.getByTestId('pc-section-count-experience').textContent).toBe('0');
    expect(screen.getByText('暂无内容，点击“添加”开始编辑。')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '添加' }));
    expect(screen.getByTestId('pc-section-count-experience').textContent).toBe('1');
    expect(screen.queryByText('暂无内容，点击“添加”开始编辑。')).toBeNull();
  });

  it('renders projects in studio presentation with link, AI enhance, character count, and field identity', () => {
    const onFieldFocus = vi.fn();
    const { container } = render(
      <StudioPanelHarness selectedKey="projects" onFieldFocus={onFieldFocus} />,
    );

    expect(screen.getByRole('heading', { name: '项目经历' })).toBeTruthy();
    expect(screen.getByText('Inkless Studio · Lead Architect')).toBeTruthy();
    expect(screen.getByRole('button', { name: '为项目简介打开 AI 润色' })).toBeTruthy();
    expect(screen.getByText('28 字符')).toBeTruthy();

    const summaryInput = container.querySelector(
      '[data-studio-field-id="projects.proj-1.summary"]',
    ) as HTMLTextAreaElement;
    fireEvent.focus(summaryInput);
    expect(onFieldFocus).toHaveBeenCalledWith('projects', 'proj-1', 'projects.proj-1.summary');
    fireEvent.change(summaryInput, { target: { value: 'Updated' } });
    expect(screen.getByText('7 字符')).toBeTruthy();
    expect(container.querySelector('[data-studio-field-id="projects.proj-1.link"]')).not.toBeNull();
  });

  it('renders education in studio presentation with school/degree summary, dates, and rich details card', () => {
    const onFieldFocus = vi.fn();
    const { container } = render(
      <StudioPanelHarness selectedKey="education" onFieldFocus={onFieldFocus} />,
    );

    expect(screen.getByRole('heading', { name: '教育背景' })).toBeTruthy();
    expect(screen.getByText('Fudan University · B.S. Computer Science')).toBeTruthy();
    expect(screen.getByText('25 字符')).toBeTruthy();

    const detailsInput = container.querySelector(
      '[data-studio-field-id="education.edu-1.details"]',
    ) as HTMLTextAreaElement;
    fireEvent.focus(detailsInput);
    expect(onFieldFocus).toHaveBeenCalledWith('education', 'edu-1', 'education.edu-1.details');
    for (const field of ['school', 'degree', 'startDate', 'endDate']) {
      expect(
        container.querySelector(`[data-studio-field-id="education.edu-1.${field}"]`),
      ).not.toBeNull();
    }
  });

  it('renders skills with count pill and live preview chips that update on edit and hide when empty', () => {
    const onFieldFocus = vi.fn();
    const { container } = render(
      <StudioPanelHarness selectedKey="skills" onFieldFocus={onFieldFocus} />,
    );

    expect(screen.getByRole('heading', { name: '技能特长' })).toBeTruthy();
    expect(screen.getByText('Frontend Architecture')).toBeTruthy();
    expect(screen.getByText('3 项')).toBeTruthy();

    const chipList = screen.getByRole('list', { name: '条目' });
    expect(within(chipList).getAllByRole('listitem')).toHaveLength(3);
    expect(within(chipList).getByText('TypeScript')).toBeTruthy();

    const itemsInput = container.querySelector(
      '[data-studio-field-id="skills.skill-1.items"]',
    ) as HTMLTextAreaElement;
    fireEvent.focus(itemsInput);
    expect(onFieldFocus).toHaveBeenCalledWith('skills', 'skill-1', 'skills.skill-1.items');
    fireEvent.change(itemsInput, { target: { value: 'Go\nRust' } });
    expect(screen.getByText('2 项')).toBeTruthy();
    expect(
      within(screen.getByRole('list', { name: '条目' })).getAllByRole('listitem'),
    ).toHaveLength(2);

    fireEvent.change(itemsInput, { target: { value: '' } });
    expect(screen.getByText('0 项')).toBeTruthy();
    expect(screen.queryByRole('list', { name: '条目' })).toBeNull();
  });

  it('renders languages, awards, socials, and interests with live summaries and stable studio field IDs', () => {
    const onFieldFocus = vi.fn();
    const cases = [
      {
        key: 'languages' as const,
        summary: 'English · Fluent',
        fields: ['languages.lang-1.name', 'languages.lang-1.level'],
        itemId: 'lang-1',
      },
      {
        key: 'awards' as const,
        summary: 'Best Hack · Global Conf',
        fields: ['awards.award-1.name', 'awards.award-1.issuer', 'awards.award-1.year'],
        itemId: 'award-1',
      },
      {
        key: 'socials' as const,
        summary: 'GitHub',
        fields: ['socials.soc-1.label', 'socials.soc-1.url'],
        itemId: 'soc-1',
      },
      {
        key: 'interests' as const,
        summary: 'Typography',
        fields: ['interests.int-1.name'],
        itemId: 'int-1',
      },
    ];

    for (const testCase of cases) {
      const { container, unmount } = render(
        <StudioPanelHarness selectedKey={testCase.key} onFieldFocus={onFieldFocus} />,
      );
      expect(screen.getByText(testCase.summary)).toBeTruthy();
      for (const fieldId of testCase.fields) {
        const element = container.querySelector(`[data-studio-field-id="${fieldId}"]`);
        expect(element).not.toBeNull();
        fireEvent.focus(element!);
        expect(onFieldFocus).toHaveBeenCalledWith(testCase.key, testCase.itemId, fieldId);
      }
      unmount();
    }
  });

  it('supports English formatting for experience line counts and skills pills', () => {
    localStorage.setItem(LOCALE_KEY, 'en');
    const { unmount } = render(<StudioPanelHarness selectedKey="experience" />);
    expect(screen.getByText('2 lines')).toBeTruthy();
    unmount();

    render(<StudioPanelHarness selectedKey="skills" />);
    expect(screen.getByText('3 skills')).toBeTruthy();
  });

  it('renders CustomSectionEditor in studio presentation across list, fields, and text modes and supports delete', () => {
    const onFieldFocus = vi.fn();
    const onRemoveCustomSection = vi.fn();
    const confirmSpy = vi.spyOn(globalThis, 'confirm').mockReturnValue(true);

    const { container } = render(
      <StudioPanelHarness
        selectedKey="custom:cust-1"
        onFieldFocus={onFieldFocus}
        onRemoveCustomSection={onRemoveCustomSection}
      />,
    );

    expect(container.querySelector('[data-studio-presentation="pc-studio"]')).not.toBeNull();
    expect(screen.getByRole('heading', { name: 'Publications' })).toBeTruthy();

    const titleInput = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.title"]',
    ) as HTMLInputElement;
    fireEvent.focus(titleInput);
    expect(onFieldFocus).toHaveBeenCalledWith(
      'custom:cust-1',
      'cust-1',
      'customSections.cust-1.title',
    );
    fireEvent.change(titleInput, { target: { value: 'Selected Talks' } });
    expect(screen.getByRole('heading', { name: 'Selected Talks' })).toBeTruthy();

    expect(screen.getByText('2 行')).toBeTruthy();
    const listInput = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.items"]',
    ) as HTMLTextAreaElement;
    fireEvent.focus(listInput);
    expect(onFieldFocus).toHaveBeenCalledWith(
      'custom:cust-1',
      'cust-1',
      'customSections.cust-1.items',
    );
    fireEvent.change(listInput, { target: { value: 'Talk 1' } });
    expect(screen.getByText('1 行')).toBeTruthy();

    const modeSelect = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.mode"]',
    ) as HTMLSelectElement;
    fireEvent.change(modeSelect, { target: { value: 'fields' } });

    const fieldLabel = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.fields.field-1.label"]',
    ) as HTMLInputElement;
    const fieldValue = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.fields.field-1.value"]',
    ) as HTMLInputElement;
    expect(fieldLabel).not.toBeNull();
    expect(fieldValue).not.toBeNull();
    fireEvent.focus(fieldValue);
    expect(onFieldFocus).toHaveBeenCalledWith(
      'custom:cust-1',
      'field-1',
      'customSections.cust-1.fields.field-1.value',
    );

    fireEvent.click(screen.getByRole('button', { name: '添加字段' }));
    expect(screen.getByText('#02')).toBeTruthy();

    const removeFieldButtons = screen.getAllByRole('button', { name: '删除字段' });
    fireEvent.click(removeFieldButtons[0]!);
    fireEvent.click(screen.getByRole('button', { name: '删除字段' }));
    expect(screen.getByText('目前没有字段，点击“添加字段”开始编辑。')).toBeTruthy();

    fireEvent.change(modeSelect, { target: { value: 'text' } });
    const textInput = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.text"]',
    ) as HTMLTextAreaElement;
    fireEvent.focus(textInput);
    expect(onFieldFocus).toHaveBeenCalledWith(
      'custom:cust-1',
      'cust-1',
      'customSections.cust-1.text',
    );
    expect(screen.getByText('23 字符')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: '删除模块' }));
    expect(confirmSpy).toHaveBeenCalled();
    expect(onRemoveCustomSection).toHaveBeenCalledWith('cust-1');
  });

  it('renders custom section fallback title when title is empty', () => {
    const resume = buildSeededResume();
    const emptyCustom: ResumeCustomSection = {
      id: 'cust-empty',
      title: '',
      mode: 'list',
      items: [],
      fields: [],
      text: '',
    };
    resume.customSections = [emptyCustom];
    render(<StudioPanelHarness initialResume={resume} selectedKey="custom:cust-empty" />);
    expect(screen.getByRole('heading', { name: '自定义模块' })).toBeTruthy();
  });

  it('keeps standard presentation unchanged when personalPresentation is omitted or standard', () => {
    const onFieldFocus = vi.fn();
    const { container } = render(
      <StudioPanelHarness
        selectedKey="experience"
        personalPresentation="standard"
        onFieldFocus={onFieldFocus}
      />,
    );

    expect(container.querySelector('[data-studio-presentation="pc-studio"]')).toBeNull();
    expect(container.querySelector('[data-studio-field-id]')).toBeNull();
    expect(screen.queryByText('#01')).toBeNull();
    expect(screen.getByRole('textbox', { name: 'highlights' })).toBeTruthy();
    expect(screen.getByRole('button', { name: '为工作经历 · 重点成果打开 AI 润色' })).toBeTruthy();

    const companyInput = screen.getByLabelText('公司');
    fireEvent.focus(companyInput);
    expect(onFieldFocus).toHaveBeenCalledWith('experience', 'exp-1', undefined);
  });

  it('allows entering newlines and blank lines in custom list mode and standard list fields without losing them', () => {
    const { container, rerender } = render(<StudioPanelHarness selectedKey="custom:cust-1" />);

    const customListInput = container.querySelector(
      '[data-studio-field-id="customSections.cust-1.items"]',
    ) as HTMLTextAreaElement;
    fireEvent.change(customListInput, { target: { value: 'Paper A\nPaper B\n' } });
    expect(customListInput.value).toBe('Paper A\nPaper B\n');
    expect(screen.getByText('2 行')).toBeTruthy();

    fireEvent.change(customListInput, { target: { value: 'Paper A\n\nPaper B\nPaper C' } });
    expect(customListInput.value).toBe('Paper A\n\nPaper B\nPaper C');
    expect(screen.getByText('3 行')).toBeTruthy();

    rerender(<StudioPanelHarness selectedKey="experience" />);
    const highlightsInput = container.querySelector(
      '[data-studio-field-id="experience.exp-1.highlights"]',
    ) as HTMLTextAreaElement;
    fireEvent.change(highlightsInput, {
      target: { value: 'Built design system\nReduced build time by 40%\n' },
    });
    expect(highlightsInput.value).toBe('Built design system\nReduced build time by 40%\n');
    expect(screen.getByText('2 行')).toBeTruthy();

    rerender(<StudioPanelHarness selectedKey="skills" />);
    const skillsInput = container.querySelector(
      '[data-studio-field-id="skills.skill-1.items"]',
    ) as HTMLTextAreaElement;
    fireEvent.change(skillsInput, { target: { value: 'TypeScript\nReact\n' } });
    expect(skillsInput.value).toBe('TypeScript\nReact\n');
    expect(screen.getByText('2 项')).toBeTruthy();
  });
});
