import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { BrandLogo } from './index';

describe('BrandLogo', () => {
  it('renders the default mark variant as decorative when no label is provided', () => {
    const { container } = render(<BrandLogo />);
    const svg = container.querySelector('svg');

    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('viewBox')).toBe('0 0 64 64');
    expect(svg?.getAttribute('width')).toBe('36');
    expect(svg?.getAttribute('height')).toBe('36');
    expect(svg?.getAttribute('aria-hidden')).toBe('true');
    expect(svg?.getAttribute('focusable')).toBe('false');
    expect(svg?.hasAttribute('role')).toBe(false);
    expect(svg?.hasAttribute('aria-label')).toBe(false);
    expect(svg?.getAttribute('data-brand-logo')).toBe('mark');

    const gradients = svg?.querySelectorAll('linearGradient') ?? [];
    expect(gradients.length).toBeGreaterThanOrEqual(1);
    const badgeRect = svg?.querySelector('rect');
    expect(badgeRect?.getAttribute('rx')).toBe('16');
    expect(badgeRect?.getAttribute('fill')).toBe(`url(#${gradients[0]?.getAttribute('id')})`);

    const path = svg?.querySelector('path');
    expect(path?.getAttribute('fill')).toBe('#ffffff');
    expect(path?.getAttribute('fill-rule')).toBe('evenodd');
  });

  it('renders the glyph variant without badge plate using currentColor', () => {
    const { container } = render(
      <BrandLogo variant="glyph" size={24} className="text-slate-900" />,
    );
    const svg = container.querySelector('svg');

    expect(svg).not.toBeNull();
    expect(svg?.getAttribute('width')).toBe('24');
    expect(svg?.getAttribute('height')).toBe('24');
    expect(svg?.getAttribute('class')).toBe('text-slate-900');
    expect(svg?.getAttribute('data-brand-logo')).toBe('glyph');
    expect(svg?.querySelector('defs')).toBeNull();
    expect(svg?.querySelector('rect')).toBeNull();

    const path = svg?.querySelector('path');
    expect(path?.getAttribute('fill')).toBe('currentColor');
    expect(path?.getAttribute('fill-rule')).toBe('evenodd');
  });

  it('exposes role="img" and accessible name when label is provided', () => {
    render(<BrandLogo size={40} label="Inkless Cat 标志" />);
    const logo = screen.getByRole('img', { name: 'Inkless Cat 标志' });

    expect(logo.tagName.toLowerCase()).toBe('svg');
    expect(logo.getAttribute('width')).toBe('40');
    expect(logo.getAttribute('height')).toBe('40');
    expect(logo.hasAttribute('aria-hidden')).toBe(false);
  });

  it('generates distinct linearGradient IDs across multiple instances on the same page', () => {
    const { container } = render(
      <div>
        <BrandLogo size={36} />
        <BrandLogo size={40} />
      </div>,
    );

    const gradients = [...container.querySelectorAll('linearGradient')];
    const ids = gradients.map((node) => node.getAttribute('id'));

    expect(ids.length).toBeGreaterThanOrEqual(2);
    expect(ids.every(Boolean)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
  });
});
