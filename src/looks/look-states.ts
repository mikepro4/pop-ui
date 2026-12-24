// A look in its states: how it is at rest, and what of it is otherwise under the pointer, pressed and off. A state holds
// only what differs, and all else in it is as at rest, whatever rest becomes. Nothing that moves the words is among it
// (their size, their weight, the room round them): a control stands where it stood in all its states. No DOM, no React.
import { lookCss, lookVars, type LookVars } from './look-css.ts';
import { readLook, type Look, type LookColour, type LookFault, type LookFill, type LookLine, type LookShadow } from './look.ts';

export type LookState = 'rest' | 'hover' | 'press' | 'off';

/** What a state has of its own. A field that is left out follows rest. */
export type LookChange = {
  fills?: readonly LookFill[];
  /** null: none, where rest has one. */
  border?: LookLine | null;
  /** Of a look that is a circle this is not read: a circle stays one. */
  corners?: 'pill' | number;
  /** The words' colour, and the icon's where at rest it is the words' own. */
  ink?: LookColour;
  shadows?: readonly LookShadow[];
};

/** `rest` is the whole look; a state left out has nothing of its own. */
export type LookStates = { rest: Look; hover?: LookChange; press?: LookChange; off?: LookChange };

/** The states that can differ from rest, in the order they come to pass. */
export const CHANGED = ['hover', 'press', 'off'] as const;
export const FIELDS = ['fills', 'border', 'corners', 'ink', 'shadows'] as const;

/** A look with something of it otherwise. */
export function withChange(look: Look, change: LookChange): Look {
  const { fills = look.fills, border = look.border, shadows = look.shadows, corners, ink: colour } = change;
  return {
    ...look,
    fills,
    border,
    shadows,
    shape: corners === undefined || look.shape.corners === 'circle' ? look.shape : { ...look.shape, corners },
    words: colour === undefined ? look.words : { ...look.words, colour },
    icon: look.icon && colour !== undefined && look.icon.colour === look.words.colour ? { ...look.icon, colour } : look.icon,
  };
}

/** The whole look in one state: rest, with what that state has of its own. */
export function lookIn(states: LookStates, state: LookState): Look {
  const change = state === 'rest' ? undefined : states[state];
  return change ? withChange(states.rest, change) : states.rest;
}

/**
 * A look's states from what somebody pasted (its JSON as text) or stored (the object), each field checked as readLook checks a
 * look's; or what is wrong. A look alone is read too, as one with nothing of its own in any state.
 */
export function readLookStates(given: unknown): { states: LookStates; fault?: undefined } | { states: null; fault: LookFault } {
  try {
    let json = given;
    if (typeof given === 'string') {
      // What is no JSON, or too long to be read, is refused in readLook's own words.
      const plain = readLook(given);
      if (plain.look) return { states: { rest: plain.look } };
      if (plain.fault.why === 'text') return { states: null, fault: plain.fault };
      json = JSON.parse(given);
    }
    const all = json as Record<string, unknown> | null;
    if (typeof all !== 'object' || !all || !Object.hasOwn(all, 'rest')) {
      const { look, fault } = readLook(json);
      return look ? { states: { rest: look } } : { states: null, fault };
    }
    const rest = readLook(all.rest);
    if (!rest.look) return { states: null, fault: placed('rest', rest.fault) };
    const states: LookStates = { rest: rest.look };
    for (const state of CHANGED) {
      const change = Object.hasOwn(all, state) ? (all[state] as Record<string, unknown> | null) : undefined;
      if (change === undefined) continue;
      if (typeof change !== 'object' || !change || Array.isArray(change)) return { states: null, fault: { field: state, why: 'kind', words: `${state} is not an object.` } };
      const read = readChange(rest.look, change);
      if (read.fault) return { states: null, fault: placed(state, read.fault) };
      if (Object.keys(read.change).length) states[state] = read.change;
    }
    return { states };
  } catch {
    // An object of somebody's own whose fields throw when they are read.
    return { states: null, fault: { field: '', why: 'kind', words: 'The look could not be read.' } };
  }
}

const placed = (state: string, { field, why, words }: LookFault): LookFault => {
  const at = field ? `${state}.${field}` : state;
  return { field: at, why, words: field ? words.replace(field, at) : `${state}: ${words}` };
};

/** Where a state keeps what a look keeps elsewhere. */
const PLACES = { ink: 'words.colour' } as const;
const asGiven = (text: string): string => text.replace('shape.', '').replace(PLACES.ink, 'ink');

/** What a state has of its own, read as the fields of a whole look are: laid over one that is sound. */
function readChange(rest: Look, given: Record<string, unknown>): { change: LookChange; fault?: undefined } | { change?: undefined; fault: LookFault } {
  const own = FIELDS.filter((name) => Object.hasOwn(given, name) && given[name] !== undefined);
  if (own.includes('corners') && given.corners === 'circle') return { fault: { field: 'corners', why: 'kind', words: 'corners is not a number or pill: a state does not become a circle.' } };
  const { corners = rest.shape.corners, ink: colour = rest.words.colour, ...layers } = Object.fromEntries(own.map((name) => [name, given[name]]));
  const { look, fault } = readLook({ ...rest, ...layers, shape: { ...rest.shape, corners }, words: { ...rest.words, colour } });
  if (fault) return { fault: { ...fault, field: asGiven(fault.field), words: asGiven(fault.words) } };
  const whole = { fills: look.fills, border: look.border, corners: look.shape.corners, ink: look.words.colour, shadows: look.shadows };
  return { change: Object.fromEntries(own.map((name) => [name, whole[name]])) as LookChange };
}

/** The states' own properties are not among those a state has: the plate works them out of rest. */
const STEPS = new Set(['--pu-plate-hover', '--pu-plate-down', '--pu-plate-focus']);
/**
 * A look's states in one style, for a plate's element: a property that differs holds its value for each of the four, and
 * the sheet turns on the one of the state it is in (plate.css). A state with a fill of its own takes no step over it, and
 * is not dimmed when it is off.
 */
export function stateVars(states: LookStates, ground?: LookColour): LookVars & { opacity?: number } {
  const [vars, ...others] = (['rest', ...CHANGED] as const).map((state) => [state, lookVars(lookIn(states, state), ground)] as const);
  const all = [vars!, ...others];
  const drawn: LookVars & { opacity?: number } = { ...vars![1] };
  for (const prop of Object.keys(drawn) as (keyof LookVars)[])
    if (!STEPS.has(prop) && others.some(([, one]) => one[prop] !== drawn[prop])) drawn[prop] = all.map(([state, one]) => `var(--pu-plate-at-${state}, ${one[prop]})`).join(' ');
  if (states.hover?.fills) drawn['--pu-plate-hover'] = 'transparent';
  if (states.press?.fills) drawn['--pu-plate-down'] = 'transparent';
  if (states.off?.fills) drawn.opacity = 1;
  return drawn;
}

const LIVE = ':not(:disabled, [aria-disabled="true"], [aria-busy="true"])';

/**
 * The look and its states as rules a page can paste, on a class of its own (lookCss, then a rule for each state that has
 * something of its own). A state answers by itself, as every plate does, until it has a fill of its own.
 */
export function lookStatesCss(states: LookStates, ground: LookColour, className = 'look'): string {
  const base = lookCss(states.rest, ground, className);
  const name = /^\.[^ ]+/.exec(base)![0];
  const rest = lookVars(states.rest, ground);
  const differs = (state: LookState): (keyof LookVars)[] => {
    const vars = lookVars(lookIn(states, state), ground);
    return (Object.keys(vars) as (keyof LookVars)[]).filter((prop) => !STEPS.has(prop) && vars[prop] !== rest[prop]);
  };
  const rules = CHANGED.flatMap((state) => {
    // Pressed, it is under the pointer too: what that state has is put back to rest, unless this one has its own.
    const props = [...new Set([...differs(state), ...(state === 'press' ? differs('hover') : [])])];
    const isPainted = states[state]?.fills !== undefined;
    const wasPainted = state === 'press' && states.hover?.fills !== undefined;
    if (!props.length && !isPainted && !wasPainted) return [];
    const vars = lookVars(lookIn(states, state), ground);
    const lines = props.map((prop) => `  ${prop}: ${vars[prop]};`);
    if (isPainted) lines.push(state === 'off' ? '  opacity: 1;' : '  --pu-plate-step: transparent;');
    else if (wasPainted) lines.push('  --pu-plate-step: var(--pu-plate-down);');
    const at = state === 'off' ? ':is(:disabled, [aria-disabled="true"])' : `:is(button, a):${state === 'hover' ? 'hover' : 'active'}${LIVE}`;
    const rule = `${name}${at} {\n${lines.join('\n')}\n}\n`;
    // What a finger tapped would keep the state until it taps elsewhere.
    return [state === 'hover' ? `@media (hover: hover) {\n${rule.replace(/^(?=.)/gm, '  ')}}\n` : rule];
  });
  return [base, ...rules].join('\n');
}
