import type { CSSProperties, ReactNode } from 'react';

import { cn } from '../../lib/cn';
import type { VariantConfig } from '../../lib/variants';
import type { RegisterSectionRef } from '../../model/useResumePreviewState';

type SectionContainerProps = {
  title: string;
  children: ReactNode;
  sectionKey: string;
  registerSectionRef?: RegisterSectionRef;
  variant: VariantConfig;
  accentStyle?: CSSProperties;
  headingStyle?: CSSProperties;
  className?: string;
};

export const SectionContainer = ({
  title,
  children,
  sectionKey,
  registerSectionRef,
  variant,
  accentStyle,
  headingStyle,
  className,
}: SectionContainerProps) => {
  const handleRef = (node: HTMLElement | null) => {
    if (registerSectionRef) {
      registerSectionRef(sectionKey, '__section__', node);
    }
  };

  return (
    <section ref={handleRef} className={cn('min-w-0 space-y-4', className)}>
      <div className="flex min-w-0 items-center gap-3">
        <span
          className={cn('h-2 w-8 shrink-0 rounded-full', variant.accentBar)}
          style={accentStyle}
        />
        <h3
          className={cn('min-w-0 text-lg font-semibold break-words', variant.sectionHeading)}
          style={headingStyle}
        >
          {title}
        </h3>
      </div>
      <div className="min-w-0 space-y-3">{children}</div>
    </section>
  );
};
