import { normalizeResumeSchema, type ResumeData } from '@entities/resume';
import { type AppError, createAppError } from '@shared/lib/errors';
import { err, ok, type Result } from '@shared/lib/result';

export const resumeToJson = (resume: ResumeData): string =>
  JSON.stringify(normalizeResumeSchema(resume, { clone: true }), undefined, 2);

export const downloadBlob = (
  content: string,
  type: string,
  filename: string,
): Result<void, AppError> => {
  let url: string | null = null;
  let link: HTMLAnchorElement | null = null;
  try {
    const blob = new Blob([content], { type });
    url = URL.createObjectURL(blob);
    link = document.createElement('a');
    link.href = url;
    link.download = filename;
    link.rel = 'noopener';
    link.style.display = 'none';
    document.body?.append(link);
    link.click();
    link.remove();
    const revokeTarget = url;
    globalThis.setTimeout(() => {
      URL.revokeObjectURL(revokeTarget);
    }, 1000);
    return ok(void 0);
  } catch (error) {
    link?.remove();
    if (url) {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore secondary revoke errors after download failure.
      }
    }
    return err(
      createAppError('EXPORT_FAILED', `Failed to download "${filename}".`, {
        cause: error,
      }),
    );
  }
};
