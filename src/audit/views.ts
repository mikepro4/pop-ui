// How a page is looked at: at a desk with a mouse, and as wide as the phones people hold, with a finger; each in light and in dark.

export type Theme = 'light' | 'dark';
export type View = {
  /** 'desk', or how wide it is; of a phone on its side, how wide it was upright, and 'turned'. */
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

const inBoth = (sizes: readonly Omit<View, 'theme'>[]): readonly View[] => sizes.flatMap((one) => (['light', 'dark'] as const).map((theme) => ({ ...one, theme })));

/** The eight views, a desk first. */
export const VIEWS = inBoth(SIZES);
/** The phones on their sides: looked at when they are asked for. */
export const TURNED = inBoth(SIZES.filter((one) => one.finger).map((one) => ({ ...one, size: `${one.size} turned`, width: one.height, height: one.width })));

/** What a view is called where it is asked for, and for a program: 390-turned-dark. */
export const nameOf = ({ size, theme }: View): string => `${size.replace(' ', '-')}-${theme}`;
