import { useI18n } from '@shared/i18n';
import { createAppError } from '@shared/lib/errors';
import { MAX_IMAGE_DIMENSION, MAX_IMAGE_FILE_BYTES, MAX_IMAGE_PIXELS } from '@shared/lib/limits';
import { normalizePhotoDataUrl } from '@shared/lib/urls';
import { useAppFeedback } from '@shared/ui/feedback';
import { ChangeEvent, CSSProperties, useEffect, useRef } from 'react';

type PhotoUploadProps = {
  value?: string;
  candidateName?: string;
  onChange: (value: string) => void;
  onFocus?: () => void;
  size?: number;
  hidden?: boolean;
};

const uploadButtonClass =
  'inline-flex items-center justify-center rounded-full border border-transparent bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-md shadow-brand-500/40 transition hover:-translate-y-0.5 hover:bg-brand-500 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-300 dark:bg-brand-500 dark:hover:bg-brand-400';

const clearButtonClass =
  'inline-flex items-center justify-center rounded-full border border-transparent bg-slate-200/70 px-4 py-2 text-sm font-medium text-slate-600 transition hover:-translate-y-0.5 hover:bg-slate-300/80 focus:outline-hidden focus-visible:ring-2 focus-visible:ring-brand-300 dark:bg-slate-800/70 dark:text-slate-200 dark:hover:bg-slate-700/70';

const PhotoUpload = ({
  value,
  candidateName,
  onChange,
  onFocus,
  size = 144,
  hidden = false,
}: PhotoUploadProps) => {
  const { t } = useI18n();
  const { showError } = useAppFeedback();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const isMountedRef = useRef(true);
  const uploadSeqRef = useRef(0);
  const activeReaderRef = useRef<FileReader | null>(null);
  const photoSource = normalizePhotoDataUrl(value);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
      uploadSeqRef.current += 1;
      activeReaderRef.current?.abort();
      activeReaderRef.current = null;
    };
  }, []);

  const clearInput = () => {
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const isCurrentUpload = (seq: number) => isMountedRef.current && uploadSeqRef.current === seq;

  const handleSelect = () => {
    inputRef.current?.click();
  };

  const handleFileChange = (event: ChangeEvent<HTMLInputElement>) => {
    const { files } = event.target;
    const file = files?.[0];
    if (!file) return;

    uploadSeqRef.current += 1;
    const seq = uploadSeqRef.current;
    activeReaderRef.current?.abort();
    activeReaderRef.current = null;

    if (file.size > MAX_IMAGE_FILE_BYTES) {
      showError(
        createAppError('FILE_TOO_LARGE', t('modules.personal.photo.errors.oversize'), {
          details: { messageKey: 'modules.personal.photo.errors.oversize' },
        }),
      );
      clearInput();
      return;
    }
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.type)) {
      showError(
        createAppError('FILE_READ_FAILED', t('modules.personal.photo.errors.type'), {
          details: { messageKey: 'modules.personal.photo.errors.type' },
        }),
      );
      clearInput();
      return;
    }

    const reader = new FileReader();
    activeReaderRef.current = reader;

    const reportReadError = () => {
      if (!isCurrentUpload(seq)) return;
      activeReaderRef.current = null;
      showError(
        createAppError('FILE_READ_FAILED', t('modules.personal.photo.errors.read'), {
          details: { messageKey: 'modules.personal.photo.errors.read' },
        }),
      );
      clearInput();
    };

    reader.addEventListener('load', () => {
      if (!isCurrentUpload(seq)) return;
      activeReaderRef.current = null;
      const dataUrl =
        typeof reader.result === 'string' ? normalizePhotoDataUrl(reader.result) : undefined;
      if (!dataUrl) {
        reportReadError();
        return;
      }

      const image = new Image();
      image.addEventListener('load', () => {
        if (!isCurrentUpload(seq)) return;
        const hasValidDimensions =
          image.naturalWidth > 0 &&
          image.naturalHeight > 0 &&
          image.naturalWidth <= MAX_IMAGE_DIMENSION &&
          image.naturalHeight <= MAX_IMAGE_DIMENSION &&
          image.naturalWidth * image.naturalHeight <= MAX_IMAGE_PIXELS;
        if (hasValidDimensions) {
          onChange(dataUrl);
        } else {
          showError(
            createAppError('FILE_READ_FAILED', t('modules.personal.photo.errors.dimensions'), {
              details: { messageKey: 'modules.personal.photo.errors.dimensions' },
            }),
          );
        }
        clearInput();
      });
      image.addEventListener('error', () => {
        reportReadError();
      });
      image.src = dataUrl;
    });
    reader.onerror = reportReadError;
    reader.onabort = reportReadError;
    try {
      reader.readAsDataURL(file);
    } catch {
      reportReadError();
    }
  };

  if (hidden) {
    return null;
  }

  const boxStyle: CSSProperties = {
    width: `${size}px`,
    height: `${size}px`,
  };
  const trimmedCandidateName = candidateName?.trim();
  const photoAlt = trimmedCandidateName
    ? t('modules.personal.photo.alt', { name: trimmedCandidateName })
    : t('preview.candidatePhoto');

  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl border border-dashed border-slate-300/80 bg-slate-50/80 p-5 text-center inset-shadow-sm inset-shadow-slate-200/60 dark:border-slate-700/70 dark:bg-slate-900/60 dark:inset-shadow-none">
      <div
        className="relative flex items-center justify-center overflow-hidden rounded-2xl border border-slate-200/70 bg-white shadow-xs dark:border-slate-700 dark:bg-slate-900"
        style={boxStyle}
      >
        {photoSource ? (
          <img src={photoSource} alt={photoAlt} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-slate-400 dark:text-slate-500">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
              className="h-8 w-8"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 16.5v2.25A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75V16.5M16.5 9l-4.5 4.5m0 0L7.5 9m4.5 4.5V3"
              />
            </svg>
            <span className="text-xs">{t('modules.personal.photo.upload')}</span>
          </div>
        )}
      </div>
      <div className="flex flex-col items-center gap-2">
        <button
          type="button"
          className={uploadButtonClass}
          onClick={() => {
            onFocus?.();
            handleSelect();
          }}
        >
          {t('modules.personal.photo.select')}
        </button>
        {value && (
          <button
            type="button"
            className={clearButtonClass}
            onClick={() => {
              uploadSeqRef.current += 1;
              activeReaderRef.current?.abort();
              activeReaderRef.current = null;
              clearInput();
              onFocus?.();
              onChange('');
            }}
          >
            {t('modules.personal.photo.remove')}
          </button>
        )}
        <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
          {t('modules.personal.photo.hint')}
        </p>
      </div>
      <input
        ref={inputRef}
        className="sr-only"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        onChange={handleFileChange}
      />
    </div>
  );
};

export default PhotoUpload;
