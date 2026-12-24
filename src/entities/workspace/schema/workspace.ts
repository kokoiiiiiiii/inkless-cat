import { MAX_CUSTOM_TEMPLATES } from '@shared/lib/limits';
import { z } from 'zod';

import {
  CUSTOM_SECTION_PREFIX,
  type CustomSectionKey,
  sectionOrder,
} from '../../module/lib/sections';
import { resumeInputSchema, resumeSchema } from '../../resume/schema/resume';
import { resumeTemplateInputSchema, resumeTemplateSchema } from '../../template/schema/template';

export const WORKSPACE_SCHEMA_VERSION = 1 as const;
const MAX_ENTITY_ID_LENGTH = 128;

const standardSectionKeySchema = z.enum(sectionOrder);
const customSectionKeySchema = z
  .string()
  .max(CUSTOM_SECTION_PREFIX.length + MAX_ENTITY_ID_LENGTH)
  .regex(/^custom:.+$/u)
  .refine((value): value is CustomSectionKey => value.startsWith(CUSTOM_SECTION_PREFIX));

export const activeSectionKeySchema = z.union([standardSectionKeySchema, customSectionKeySchema]);
export const themeModeSchema = z.enum(['light', 'dark']);

export const workspaceInputSchema = z
  .object({
    version: z.number().int().min(1).optional(),
    resume: resumeInputSchema,
    activeSections: z
      .array(activeSectionKeySchema)
      .max(sectionOrder.length + 50)
      .optional(),
    theme: themeModeSchema.optional(),
    templateId: z.string().max(MAX_ENTITY_ID_LENGTH).optional(),
    customTemplates: z.array(resumeTemplateInputSchema).max(MAX_CUSTOM_TEMPLATES).optional(),
  })
  .strip();

export const workspaceSchema = z
  .object({
    version: z.literal(WORKSPACE_SCHEMA_VERSION),
    resume: resumeSchema,
    activeSections: z.array(activeSectionKeySchema).max(sectionOrder.length + 50),
    theme: themeModeSchema,
    templateId: z.string().max(MAX_ENTITY_ID_LENGTH),
    customTemplates: z.array(resumeTemplateSchema).max(MAX_CUSTOM_TEMPLATES),
  })
  .strip();
