// How a page is looked at: at a desk with a mouse, and as wide as the phones people hold, with a finger; each in light and in dark.

export type Theme = 'light' | 'dark';
export type View = {
  /** 'desk', or how wide it is. */
  size: string;
  width: number;
  height: number;
  /** Drawn pixels to one of the page's. */
  scale: number;
  finger: boolean;
  theme: Theme;
};

const SIZES: readonly Omit<View, 'theme'>[] = [
  { size: 'desk', width: 1280, height: 800, scale: 2, finger: false },
  { size: '360', width: 360, height: 780, scale: 2, finger: true },
  { size: '390', width: 390, height: 844, scale: 2, finger: true },
  { size: '430', width: 430, height: 932, scale: 2, finger: true },
];

/** The eight views, a desk first. */
export const VIEWS: readonly View[] = SIZES.flatMap((one) => (['light', 'dark'] as const).map((theme) => ({ ...one, theme })));
