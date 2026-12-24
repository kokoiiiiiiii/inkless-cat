/* eslint-disable tailwindcss/no-custom-classname -- PC Studio uses scoped CSS classes defined in pc-studio.css. */
import type { ActiveSectionKey, ResumeData } from '@entities/resume';
import type { TemplateTheme } from '@entities/template';
import type { RegisterSectionRef } from '@features/resume-preview';
import { ResumePreview } from '@features/resume-preview';
import { useI18n } from '@shared/i18n';
import { StudioIcon } from '@shared/ui/icons';
import { useEffect, useState } from 'react';

import {
  PC_PREVIEW_A4_HEIGHT,
  PC_PREVIEW_A4_WIDTH,
  PC_PREVIEW_MAX_ZOOM,
  PC_PREVIEW_MIN_ZOOM,
  usePCPreviewZoom,
} from './usePCPreviewZoom';

const useIsPrintMedia = (): boolean => {
  const [isPrintMedia, setIsPrintMedia] = useState(() =>
    typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia('print').matches : false,
  );

  useEffect(() => {
    const mediaQuery =
      typeof globalThis.matchMedia === 'function' ? globalThis.matchMedia('print') : null;
    const handleMediaChange = (event: MediaQueryListEvent) => {
      setIsPrintMedia(event.matches);
    };
    const handleBeforePrint = () => {
      setIsPrintMedia(true);
    };
    const handleAfterPrint = () => {
      setIsPrintMedia(false);
    };

    if (mediaQuery) {
      setIsPrintMedia(mediaQuery.matches);
      if (typeof mediaQuery.addEventListener === 'function') {
        mediaQuery.addEventListener('change', handleMediaChange);
      }
    }

    globalThis.addEventListener?.('beforeprint', handleBeforePrint);
    globalThis.addEventListener?.('afterprint', handleAfterPrint);

    return () => {
      if (mediaQuery && typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleMediaChange);
      }
      globalThis.removeEventListener?.('beforeprint', handleBeforePrint);
      globalThis.removeEventListener?.('afterprint', handleAfterPrint);
    };
  }, []);

  return isPrintMedia;
};

type ResumePreviewPaneProps = {
  visible: boolean;
  resume: ResumeData;
  activeSections: ActiveSectionKey[];
  registerSectionRef: RegisterSectionRef;
  templateStyle?: string;
  accentColor?: string;
  theme?: TemplateTheme;
  title?: string;
  onFocusPreview?: () => void;
  onReturnToEdit?: () => void;
};

const ResumePreviewPane = ({
  visible,
  resume,
  activeSections,
  registerSectionRef,
  templateStyle,
  accentColor,
  theme,
  title,
  onFocusPreview,
  onReturnToEdit,
}: ResumePreviewPaneProps) => {
  const { t } = useI18n();
  const isPrintMedia = useIsPrintMedia();
  const {
    zoom,
    zoomPercent,
    naturalHeight,
    containerSize,
    scrollRef,
    stageRef,
    paperRef,
    zoomIn,
    zoomOut,
    setManualZoom,
    setFitWidth,
  } = usePCPreviewZoom();

  const isHidden = !visible && !isPrintMedia;
  const stageStyle = isPrintMedia
    ? {
        display: 'block',
        position: 'static' as const,
        width: '100%',
        height: 'auto',
        margin: 0,
      }
    : {
        display: 'block',
        position: 'relative' as const,
        height: naturalHeight * zoom.scale,
        width: PC_PREVIEW_A4_WIDTH * zoom.scale,
        margin: '0 auto',
      };
  const paperStyle = isPrintMedia
    ? {
        position: 'static' as const,
        width: '100%',
        minHeight: 0,
        height: 'auto',
        transform: 'none',
      }
    : {
        position: 'absolute' as const,
        top: 0,
        left: 0,
        width: PC_PREVIEW_A4_WIDTH,
        minHeight: PC_PREVIEW_A4_HEIGHT,
        transform: `scale(${zoom.scale})`,
        transformOrigin: 'top left',
      };

  return (
    <section
      className={`pc-preview-pane ${visible ? '' : 'is-hidden'}`}
      aria-label={t('editor.pcStudio.previewModule')}
      data-testid="pc-preview-pane"
      aria-hidden={isHidden}
      inert={isHidden || undefined}
      data-zoom-mode={zoom.mode}
      data-effective-scale={zoom.scale}
      data-container-width={containerSize.width}
    >
      <div className="pc-preview-toolbar">
        <div>
          <span className="pc-eyebrow">{title || t('editor.pcStudio.livePreview')}</span>
          <strong>{t('editor.pcStudio.a4Live')}</strong>
        </div>
        <div className="pc-preview-controls">
          <button
            type="button"
            onClick={zoomOut}
            disabled={zoomPercent <= PC_PREVIEW_MIN_ZOOM}
            data-testid="pc-preview-zoom-out"
            aria-label={t('editor.pcStudio.zoomOut')}
            title={t('editor.pcStudio.zoomOut')}
          >
            <StudioIcon name="minus" size={14} />
          </button>
          <output data-testid="pc-preview-zoom-value" aria-label={`${zoomPercent}%`}>
            {zoomPercent}%
          </output>
          <button
            type="button"
            onClick={zoomIn}
            disabled={zoomPercent >= PC_PREVIEW_MAX_ZOOM}
            data-testid="pc-preview-zoom-in"
            aria-label={t('editor.pcStudio.zoomIn')}
            title={t('editor.pcStudio.zoomIn')}
          >
            <StudioIcon name="plus" size={14} />
          </button>
          <button
            className="pc-fit-button"
            type="button"
            onClick={() => setManualZoom(1)}
            aria-pressed={zoom.mode === 'MANUAL' && zoomPercent === 100}
            data-testid="pc-preview-zoom-100"
          >
            100%
          </button>
          <button
            className="pc-fit-button"
            type="button"
            onClick={setFitWidth}
            aria-pressed={zoom.mode === 'FIT_WIDTH'}
            data-testid="pc-preview-fit-width"
          >
            {t('editor.pcStudio.fit')}
          </button>
        </div>
        {onFocusPreview && (
          <button
            className="pc-preview-return"
            type="button"
            onClick={onFocusPreview}
            data-testid="pc-preview-focus"
          >
            {t('editor.pcStudio.focusPreview')}
          </button>
        )}
        {onReturnToEdit && (
          <button className="pc-preview-return" type="button" onClick={onReturnToEdit}>
            {t('editor.pcStudio.edit')}
          </button>
        )}
      </div>

      <div className="pc-preview-scroll" ref={scrollRef} style={{ display: 'block' }}>
        <div
          className="pc-preview-stage"
          ref={stageRef}
          style={stageStyle}
          data-testid="pc-preview-stage"
          data-zoom-scale={zoom.scale}
        >
          <div
            className="pc-preview-paper"
            ref={paperRef}
            style={paperStyle}
            data-testid="pc-preview-paper"
          >
            <ResumePreview
              resume={resume}
              activeSections={activeSections}
              registerSectionRef={registerSectionRef}
              templateStyle={templateStyle}
              accentColor={accentColor}
              theme={theme}
            />
          </div>
        </div>
      </div>
    </section>
  );
};

export default ResumePreviewPane;
