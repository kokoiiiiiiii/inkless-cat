import { afterEach, describe, expect, it } from 'vitest';

import {
  acquireBodyScrollLock,
  getActiveBodyScrollLockCount,
  resetBodyScrollLockForTest,
} from './scrollLock';

describe('acquireBodyScrollLock', () => {
  afterEach(() => {
    resetBodyScrollLockForTest();
    document.body.style.overflow = '';
  });

  it('locks body overflow and restores original value on release', () => {
    document.body.style.overflow = 'auto';

    const release = acquireBodyScrollLock();
    expect(document.body.style.overflow).toBe('hidden');
    expect(getActiveBodyScrollLockCount()).toBe(1);

    release();
    expect(document.body.style.overflow).toBe('auto');
    expect(getActiveBodyScrollLockCount()).toBe(0);
  });

  it('ref-counts nested locks and preserves the pre-lock overflow value', () => {
    document.body.style.overflow = 'scroll';

    const releaseOuter = acquireBodyScrollLock();
    const releaseInner = acquireBodyScrollLock();
    expect(document.body.style.overflow).toBe('hidden');
    expect(getActiveBodyScrollLockCount()).toBe(2);

    releaseOuter();
    expect(document.body.style.overflow).toBe('hidden');
    expect(getActiveBodyScrollLockCount()).toBe(1);

    // Calling outer release again must be idempotent and never decrement inner lock
    releaseOuter();
    expect(document.body.style.overflow).toBe('hidden');
    expect(getActiveBodyScrollLockCount()).toBe(1);

    releaseInner();
    expect(document.body.style.overflow).toBe('scroll');
    expect(getActiveBodyScrollLockCount()).toBe(0);
  });

  it('never leaks overflow: hidden if an async handoff target fails to acquire a lock', () => {
    document.body.style.overflow = '';

    const releaseSource = acquireBodyScrollLock();
    expect(document.body.style.overflow).toBe('hidden');

    // Source modal closes and target modal fails to open asynchronously
    releaseSource();
    expect(document.body.style.overflow).toBe('');
    expect(getActiveBodyScrollLockCount()).toBe(0);
  });
});
