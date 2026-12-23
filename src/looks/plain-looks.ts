// A few plain looks to begin from. Between them they use every field a look has; each keeps its words at 4.5 : 1 and its
// icon at 3 : 1 on the ground it names (both: on black and on white), which a test holds.
import type { Look, LookFill } from './look.ts';

export type PlainLook = { id: string; name: string; look: Look };

const BASE: Look = {
  v: 1,
  shape: { corners: 'pill', smooth: false, padX: 1.1, padY: 0.6 },
  fills: [],
  border: null,
  ring: null,
  shadows: [],
  glass: null,
  light: { top: 0, edge: 0 },
  words: { size: 15, weight: 550, tracking: 0, caps: false, family: 'sans', colour: '#ffffff' },
  icon: null,
  ground: 'both',
};
const solid = (colour: string, opacity = 1): LookFill => ({ paint: { kind: 'solid', colour }, opacity });
const words = (colour: string, more: Partial<Look['words']> = {}): Look['words'] => ({ ...BASE.words, colour, ...more });

export const PLAIN_LOOKS: readonly PlainLook[] = [
  { id: 'ink', name: 'Ink', look: { ...BASE, fills: [solid('#17171a')], light: { top: 0, edge: 0.1 }, icon: { name: 'arrow-right', side: 'end', colour: '#ffffff', size: 0.95, gap: 0.35 } } },
  {
    id: 'paper',
    name: 'Paper',
    look: {
      ...BASE,
      shape: { corners: 0.65, smooth: true, padX: 1, padY: 0.6 },
      fills: [solid('#ffffff')],
      border: { width: 0.06, paint: { kind: 'solid', colour: '#000000' }, opacity: 0.14, style: 'solid' },
      shadows: [
        { kind: 'drop', x: 0, y: 0.08, blur: 0.15, spread: 0, colour: '#000000', opacity: 0.1 },
        { kind: 'drop', x: 0, y: 0.35, blur: 0.9, spread: -0.2, colour: '#000000', opacity: 0.18 },
      ],
      words: words('#17171a'),
    },
  },
  {
    id: 'outline',
    name: 'Outline',
    look: { ...BASE, border: { width: 0.08, paint: { kind: 'solid', colour: '#17171a' }, opacity: 0.35, style: 'solid' }, words: words('#17171a'), ground: 'light' },
  },
  {
    id: 'dashes',
    name: 'Dashes',
    look: {
      ...BASE,
      shape: { corners: 0.5, smooth: true, padX: 0.9, padY: 0.5 },
      border: { width: 0.09, paint: { kind: 'solid', colour: '#ffffff' }, opacity: 0.5, style: 'dashed' },
      words: words('#ffffff', { size: 14, weight: 500 }),
      icon: { name: 'plus', side: 'start', colour: '#ffffff', size: 0.95, gap: 0.4 },
      ground: 'dark',
    },
  },
  {
    id: 'dusk',
    name: 'Dusk',
    look: {
      ...BASE,
      fills: [{ paint: { kind: 'linear', angle: 100, stops: [[0, '#3b4bd8'], [0.55, '#7a3fd0'], [1, '#b32d8c']] }, opacity: 1 }],
      shadows: [{ kind: 'drop', x: 0, y: 0.3, blur: 1, spread: -0.2, colour: '#7a3fd0', opacity: 0.5 }],
      light: { top: 0, edge: 0.18 },
      words: words('#ffffff', { weight: 600 }),
    },
  },
  {
    id: 'lamp',
    name: 'Lamp',
    look: {
      ...BASE,
      fills: [{ paint: { kind: 'radial', x: 0.5, y: 0, stops: [[0, '#ffe39a'], [1, '#f4a63a']] }, opacity: 1 }],
      shadows: [
        { kind: 'inner', x: 0, y: -0.12, blur: 0.25, spread: 0, colour: '#a14f00', opacity: 0.35 },
        { kind: 'glow', x: 0, y: 0, blur: 1.4, spread: 0, colour: '#f4a63a', opacity: 0.45 },
      ],
      light: { top: 0.2, edge: 0 },
      words: words('#3a1d00', { weight: 650 }),
    },
  },
  {
    id: 'rim',
    name: 'Rim',
    look: {
      ...BASE,
      fills: [solid('#101014')],
      ring: {
        width: 0.12,
        gap: 0.16,
        paint: { kind: 'conic', angle: 200, x: 0.5, y: 0.5, stops: [[0, '#4fd1c5'], [0.35, '#5b7cfa'], [0.7, '#d86adf'], [1, '#4fd1c5']] },
        opacity: 1,
      },
      border: { width: 0.06, paint: { kind: 'linear', angle: 180, stops: [[0, '#ffffff'], [1, '#ffffff00']] }, opacity: 0.35, style: 'solid' },
    },
  },
  {
    id: 'pane',
    name: 'Pane',
    look: {
      ...BASE,
      fills: [solid('#101014', 0.55)],
      border: { width: 0.06, paint: { kind: 'linear', angle: 160, stops: [[0, '#ffffff'], [0.5, '#ffffff33'], [1, '#ffffff99']] }, opacity: 0.45, style: 'solid' },
      glass: { blur: 0.9, saturate: 1.5, brightness: 0.8 },
      ground: 'dark',
    },
  },
  {
    id: 'status',
    name: 'Status',
    look: {
      ...BASE,
      shape: { corners: 'pill', smooth: false, padX: 0.8, padY: 0.45 },
      fills: [solid('#0e3b2a')],
      words: words('#a9f0cd', { size: 12, weight: 500, tracking: 0.06, caps: true, family: 'mono' }),
      icon: { name: 'dot', side: 'start', colour: '#3ddc97', size: 0.38, gap: 0.45 },
    },
  },
  { id: 'round', name: 'Round', look: { ...BASE, shape: { corners: 'circle', smooth: false, padX: 0.6, padY: 0.6 }, fills: [solid('#c8321f')], words: words('#ffffff', { size: 17, weight: 650 }) } },
];
