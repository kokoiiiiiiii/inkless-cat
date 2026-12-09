import type { ResumeData } from '@entities/resume';
import { normalizeExternalUrl } from '@shared/lib/urls';

import {
  escapeMarkdownInline,
  escapeMarkdownText,
  formatDateRange,
  formatList,
} from '../../formatters';
import type { IncludePredicate, MarkdownContext } from '../types';

const isNonEmptyString = (value: string | undefined): value is string =>
  typeof value === 'string' && value.trim().length > 0;

export const renderExperienceBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('experience') || !resume.experience?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.workHeading', 'Work Experience');
  const lines = [`## ${escapeMarkdownInline(heading)}`];
  for (const exp of resume.experience) {
    const header = [exp.company, exp.role, exp.location]
      .filter((value) => isNonEmptyString(value))
      .map((value) => escapeMarkdownInline(value))
      .join(ctx.inlineSeparator);
    const dateRange = escapeMarkdownInline(formatDateRange(exp.startDate, exp.endDate));
    const title = header ? `### ${header}` : `### ${escapeMarkdownInline(heading)}`;
    lines.push(dateRange ? `${title}${ctx.leftParen}${dateRange}${ctx.rightParen}` : title);
    const highlights = formatList(exp.highlights);
    if (highlights) {
      lines.push(highlights);
    }
    lines.push('');
  }
  return lines;
};

export const renderProjectsBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('projects') || !resume.projects?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.projectsHeading', 'Projects');
  const projectNameFallback = ctx.translate('exporter.markdown.projectNameFallback', 'Project');
  const projectLinkLabel = ctx.translate('exporter.markdown.projectLinkLabel', 'Project Link');
  const lines = [`## ${escapeMarkdownInline(heading)}`];
  for (const project of resume.projects) {
    const roleSuffix = project.role?.trim()
      ? `${ctx.inlineSeparator}${escapeMarkdownInline(project.role)}`
      : '';
    lines.push(`### ${escapeMarkdownInline(project.name || projectNameFallback)}${roleSuffix}`);
    if (project.summary?.trim()) {
      lines.push(escapeMarkdownText(project.summary));
    }
    const projectUrl = normalizeExternalUrl(project.link);
    if (projectUrl) {
      lines.push(`[${escapeMarkdownInline(projectLinkLabel)}](<${projectUrl}>)`);
    }
    const highlights = formatList(project.highlights);
    if (highlights) {
      lines.push(highlights);
    }
    lines.push('');
  }
  return lines;
};

export const renderEducationBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('education') || !resume.education?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.educationHeading', 'Education');
  const schoolFallback = ctx.translate('exporter.markdown.schoolFallback', 'School');
  const degreeFallback = ctx.translate('exporter.markdown.degreeFallback', 'Degree');
  const lines = [`## ${escapeMarkdownInline(heading)}`];
  for (const edu of resume.education) {
    const dateRange = formatDateRange(edu.startDate, edu.endDate);
    const base =
      `- **${escapeMarkdownInline(edu.school || schoolFallback)}**${ctx.inlineSeparator}${escapeMarkdownInline(
        edu.degree || degreeFallback,
      )}`.trim();
    lines.push(
      dateRange
        ? `${base} ${ctx.leftParen}${escapeMarkdownInline(dateRange)}${ctx.rightParen}`
        : base,
    );

    if (edu.details?.trim()) {
      const escapedDetails = escapeMarkdownText(edu.details.trim()).replaceAll('\n', '\n    ');
      lines.push(`  - ${escapedDetails}`);
    }
    lines.push('');
  }
  return lines;
};

export const renderSkillsBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('skills') || !resume.skills?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.skillsHeading', 'Skills');
  const skillFallback = ctx.translate('exporter.markdown.skillTitleFallback', 'Skill');
  const lines = [`## ${escapeMarkdownInline(heading)}`];
  for (const skill of resume.skills) {
    const content = (skill.items || [])
      .map((item) => (item ? item.trim() : ''))
      .filter(Boolean)
      .join(ctx.listSeparator);
    lines.push(
      `- **${escapeMarkdownInline(skill.title || skillFallback)}**${ctx.colon}${escapeMarkdownInline(content)}`,
    );
  }
  return lines;
};

export const renderLanguagesBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('languages') || !resume.languages?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.languagesHeading', 'Languages');
  const levelFallback = ctx.translate('exporter.markdown.languageLevelFallback', 'Proficiency');
  const nameFallback = ctx.translate('exporter.markdown.languageNameFallback', 'Language');
  const lines = [`## ${escapeMarkdownInline(heading)}`];
  for (const lang of resume.languages) {
    const name = lang.name || nameFallback;
    const level = lang.level || levelFallback;
    lines.push(
      `- ${escapeMarkdownInline(name)} ${ctx.leftParen}${escapeMarkdownInline(level)}${ctx.rightParen}`,
    );
  }
  return lines;
};

export const renderInterestsBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('interests') || !resume.interests?.length) {
    return [];
  }
  const interests = resume.interests
    .map((interest) => interest.name)
    .filter((interest) => isNonEmptyString(interest))
    .map((interest) => escapeMarkdownInline(interest))
    .join(ctx.inlineSeparator);
  if (!interests) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.interestsHeading', 'Interests');
  return [`## ${escapeMarkdownInline(heading)}`, interests];
};

export const renderAwardsBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('awards') || !resume.awards?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.awardsHeading', 'Awards');
  const awardFallback = ctx.translate('exporter.markdown.awardNameFallback', 'Award');
  const lines = [`## ${escapeMarkdownInline(heading)}`];
  for (const award of resume.awards) {
    const suffix = [award.issuer, award.year]
      .filter((value) => isNonEmptyString(value))
      .map((value) => escapeMarkdownInline(value))
      .join(' · ');
    const name = escapeMarkdownInline(award.name || awardFallback);
    lines.push(suffix ? `- ${name} ${ctx.leftParen}${suffix}${ctx.rightParen}` : `- ${name}`);
  }
  return lines;
};
