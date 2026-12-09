let activeBodyScrollLocks = 0;
let savedBodyOverflow: string | null = null;

/**
 * Ref-counted body scroll lock for modals and overlays.
 * Returns an idempotent release function so nested or async modal handoffs
 * never leak `overflow: hidden` on `document.body`.
 */
export const acquireBodyScrollLock = (): (() => void) => {
  if (typeof document === 'undefined' || !document.body) {
    return () => {};
  }

  if (activeBodyScrollLocks === 0) {
    savedBodyOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
  }
  activeBodyScrollLocks += 1;

  let released = false;
  return () => {
    if (released) return;
    released = true;

    if (activeBodyScrollLocks <= 0) {
      return;
    }

    activeBodyScrollLocks -= 1;
    if (activeBodyScrollLocks === 0 && typeof document !== 'undefined' && document.body) {
      document.body.style.overflow = savedBodyOverflow ?? '';
      savedBodyOverflow = null;
    }
  };
};

export const getActiveBodyScrollLockCount = (): number => activeBodyScrollLocks;

export const resetBodyScrollLockForTest = (): void => {
  if (typeof document !== 'undefined' && document.body && activeBodyScrollLocks > 0) {
    document.body.style.overflow = savedBodyOverflow ?? '';
  }
  activeBodyScrollLocks = 0;
  savedBodyOverflow = null;
};
