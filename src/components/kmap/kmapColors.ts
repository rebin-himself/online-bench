export interface KMapLoopColor {
  lightStroke: string;
  darkStroke: string;
  fill: string;
  cardBorderClass: string;
  badgeClass: string;
  dotClass: string;
}

export const KMAP_LOOP_PALETTE: readonly KMapLoopColor[] = [
  {
    lightStroke: '#0284c7',
    darkStroke: '#38bdf8',
    fill: '#0ea5e9',
    cardBorderClass: 'border-sky-300 dark:border-sky-700/80',
    badgeClass: 'bg-sky-500/15 text-sky-700 dark:text-sky-300',
    dotClass: 'bg-sky-500',
  },
  {
    lightStroke: '#059669',
    darkStroke: '#34d399',
    fill: '#10b981',
    cardBorderClass: 'border-emerald-300 dark:border-emerald-700/80',
    badgeClass: 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
    dotClass: 'bg-emerald-500',
  },
  {
    lightStroke: '#e11d48',
    darkStroke: '#fb7185',
    fill: '#f43f5e',
    cardBorderClass: 'border-rose-300 dark:border-rose-700/80',
    badgeClass: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    dotClass: 'bg-rose-500',
  },
  {
    lightStroke: '#d97706',
    darkStroke: '#fbbf24',
    fill: '#f59e0b',
    cardBorderClass: 'border-amber-300 dark:border-amber-700/80',
    badgeClass: 'bg-amber-500/15 text-amber-700 dark:text-amber-300',
    dotClass: 'bg-amber-500',
  },
  {
    lightStroke: '#7c3aed',
    darkStroke: '#a78bfa',
    fill: '#8b5cf6',
    cardBorderClass: 'border-violet-300 dark:border-violet-700/80',
    badgeClass: 'bg-violet-500/15 text-violet-700 dark:text-violet-300',
    dotClass: 'bg-violet-500',
  },
  {
    lightStroke: '#0891b2',
    darkStroke: '#22d3ee',
    fill: '#06b6d4',
    cardBorderClass: 'border-cyan-300 dark:border-cyan-700/80',
    badgeClass: 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-300',
    dotClass: 'bg-cyan-500',
  },
  {
    lightStroke: '#ea580c',
    darkStroke: '#fb923c',
    fill: '#f97316',
    cardBorderClass: 'border-orange-300 dark:border-orange-700/80',
    badgeClass: 'bg-orange-500/15 text-orange-700 dark:text-orange-300',
    dotClass: 'bg-orange-500',
  },
  {
    lightStroke: '#c026d3',
    darkStroke: '#e879f9',
    fill: '#d946ef',
    cardBorderClass: 'border-fuchsia-300 dark:border-fuchsia-700/80',
    badgeClass: 'bg-fuchsia-500/15 text-fuchsia-700 dark:text-fuchsia-300',
    dotClass: 'bg-fuchsia-500',
  },
];

export function getLoopColor(colorIndex: number): KMapLoopColor {
  return KMAP_LOOP_PALETTE[
    ((colorIndex % KMAP_LOOP_PALETTE.length) + KMAP_LOOP_PALETTE.length) %
      KMAP_LOOP_PALETTE.length
  ];
}
