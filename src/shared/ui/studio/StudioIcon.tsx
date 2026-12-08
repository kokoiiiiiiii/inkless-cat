import type { CSSProperties, SVGProps } from 'react';

/**
 * Every icon is drawn on a 24×24 grid with a uniform 1.75 stroke, round caps
 * and round joins so the whole set reads as one family at 12–20px.
 * Names are listed once here so tests and type-checking can iterate them.
 */
export const studioIconNames = [
  // Phase 4B originals (names and default sizing are stable contracts).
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
  // PC Studio V3 additions.
  'brand-spark',
  'user',
  'briefcase',
  'graduation-cap',
  'folder',
  'sliders',
  'globe',
  'compass',
  'award',
  'link',
  'eye-off',
  'layout-grid',
  'edit',
  'undo',
  'redo',
  'download',
  'log-out',
  'search',
  'map-pin',
  'message-sparkles',
  'alert-triangle',
  'trash',
] as const;

export type StudioIconName = (typeof studioIconNames)[number];

type StudioIconProps = Omit<SVGProps<SVGSVGElement>, 'name'> & {
  name: StudioIconName;
  /**
   * Rendered width/height in CSS pixels. When provided, the icon also becomes a
   * non-shrinking block box so it centres optically inside flex/grid buttons.
   * Omitting it keeps the Phase 4B default (20px, inline box).
   */
  size?: number;
};

/** Rounds to 3 decimals so generated path data never carries float noise. */
const n = (value: number) => +value.toFixed(3);

/** Full circle as a closed path (two half arcs), exact on the 24px grid. */
const circle = (cx: number, cy: number, r: number) =>
  `M${n(cx)} ${n(cy - r)}a${r} ${r} 0 1 1 0 ${n(r * 2)}a${r} ${r} 0 1 1 0 ${n(-r * 2)}Z`;

/** Rounded rectangle as a closed path. */
const roundedRect = (x: number, y: number, w: number, h: number, r: number) => {
  const innerW = n(w - r * 2);
  const innerH = n(h - r * 2);
  return (
    `M${n(x + r)} ${y}h${innerW}a${r} ${r} 0 0 1 ${r} ${r}v${innerH}a${r} ${r} 0 0 1 ${-r} ${r}` +
    `h${-innerW}a${r} ${r} 0 0 1 ${-r} ${-r}v${-innerH}a${r} ${r} 0 0 1 ${r} ${-r}Z`
  );
};

/**
 * Concave four-point sparkle centred on (cx, cy) with tip radius r. Each quarter
 * is the previous one rotated by 90°, so the glyph is perfectly symmetric.
 */
const sparkle = (cx: number, cy: number, r: number) => {
  const a = n(r * 0.075);
  const b = n(r * 0.55);
  const p = n(r - b);
  const q = n(r - a);
  return (
    `M${cx} ${n(cy - r)}c${a} ${b} ${p} ${q} ${r} ${r}` +
    `c${-b} ${a} ${-q} ${p} ${-r} ${r}` +
    `c${-a} ${-b} ${-p} ${-q} ${-r} ${-r}` +
    `c${b} ${-a} ${q} ${-p} ${r} ${-r}Z`
  );
};

const filledIcons: ReadonlySet<StudioIconName> = new Set<StudioIconName>(['brand-spark']);

const paths: Record<StudioIconName, string> = {
  file: 'M7 3.75h6l4.25 4.25v12.25H7z M13 3.75V8h4.25 M9.5 12h5 M9.5 15h5',
  layers: 'm12 3.5 8 4.25-8 4.25-8-4.25z M4 11.5l8 4.25 8-4.25 M4 15.5l8 4.25 8-4.25',
  palette:
    'M12 3.5a8.5 8.5 0 1 0 0 17h1.2a2.3 2.3 0 0 0 1.7-3.8 1.6 1.6 0 0 1 1.2-2.7h.8a3.6 3.6 0 0 0 3.6-3.6A8.5 8.5 0 0 0 12 3.5z M8 10h.01 M11.5 7.5h.01 M15.5 9h.01 M8.5 14.5h.01',
  sparkles: `${sparkle(10, 14, 6)} ${sparkle(17.5, 6.5, 2.75)}`,
  settings:
    'M10.45 5.79L10.56 3.37A8.75 8.75 0 0 1 13.44 3.37L13.55 5.79A6.4 6.4 0 0 1 15.3 6.51L17.08 4.88A8.75 8.75 0 0 1 19.12 6.92L17.49 8.7A6.4 6.4 0 0 1 18.21 10.45L20.63 10.56A8.75 8.75 0 0 1 20.63 13.44L18.21 13.55A6.4 6.4 0 0 1 17.49 15.3L19.12 17.08A8.75 8.75 0 0 1 17.08 19.12L15.3 17.49A6.4 6.4 0 0 1 13.55 18.21L13.44 20.63A8.75 8.75 0 0 1 10.56 20.63L10.45 18.21A6.4 6.4 0 0 1 8.7 17.49L6.92 19.12A8.75 8.75 0 0 1 4.88 17.08L6.51 15.3A6.4 6.4 0 0 1 5.79 13.55L3.37 13.44A8.75 8.75 0 0 1 3.37 10.56L5.79 10.45A6.4 6.4 0 0 1 6.51 8.7L4.88 6.92A8.75 8.75 0 0 1 6.92 4.88L8.7 6.51A6.4 6.4 0 0 1 10.45 5.79Z ' +
    circle(12, 12, 2.75),
  moon: 'M20 15.3A8.5 8.5 0 0 1 8.7 4 8.5 8.5 0 1 0 20 15.3z',
  sun: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2.5v2 M12 19.5v2 M4.5 12h-2 M21.5 12h-2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M18.7 5.3l-1.4 1.4 M6.7 17.3l-1.4 1.4',
  'arrow-up': 'm7 13 5-5 5 5 M12 8v11',
  'arrow-down': 'm7 11 5 5 5-5 M12 16V5',
  check: 'm5 12.5 4.2 4.2L19 7',
  close: 'm6 6 12 12M18 6 6 18',
  plus: 'M12 5v14 M5 12h14',
  minus: 'M5 12h14',
  'chevron-down': 'm6 9 6 6 6-6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  eye: 'M2.5 12s3.5-6 9.5-6 9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  shield: 'M12 3 19 6v5c0 4.7-3 8-7 10-4-2-7-5.3-7-10V6z M9 12l2 2 4-4',
  info: 'M12 11v5 M12 8h.01 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
  'brand-spark':
    'M12 2.5C12.7 7.6 16.4 11.3 21.5 12c-5.1.7-8.8 4.4-9.5 9.5-.7-5.1-4.4-8.8-9.5-9.5 5.1-.7 8.8-4.4 9.5-9.5Z',
  user: `${circle(12, 8, 3.75)} M5 20.25c.6-3.6 3.4-5.75 7-5.75s6.4 2.15 7 5.75`,
  briefcase: `${roundedRect(3.5, 7, 17, 12.5, 2.25)} M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7 M3.5 12.25h17`,
  'graduation-cap':
    'M12 4.5 2.75 9 12 13.5 21.25 9Z M6.5 11.25v4.25c0 1.5 2.5 3 5.5 3s5.5-1.5 5.5-3v-4.25 M21.25 9v5',
  folder:
    'M3.5 7.25A2.25 2.25 0 0 1 5.75 5h3.6l2 2.25h6.9a2.25 2.25 0 0 1 2.25 2.25v7.75a2.25 2.25 0 0 1-2.25 2.25H5.75a2.25 2.25 0 0 1-2.25-2.25Z',
  sliders: `M4 7h8.75 M17.25 7H20 M4 17h2.75 M11.25 17H20 ${circle(15, 7, 2.25)} ${circle(9, 17, 2.25)}`,
  globe: `${circle(12, 12, 8.5)} M3.5 12h17 M12 3.5c2.3 2.3 3.5 5.2 3.5 8.5s-1.2 6.2-3.5 8.5c-2.3-2.3-3.5-5.2-3.5-8.5s1.2-6.2 3.5-8.5Z`,
  compass: `${circle(12, 12, 8.5)} M15.5 8.5l-1.75 5.25-5.25 1.75 1.75-5.25Z`,
  award: `${circle(12, 9, 5.25)} M8.75 13.2 7.5 20.25l4.5-2.5 4.5 2.5-1.25-7.05`,
  link: 'M9.5 14.5l5-5 M11 7.5l1.6-1.6a3.9 3.9 0 0 1 5.5 5.5L16.5 13 M13 16.5l-1.6 1.6a3.9 3.9 0 0 1-5.5-5.5L7.5 11',
  'eye-off':
    'M3.5 3.5l17 17 M10.6 6.1A9.9 9.9 0 0 1 12 6c6 0 9.5 6 9.5 6a16.5 16.5 0 0 1-2.4 3.1 M6.6 6.6C3.9 8.3 2.5 12 2.5 12s3.5 6 9.5 6c1.9 0 3.6-.6 5-1.5 M9.9 9.9a3 3 0 0 0 4.2 4.2',
  'layout-grid': [
    roundedRect(4, 4, 6.5, 6.5, 1.5),
    roundedRect(13.5, 4, 6.5, 6.5, 1.5),
    roundedRect(4, 13.5, 6.5, 6.5, 1.5),
    roundedRect(13.5, 13.5, 6.5, 6.5, 1.5),
  ].join(' '),
  edit: 'M4.5 19.5l1-4L16.25 4.75a2.12 2.12 0 0 1 3 3L8.5 18.5Z M14.5 6.5l3 3 M13 19.5h6.5',
  undo: 'M9 14 4.5 9.5 9 5 M4.5 9.5h10a5 5 0 0 1 0 10H11',
  redo: 'M15 14l4.5-4.5L15 5 M19.5 9.5h-10a5 5 0 0 0 0 10H13',
  download: 'M12 4v11 M7.5 10.5 12 15l4.5-4.5 M5 19.5h14',
  'log-out':
    'M9.5 20H6.25A2.25 2.25 0 0 1 4 17.75V6.25A2.25 2.25 0 0 1 6.25 4H9.5 M15.5 16.5 20 12l-4.5-4.5 M20 12H9.5',
  search: `${circle(10.75, 10.75, 6.25)} M15.5 15.5 20 20`,
  'map-pin': `M12 21c0 0-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z ${circle(12, 10, 2.25)}`,
  'message-sparkles': `M5.75 4.5h12.5a2.25 2.25 0 0 1 2.25 2.25v8.5a2.25 2.25 0 0 1-2.25 2.25H10l-4.25 3.25V17.5a2.25 2.25 0 0 1-2.25-2.25v-8.5A2.25 2.25 0 0 1 5.75 4.5Z ${sparkle(12, 11, 3.25)}`,
  'alert-triangle':
    'M10.3 4.5 2.9 17.25A2 2 0 0 0 4.6 20.25h14.8a2 2 0 0 0 1.7-3L13.7 4.5a1.96 1.96 0 0 0-3.4 0Z M12 9.5v4 M12 17h.01',
  trash:
    'M4.5 6.5h15 M9 6.5V5a1.25 1.25 0 0 1 1.25-1.25h3.5A1.25 1.25 0 0 1 15 5v1.5 M6.5 6.5l.75 11.5A2 2 0 0 0 9.25 20h5.5a2 2 0 0 0 2-2l.75-11.5 M10 10.5v5.5 M14 10.5v5.5',
};

const blockStyle: CSSProperties = { display: 'block', flex: '0 0 auto' };

export const StudioIcon = ({ name, size, style, ...props }: StudioIconProps) => {
  const filled = filledIcons.has(name);
  const dimension = size ?? 20;
  return (
    <svg
      aria-hidden="true"
      data-studio-icon={name}
      fill={filled ? 'currentColor' : 'none'}
      focusable="false"
      height={dimension}
      stroke={filled ? 'none' : 'currentColor'}
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth={filled ? undefined : 1.75}
      style={size === undefined ? style : { ...blockStyle, ...style }}
      viewBox="0 0 24 24"
      width={dimension}
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
};
