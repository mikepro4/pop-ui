// A look written out: as the custom properties the plate's one stylesheet reads, as a rule a page can paste, and as JSX.
// Every value is made here from numbers and from hex written here; no text of a look goes through, so whatever a look
// holds it cannot open a declaration, a rule or an element of its own.
import { contrast, parseColour, toHex } from '../colour/colour.ts';
import { LOOK_MOST, type Look, type LookColour, type LookIcon, type LookPaint, type LookShadow } from './look.ts';
import { HOVER, PRESS, stepOf } from './look-sums.ts';

/** A look as custom properties, for an element's style. */
export type LookVars = { [name: `--pu-plate-${string}`]: string };

const num = (n: number, digits = 3): string => String(Number((Number.isFinite(n) ? n : 0).toFixed(digits)) || 0);
const em = (n: number): string => (Number(num(n)) === 0 ? '0' : `${num(n)}em`);
const percent = (n: number): string => `${num(n * 100, 2)}%`;
/** A colour as hex, its opacity taken into it; one that is none is clear. */
function hex(colour: string, opacity = 1): string {
  const read = parseColour(String(colour));
  return read ? toHex({ ...read, a: read.a * Math.min(1, Math.max(0, opacity || 0)) }) : '#00000000';
}

/** A paint as one CSS image. Gradients are mixed in OKLab, so the way between two colours keeps their strength. */
function image(paint: LookPaint, opacity: number): string {
  if (paint.kind === 'solid') return `linear-gradient(${hex(paint.colour, opacity)} 0 0)`;
  const stops = paint.stops.slice(0, LOOK_MOST.stops).map(([at, colour]) => `${hex(colour, opacity)} ${percent(at)}`);
  const list = (stops.length > 1 ? stops : [`${hex(paint.stops[0]?.[1] ?? '', opacity)} 0 0`]).join(', ');
  if (paint.kind === 'linear') return `linear-gradient(${num(paint.angle)}deg in oklab, ${list})`;
  const at = `at ${percent(paint.x)} ${percent(paint.y)}`;
  return paint.kind === 'radial' ? `radial-gradient(${at} in oklab, ${list})` : `conic-gradient(from ${num(paint.angle)}deg ${at} in oklab, ${list})`;
}

const shadow = ({ kind, x, y, blur, spread, colour, opacity }: LookShadow): string =>
  `${kind === 'inner' ? 'inset ' : ''}${kind === 'glow' ? '0 0' : `${em(x)} ${em(y)}`} ${em(Math.max(0, blur))} ${em(spread)} ${hex(colour, opacity)}`;

/** A line's width: a hairline is still one pixel, or its straight edges would vanish while its curves show. */
const lineWidth = (width: number): string => (width > 0 ? `max(var(--pu-plate-hairline), ${em(width)})` : '0px');

/** The two plain grounds a look is tried on when nobody says which one it sits on. */
const GROUNDS = ['#0b0b0c', '#ffffff'] as const;

function step(look: Look, ground: LookColour | undefined, [least, ratio]: readonly [number, number]): string {
  if (ground !== undefined) return stepOf(look, ground, least, ratio);
  const [night, day] = GROUNDS.map((one) => stepOf(look, one, least, ratio)) as [string, string];
  if (night === day) return night;
  const alpha = Math.max(...[night, day].map((one) => parseInt(one.slice(7), 16) / 255));
  // The ground shows through: light on a dark theme and shade on a light one, which is what the theme's ink is.
  return `rgb(var(--pu-ink-rgb, 255 255 255) / ${num(alpha)})`;
}

function focus(ground: LookColour | undefined): string {
  if (ground === undefined) return 'var(--pu-accent)';
  const at = parseColour(String(ground)) ?? { r: 0, g: 0, b: 0, a: 1 };
  return contrast(at, { r: 0, g: 0, b: 0, a: 1 }) < 4.6 ? '#8f7dff' : '#5b45e0';
}

/**
 * The look as the custom properties the plate's rules read. `ground` is the colour it sits on, against which its hover,
 * its press and its focus outline are worked out; left out, they follow the theme.
 */
export function lookVars(look: Look, ground?: LookColour): LookVars {
  const { shape, border, ring, glass, words, light } = look;
  const circle = shape.corners === 'circle';
  const round = typeof shape.corners === 'string';
  const radius = typeof shape.corners === 'number' ? `${num(Math.max(0, shape.corners))}em` : '999em';
  const layers = [
    ...(light.top > 0 ? [`linear-gradient(${hex('#fff', light.top)}, #ffffff00 58%)`] : []),
    ...look.fills.slice(0, LOOK_MOST.fills).map((fill) => image(fill.paint, fill.opacity)),
  ];
  const shadows = [...(light.edge > 0 ? [`inset 0 0 0 max(var(--pu-plate-hairline), 0.06em) ${hex('#fff', light.edge)}`] : []), ...look.shadows.slice(0, LOOK_MOST.shadows).filter((one) => !one.off).map(shadow)];
  const dashed = border?.style === 'dashed' ? (border.paint.kind === 'solid' ? border.paint.colour : (border.paint.stops[0]?.[1] ?? '')) : null;
  const reach = ring && ring.width > 0 ? `calc(${num(Math.max(0, ring.gap))}em + ${lineWidth(ring.width)})` : '0px';
  return {
    '--pu-plate-fills': layers.join(', ') || 'none',
    '--pu-plate-line': border && dashed === null ? image(border.paint, border.opacity) : 'none',
    '--pu-plate-line-width': border && dashed === null ? lineWidth(border.width) : '0px',
    '--pu-plate-dash': border && dashed !== null ? `${lineWidth(border.width)} dashed ${hex(dashed, border.opacity)}` : '0 none',
    '--pu-plate-ring': ring ? image(ring.paint, ring.opacity) : 'none',
    '--pu-plate-ring-width': ring ? lineWidth(ring.width) : '0px',
    '--pu-plate-reach': reach,
    '--pu-plate-shadow': shadows.join(', ') || 'none',
    '--pu-plate-glass': glass ? `blur(${em(Math.max(0, glass.blur))}) saturate(${num(Math.max(0, glass.saturate))}) brightness(${num(Math.max(0, glass.brightness))})` : 'none',
    '--pu-plate-radius': radius,
    '--pu-plate-corner': round || !shape.smooth ? 'round' : 'superellipse(1.6)',
    '--pu-plate-pad-x': `${num(Math.max(0, shape.padX))}em`,
    '--pu-plate-pad-y': circle ? '0px' : `${num(Math.max(0, shape.padY))}em`,
    '--pu-plate-ratio': circle ? '1' : 'auto',
    '--pu-plate-least': circle ? `${num(1.2 + 2 * Math.max(0, shape.padY))}em` : '0',
    '--pu-plate-size': `${num(words.size)}px`,
    '--pu-plate-weight': num(Math.min(1000, Math.max(1, words.weight))),
    '--pu-plate-tracking': `${num(words.tracking)}em`,
    '--pu-plate-case': words.caps ? 'uppercase' : 'none',
    '--pu-plate-face': words.family === 'mono' ? 'var(--pu-font-mono, ui-monospace, monospace)' : 'var(--pu-font-sans, system-ui, sans-serif)',
    '--pu-plate-ink': hex(words.colour),
    '--pu-plate-hover': step(look, ground, HOVER),
    '--pu-plate-down': step(look, ground, PRESS),
    '--pu-plate-focus': focus(ground),
  };
}

/** What Label draws a look's icon, or its dot, by. */
export const iconVars = (icon: LookIcon): Record<string, string> => ({
  '--pu-label-gap': `${num(Math.max(0, icon.gap))}em`,
  '--pu-label-icon': `${num(Math.max(0, icon.size))}em`,
  '--pu-label-icon-ink': hex(icon.colour),
});

/**
 * The plate's stylesheet: the same rules for every look, and the rules lookCss writes. A plate that is a button or a link
 * takes the pointer, the press and the keyboard here; none of it is written in a look.
 */
export const PLATE_RULES = `@property --pu-plate-step {
  syntax: "<color>";
  inherits: false;
  initial-value: transparent;
}

.pu-plate {
  --pu-plate-step: transparent;
  --pu-plate-hairline: 1px;
  position: relative;
  isolation: isolate;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  box-sizing: border-box;
  min-width: var(--pu-plate-least);
  min-height: var(--pu-plate-least);
  aspect-ratio: var(--pu-plate-ratio);
  padding: var(--pu-plate-pad-y) var(--pu-plate-pad-x);
  border: 0;
  border-radius: var(--pu-plate-radius);
  corner-shape: var(--pu-plate-corner);
  background: linear-gradient(var(--pu-plate-step) 0 0), var(--pu-plate-fills);
  box-shadow: var(--pu-plate-shadow);
  -webkit-backdrop-filter: var(--pu-plate-glass);
  backdrop-filter: var(--pu-plate-glass);
  color: var(--pu-plate-ink);
  font: var(--pu-plate-weight) var(--pu-plate-size) / 1.2 var(--pu-plate-face);
  letter-spacing: var(--pu-plate-tracking);
  text-transform: var(--pu-plate-case);
  text-decoration: none;
  print-color-adjust: exact;
}

.pu-plate::before,
.pu-plate::after {
  content: "";
  position: absolute;
  inset: 0;
  box-sizing: border-box;
  padding: var(--pu-plate-line-width);
  border: var(--pu-plate-dash);
  border-radius: inherit;
  corner-shape: inherit;
  background: var(--pu-plate-line) border-box;
  mask: linear-gradient(#000 0 0) content-box exclude, linear-gradient(#000 0 0);
  pointer-events: none;
}

.pu-plate::after {
  inset: calc(-1 * var(--pu-plate-reach));
  padding: var(--pu-plate-ring-width);
  border: 0;
  border-radius: calc(var(--pu-plate-radius) + var(--pu-plate-reach));
  background: var(--pu-plate-ring) border-box;
}

.pu-plate:is(button, a) {
  cursor: pointer;
  user-select: none;
  -webkit-user-select: none;
  -webkit-tap-highlight-color: transparent;
  transition: --pu-plate-step var(--pu-duration-fast, 140ms) ease-out, scale var(--pu-duration-press, 90ms) ease-out;
}

@media (hover: hover) {
  .pu-plate:is(button, a):hover:not(:disabled, [aria-disabled="true"], [aria-busy="true"]) {
    --pu-plate-step: var(--pu-plate-hover);
  }
}

.pu-plate:is(button, a):active:not(:disabled, [aria-disabled="true"], [aria-busy="true"]) {
  --pu-plate-step: var(--pu-plate-down);
  scale: var(--pu-press-scale);
}

.pu-plate:is(button, a):focus-visible {
  box-shadow: var(--pu-plate-shadow);
  outline: 1.5px solid var(--pu-plate-focus);
  outline-offset: calc(var(--pu-plate-reach) + 2px);
}

.pu-plate:is(:disabled, [aria-disabled="true"]) {
  cursor: not-allowed;
  opacity: 0.4;
}

@media (forced-colors: active) {
  .pu-plate {
    background: ButtonFace;
    -webkit-backdrop-filter: none;
    backdrop-filter: none;
    color: ButtonText;
  }

  .pu-plate::before {
    padding: 0;
    border: 1px solid ButtonText;
    background: none;
  }

  .pu-plate::after {
    display: none;
  }
}
`;

/** The look as rules a page can paste, on a class of its own: its custom properties, then the plate's rules. They need
 *  nothing of POP UI. */
export function lookCss(look: Look, ground: LookColour, className = 'look'): string {
  const name = /^[a-z_][a-z0-9_-]*$/i.test(className) ? className : 'look';
  const vars = Object.entries(lookVars(look, ground)).map(([prop, value]) => `  ${prop}: ${value};`);
  return `.${name} {\n  --pu-press-scale: 0.97;\n${vars.join('\n')}\n}\n\n@media (prefers-reduced-motion: reduce) {\n  .${name} {\n    --pu-press-scale: 1;\n  }\n}\n\n${PLATE_RULES.replaceAll('.pu-plate', `.${name}`)}`;
}

/** The look as JSX for Label; `press` adds an onClick. */
export function lookJsx(look: Look, words: string, press = false): string {
  const props = [`look={${JSON.stringify(look)}}`, ...(look.icon && look.icon.name !== 'dot' ? ['iconFor={iconByName}'] : []), ...(press ? ['onClick={() => {}}'] : [])];
  const said = /^[\p{L}\p{N}.,!?+%-]+(?: [\p{L}\p{N}.,!?+%-]+)*$/u.test(words) ? words : `{${JSON.stringify(words)}}`;
  return `<Label ${props.join(' ')}>${said}</Label>`;
}
