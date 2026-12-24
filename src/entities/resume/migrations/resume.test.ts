import { MAX_RESUME_TEXT_LENGTH, MAX_SECTION_ITEMS } from '@shared/lib/limits';
import { isErr } from '@shared/lib/result';
import { describe, expect, it } from 'vitest';

import { RESUME_SCHEMA_VERSION } from '../schema/resume';
import { migrateResume } from './resume';

describe('migrateResume', () => {
  it('migrates legacy resume payloads into the canonical schema', () => {
    const result = migrateResume({
      personal: {
        fullName: 'Legacy User',
      },
      projects: [
        {
          name: 'Legacy Project',
        },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.schemaVersion).toBe(RESUME_SCHEMA_VERSION);
      expect(result.value.projects[0]?.id).toBeTruthy();
      expect(result.value.projects[0]?.highlights).toEqual([]);
      expect(result.value.customSections).toEqual([]);
    }
  });

  it('rejects invalid resume payloads', () => {
    const result = migrateResume({
      personal: 'invalid',
    });

    expect(isErr(result)).toBe(true);
    if (isErr(result)) {
      expect(result.error.code).toBe('INVALID_RESUME');
    }
  });

  it('rejects oversized fields and collection counts', () => {
    const longName = migrateResume({
      personal: { fullName: 'x'.repeat(MAX_RESUME_TEXT_LENGTH + 1) },
    });
    const oversizedCollection = migrateResume({
      personal: {},
      projects: Array.from({ length: MAX_SECTION_ITEMS + 1 }, (_, index) => ({
        name: `p${index}`,
      })),
    });

    expect(isErr(longName)).toBe(true);
    expect(isErr(oversizedCollection)).toBe(true);
  });

  it('rejects invalid schemaVersion (<= 0) and out-of-range photoSize', () => {
    expect(isErr(migrateResume({ schemaVersion: 0, personal: {} }))).toBe(true);
    expect(isErr(migrateResume({ schemaVersion: -1, personal: {} }))).toBe(true);
    expect(
      isErr(
        migrateResume({
          personal: {},
          settings: { personal: { photoSize: -100 } },
        }),
      ),
    ).toBe(true);
    expect(
      isErr(
        migrateResume({
          personal: {},
          settings: { personal: { photoSize: 9999 } },
        }),
      ),
    ).toBe(true);
  });

  it('sanitizes invalid personal.photo values at the normalizer boundary and preserves valid raster data URLs', () => {
    const validPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB';
    const unsafePayloads = [
      'javascript:alert(1)',
      'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
      'https://attacker.example/pixel.png',
    ];

    for (const unsafe of unsafePayloads) {
      const result = migrateResume({ personal: { photo: unsafe } });
      expect(result.ok).toBe(true);
      if (result.ok) {
        expect(result.value.personal.photo).toBe('');
      }
    }

    const validResult = migrateResume({ personal: { photo: validPng } });
    expect(validResult.ok).toBe(true);
    if (validResult.ok) {
      expect(validResult.value.personal.photo).toBe(validPng);
    }
  });

  it('deduplicates duplicate item IDs across collections during normalization', () => {
    const result = migrateResume({
      personal: {
        extras: [
          { id: 'dup', label: 'A', value: '1' },
          { id: 'dup', label: 'B', value: '2' },
        ],
      },
      experience: [
        { id: 'exp-1', company: 'Co A' },
        { id: 'exp-1', company: 'Co B' },
      ],
    });

    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value.experience[0]?.id).toBe('exp-1');
      expect(result.value.experience[1]?.id).not.toBe('exp-1');
      expect(result.value.personal.extras?.[0]?.id).toBe('dup');
      expect(result.value.personal.extras?.[1]?.id).not.toBe('dup');
    }
  });
});
