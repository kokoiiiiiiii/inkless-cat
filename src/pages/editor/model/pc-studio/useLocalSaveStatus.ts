import { useResumeSelector } from '@entities/resume';
import { useUISelector } from '@entities/ui';
import {
  getPersistenceHealth,
  type PersistenceHealthSnapshot,
  subscribePersistenceHealth,
} from '@shared/lib/store';
import { useSyncExternalStore } from 'react';

export type LocalSaveStatus = 'checking' | 'ready' | 'saving' | 'saved' | 'error';
export type DetailedLocalSaveStatus = LocalSaveStatus | 'blocked';

export type LocalSaveDetails = {
  status: LocalSaveStatus;
  detailedStatus: DetailedLocalSaveStatus;
  health: PersistenceHealthSnapshot;
  isBlocked: boolean;
};

const deriveDetailedStatus = (health: PersistenceHealthSnapshot): DetailedLocalSaveStatus => {
  if (health.writesBlocked || health.status === 'blocked') {
    return 'blocked';
  }
  if (
    health.status === 'unavailable' ||
    health.status === 'write_error' ||
    health.hydration === 'error'
  ) {
    return 'error';
  }
  if (health.hydration === 'pending') {
    return 'checking';
  }
  if (health.writeSequence > 0 || health.hasPersistedData) {
    return 'saved';
  }
  return 'ready';
};

export const useLocalSaveDetails = (): LocalSaveDetails => {
  const health = useSyncExternalStore(
    subscribePersistenceHealth,
    getPersistenceHealth,
    getPersistenceHealth,
  );
  // Subscribe to store revisions so components stay reactive if an in-memory revision
  // changes alongside persistence updates without reading or serializing localStorage.
  useResumeSelector((state) => state.workspaceRevision);
  useUISelector((state) => state.uiRevision);

  const detailedStatus = deriveDetailedStatus(health);
  const status: LocalSaveStatus = detailedStatus === 'blocked' ? 'error' : detailedStatus;

  return {
    status,
    detailedStatus,
    health,
    isBlocked: detailedStatus === 'blocked',
  };
};

export const useLocalSaveStatus = (): LocalSaveStatus => useLocalSaveDetails().status;
