import { normalizeResumeSchema } from '@entities/resume';
import type { WorkspaceData } from '@entities/workspace';

export const workspaceToJson = (workspace: WorkspaceData): string =>
  JSON.stringify(
    {
      ...workspace,
      resume: normalizeResumeSchema(workspace.resume, { clone: true }),
    },
    undefined,
    2,
  );
