import { useId } from 'react';

export type BrandLogoVariant = 'mark' | 'glyph';

export type BrandLogoProps = {
  size?: number;
  variant?: BrandLogoVariant;
  className?: string;
  label?: string;
};

/**
 * Geometric negative-space silhouette combining upright rounded cat ears, full cheeks,
 * expressive pill eyes, and a precision fountain pen nib (V-point, slit, and breather hole).
 */
const CAT_NIB_PATH = [
  'M 32 18.6',
  'C 35.2 18.6 37.8 18.2 39.4 16.8',
  'L 44.5 11.3',
  'C 46.1 9.6 48.8 10.4 49.4 12.7',
  'C 50.8 18.0 53.2 23.2 53.2 28.2',
  'C 53.2 33.4 50.8 37.4 47.4 40.8',
  'C 42.8 45.4 37.8 50.0 33.1 54.4',
  'L 33.1 40.59',
  'A 3.0 3.0 0 1 0 30.9 40.59',
  'L 30.9 54.4',
  'C 26.2 50.0 21.2 45.4 16.6 40.8',
  'C 13.2 37.4 10.8 33.4 10.8 28.2',
  'C 10.8 23.2 13.2 18.0 14.6 12.7',
  'C 15.2 10.4 17.9 9.6 19.5 11.3',
  'L 24.6 16.8',
  'C 26.2 18.2 28.8 18.6 32 18.6',
  'Z',
  'M 22.6 24.7',
  'A 2.2 2.2 0 0 1 24.8 26.9',
  'L 24.8 28.3',
  'A 2.2 2.2 0 0 1 20.4 28.3',
  'L 20.4 26.9',
  'A 2.2 2.2 0 0 1 22.6 24.7',
  'Z',
  'M 41.4 24.7',
  'A 2.2 2.2 0 0 1 43.6 26.9',
  'L 43.6 28.3',
  'A 2.2 2.2 0 0 1 39.2 28.3',
  'L 39.2 26.9',
  'A 2.2 2.2 0 0 1 41.4 24.7',
  'Z',
].join(' ');

export const BrandLogo = ({ size = 36, variant = 'mark', className, label }: BrandLogoProps) => {
  const uid = useId().replaceAll(':', '');
  const bgGradientId = `inkless-cat-bg-${uid}`;
  const sheenGradientId = `inkless-cat-sheen-${uid}`;
  const accessibleProps = label
    ? ({ role: 'img', 'aria-label': label } as const)
    : ({ 'aria-hidden': 'true' } as const);

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      focusable="false"
      className={className}
      data-brand-logo={variant}
      {...accessibleProps}
    >
      {variant === 'mark' ? (
        <>
          <defs>
            <linearGradient
              id={bgGradientId}
              x1="6"
              y1="2"
              x2="58"
              y2="62"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#4f78ff" />
              <stop offset="52%" stopColor="#315cff" />
              <stop offset="100%" stopColor="#4946e5" />
            </linearGradient>
            <linearGradient
              id={sheenGradientId}
              x1="32"
              y1="0"
              x2="32"
              y2="30"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.16" />
              <stop offset="100%" stopColor="#ffffff" stopOpacity="0" />
            </linearGradient>
          </defs>
          <rect width="64" height="64" rx="16" fill={`url(#${bgGradientId})`} />
          <rect width="64" height="64" rx="16" fill={`url(#${sheenGradientId})`} />
          <rect
            x="0.75"
            y="0.75"
            width="62.5"
            height="62.5"
            rx="15.25"
            stroke="rgba(255,255,255,0.22)"
            strokeWidth="1.5"
          />
          <path d={CAT_NIB_PATH} fill="#ffffff" fillRule="evenodd" />
        </>
      ) : (
        <path d={CAT_NIB_PATH} fill="currentColor" fillRule="evenodd" />
      )}
    </svg>
  );
};
