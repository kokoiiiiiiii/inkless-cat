import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { StudioIcon, studioIconNames } from './StudioIcon';

const phase4bNames = [
  'file',
  'layers',
  'palette',
  'sparkles',
  'settings',
  'moon',
  'sun',
  'arrow-up',
  'arrow-down',
  'check',
  'close',
  'plus',
  'minus',
  'chevron-down',
  'menu',
  'eye',
  'shield',
  'info',
] as const;

describe('StudioIcon', () => {
  it('keeps every Phase 4B icon name available', () => {
    for (const name of phase4bNames) expect(studioIconNames).toContain(name);
  });

  it('has unique icon names', () => {
    expect(new Set(studioIconNames).size).toBe(studioIconNames.length);
  });

  it.each(studioIconNames)('renders "%s" as a decorative, non-focusable SVG path', (name) => {
    const { container } = render(<StudioIcon name={name} />);
    const svg = container.querySelector('svg');
    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    expect(svg?.getAttribute('viewBox')).toBe('0 0 24 24');
    expect(svg?.getAttribute('data-studio-icon')).toBe(name);

    const d = svg?.querySelector('path')?.getAttribute('d') ?? '';
    expect(d.trim().length).toBeGreaterThan(0);
    expect(d).toMatch(/^[Mm]/);
    expect(d).not.toMatch(/NaN|undefined|e-\d/);
  });

  it('keeps the Phase 4B default size and inline box when no size is given', () => {
    const { container } = render(<StudioIcon name="info" />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('20');
    expect(svg?.getAttribute('height')).toBe('20');
    expect(svg?.style.display).toBe('');
  });

  it('renders an explicit size as a non-shrinking block for optical centring', () => {
    const { container } = render(<StudioIcon name="undo" size={15} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('width')).toBe('15');
    expect(svg?.getAttribute('height')).toBe('15');
    expect(svg?.style.display).toBe('block');
    expect(svg?.style.flex).toBe('0 0 auto');
    expect(svg?.getAttribute('stroke')).toBe('currentColor');
    expect(svg?.getAttribute('fill')).toBe('none');
  });

  it('renders the brand spark as a filled mark', () => {
    const { container } = render(<StudioIcon name="brand-spark" size={19} />);
    const svg = container.querySelector('svg');
    expect(svg?.getAttribute('fill')).toBe('currentColor');
    expect(svg?.getAttribute('stroke')).toBe('none');
    expect(svg?.hasAttribute('stroke-width')).toBe(false);
  });
});
