import { useI18n } from '@shared/i18n';
import { normalizeExternalUrl } from '@shared/lib/urls';

import { cn } from '../../lib/cn';
import { SectionContainer } from '../components/SectionContainer';
import type { ProjectItem, SectionCollectionProps } from './types';

export type ProjectsSectionProps = SectionCollectionProps<ProjectItem>;

export const ProjectsSection = ({
  items: projects,
  visible,
  variant,
  themeStyles,
  registerSectionRef,
  accentStyle,
  setSectionRef,
  accentBulletStyle,
}: ProjectsSectionProps) => {
  const { t } = useI18n();
  if (!visible) return null;

  return (
    <SectionContainer
      title={t('preview.sections.projects')}
      sectionKey="projects"
      registerSectionRef={registerSectionRef}
      accentStyle={accentStyle}
      variant={variant}
      headingStyle={themeStyles.heading}
    >
      <ul className="space-y-4">
        {projects.map((project) => {
          const projectUrl = normalizeExternalUrl(project.link);
          const highlights = Array.isArray(project.highlights)
            ? project.highlights.filter((item) => item && item.trim())
            : [];

          return (
            <li
              key={project.id}
              ref={setSectionRef('projects', project.id)}
              className={cn(
                'min-w-0 rounded-2xl border border-transparent px-4 py-4 text-sm shadow-xs transition hover:-translate-y-0.5 print:shadow-none',
                variant.card,
              )}
              style={themeStyles.card}
            >
              <header className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center sm:justify-between print:flex-row print:items-center print:justify-between">
                <div className="min-w-0">
                  <h4
                    className={cn('text-base font-semibold break-words', variant.heading)}
                    style={themeStyles.heading}
                  >
                    {project.name || t('preview.placeholders.project')}
                  </h4>
                  {project.role && (
                    <p
                      className={cn('text-sm break-words', variant.metaValue)}
                      style={themeStyles.text}
                    >
                      {project.role}
                    </p>
                  )}
                </div>
                {projectUrl && (
                  <a
                    href={projectUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={cn(
                      'min-w-0 text-left text-xs font-semibold tracking-wide break-all underline underline-offset-4 sm:text-right print:block print:text-right',
                      variant.link,
                    )}
                    style={themeStyles.link}
                  >
                    {projectUrl}
                  </a>
                )}
              </header>
              {project.summary && (
                <p
                  className={cn(
                    'mt-2 text-sm leading-6 break-words whitespace-pre-wrap',
                    variant.metaValue,
                  )}
                  style={themeStyles.text}
                >
                  {project.summary}
                </p>
              )}
              {highlights.length > 0 && (
                <ul
                  className={cn('mt-3 space-y-2 text-sm', variant.metaValue)}
                  style={themeStyles.text}
                >
                  {highlights.map((item, index) => (
                    <li
                      key={`${index}-${item}`}
                      data-print-avoid-break="true"
                      className="flex min-w-0 gap-2"
                    >
                      <span
                        className={cn(
                          'mt-[0.4rem] h-1.5 w-1.5 shrink-0 rounded-full',
                          variant.bullet,
                        )}
                        style={accentBulletStyle}
                      />
                      <span className="min-w-0 flex-1 break-words">{item}</span>
                    </li>
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </SectionContainer>
  );
};
