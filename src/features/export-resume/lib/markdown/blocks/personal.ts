import type { ResumeData } from '@entities/resume';
import { normalizeExternalUrl } from '@shared/lib/urls';

import { escapeMarkdownInline, escapeMarkdownText } from '../../formatters';
import type { IncludePredicate, MarkdownContext } from '../types';

export const renderPersonalBlock = (resume: ResumeData, ctx: MarkdownContext): string[] => {
  const { personal } = resume;
  const nameFallback = ctx.translate('exporter.markdown.nameFallback', 'Name');
  const lines: string[] = [`# ${escapeMarkdownInline(personal.fullName || nameFallback)}`];
  if (personal.title?.trim()) {
    lines.push(`**${escapeMarkdownInline(personal.title)}**`);
  }
  lines.push('');

  const contact = [personal.email, personal.phone, personal.location]
    .map((item) => (item?.trim() ? escapeMarkdownInline(item) : ''))
    .filter(Boolean)
    .join(ctx.inlineSeparator);
  if (contact) {
    lines.push(contact, '');
  }

  const extras = (personal.extras || [])
    .map((item) => {
      const label = typeof item?.label === 'string' ? item.label.trim() : '';
      const value = typeof item?.value === 'string' ? item.value.trim() : '';
      if (!label && !value) return '';
      return label
        ? `${escapeMarkdownInline(label)}${ctx.colon}${escapeMarkdownInline(value)}`
        : escapeMarkdownInline(value);
    })
    .filter(Boolean);

  if (extras.length > 0) {
    lines.push(extras.join(ctx.extrasSeparator), '');
  }

  return lines;
};

export const renderSummaryBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('summary')) {
    return [];
  }
  const summary = resume.personal.summary?.trim();
  if (!summary) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.summaryHeading', 'Summary');
  return [`## ${escapeMarkdownInline(heading)}`, escapeMarkdownText(summary)];
};

export const renderSocialsBlock = (
  resume: ResumeData,
  includeSection: IncludePredicate,
  ctx: MarkdownContext,
): string[] => {
  if (!includeSection('socials') || !resume.socials?.length) {
    return [];
  }
  const heading = ctx.translate('exporter.markdown.socialsHeading', 'Socials & Links');
  const labelFallback = ctx.translate('exporter.markdown.socialsLabelFallback', 'Platform');
  const itemLines: string[] = [];
  for (const social of resume.socials) {
    const rawLabel = social.label?.trim() ?? '';
    const safeUrl = normalizeExternalUrl(social.url);
    if (!safeUrl && !rawLabel) {
      continue;
    }
    const label = escapeMarkdownInline(rawLabel || labelFallback);
    if (safeUrl) {
      itemLines.push(`- ${label}${ctx.colon}${escapeMarkdownText(safeUrl)}`);
    } else {
      itemLines.push(`- ${label}`);
    }
  }
  if (itemLines.length === 0) {
    return [];
  }
  return [`## ${escapeMarkdownInline(heading)}`, ...itemLines];
};
