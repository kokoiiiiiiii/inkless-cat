import { type ActiveSectionKey, createEmptyResume } from '@entities/resume';
import type { ResumeTemplate } from '@entities/template';
import { workspaceToJson } from '@features/export-resume';
import { MAX_TEMPLATE_NAME_LENGTH } from '@shared/lib/limits';
import { isErr } from '@shared/lib/result';
import { describe, expect, it } from 'vitest';

import { createDefaultWorkspace } from '../model/defaults';
import { migrateWorkspace } from './workspace';

const customTemplate: ResumeTemplate = {
  id: 'custom-template',
  name: 'Custom Template',
  previewStyle: 'custom',
  accentColor: '#111827',
  sample: createEmptyResume(),
};

const canonicalize = (value: unknown): unknown => {
  if (Array.isArray(value)) return value.map((item) => canonicalize(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .sort(([left], [right]) => left.localeCompare(right))
        .map(([key, item]) => [key, canonicalize(item)]),
    );
  }
  return value;
};

describe('migrateWorkspace', () => {
  it('round-trips a workspace export', () => {
    const base = createDefaultWorkspace();
    const workspace = {
      ...base,
      theme: 'dark' as const,
      templateId: customTemplate.id,
      customTemplates: [customTemplate],
    };

    const result = migrateWorkspace(JSON.parse(workspaceToJson(workspace)) as unknown);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.theme).toBe('dark');
      expect(result.value.templateId).toBe(customTemplate.id);
      expect(result.value.customTemplates[0]?.name).toBe(customTemplate.name);
      expect(result.value.resume.schemaVersion).toBe(base.resume.schemaVersion);
    }
  });

  it('preserves an explicit empty active section list', () => {
    const workspace = { ...createDefaultWorkspace(), activeSections: [] };
    const result = migrateWorkspace(JSON.parse(workspaceToJson(workspace)) as unknown);

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.value.activeSections).toEqual([]);
  });

  it('round-trips all resume and workspace state while preserving section order', () => {
    const base = createDefaultWorkspace();
    const resume = createEmptyResume();
    resume.personal.fullName = 'Round Trip User';
    resume.personal.summary = 'Summary text';
    resume.projects = [
      {
        id: 'project-1',
        name: 'Round Trip Project',
        role: 'Owner',
        summary: 'Project summary',
        link: 'https://example.com',
        highlights: ['Project highlight'],
      },
    ];
    resume.customSections = [
      {
        id: 'custom-round-trip',
        title: 'Custom module',
        mode: 'fields',
        items: [],
        fields: [{ id: 'field-1', label: 'Key', value: 'Value' }],
        text: '',
      },
    ];
    const template: ResumeTemplate = {
      ...customTemplate,
      sample: resume,
      localizedSamples: { en: resume },
    };
    const workspace = {
      ...base,
      resume,
      activeSections: ['custom:custom-round-trip', 'projects', 'socials'] as ActiveSectionKey[],
      theme: 'dark' as const,
      templateId: template.id,
      customTemplates: [template],
    };

    const result = migrateWorkspace(JSON.parse(workspaceToJson(workspace)) as unknown);

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(canonicalize(result.value)).toEqual(canonicalize(workspace));
      expect(result.value.activeSections).toEqual(workspace.activeSections);
    }
  });

  it('rejects invalid workspace payloads', () => {
    const result = migrateWorkspace({
      version: 1,
      theme: 'dark',
      templateId: 'modern-blue',
    });

    expect(isErr(result)).toBe(true);
    if (isErr(result)) {
      expect(result.error.code).toBe('INVALID_WORKSPACE');
    }
  });

  it('accepts max-length 128-char custom section IDs (135-char custom section keys) and bounds templateId/version', () => {
    const base = createDefaultWorkspace();
    const longId = 'c'.repeat(128);
    const resume = createEmptyResume();
    resume.customSections = [
      {
        id: longId,
        title: 'Long ID Custom Module',
        mode: 'list',
        items: ['Entry 1'],
        fields: [],
        text: '',
      },
    ];
    const sectionKey = `custom:${longId}` as ActiveSectionKey;
    expect(sectionKey).toHaveLength(135);

    const valid = migrateWorkspace({
      ...base,
      resume,
      activeSections: [sectionKey],
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.value.activeSections).toEqual([sectionKey]);
    }

    expect(
      isErr(
        migrateWorkspace({
          ...base,
          templateId: 't'.repeat(129),
        }),
      ),
    ).toBe(true);

    expect(
      isErr(
        migrateWorkspace({
          ...base,
          version: 0,
        }),
      ),
    ).toBe(true);
  });

  it('accepts the schema-valid long-name header pressure fixture', () => {
    const base = createDefaultWorkspace();
    const resume = createEmptyResume();
    resume.personal.fullName = 'Candidate ' + 'W'.repeat(500);
    const template = {
      ...customTemplate,
      name: 'T'.repeat(MAX_TEMPLATE_NAME_LENGTH),
    };
    const result = migrateWorkspace({
      ...base,
      resume,
      templateId: template.id,
      customTemplates: [template],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.resume.personal.fullName).toBe(resume.personal.fullName);
      expect(result.value.customTemplates[0]?.name).toHaveLength(MAX_TEMPLATE_NAME_LENGTH);
    }
  });
});
