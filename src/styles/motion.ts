// The chrome's motion for code that animates without CSS: the same durations and curves tokens.css sets, so a part
// moved from a script moves as one moved by a transition. The curves are written as the time model stores an easing
// (cubic-bezier, four numbers at most four decimals, ", " between), so a key or a tween can take them as they are.
// The tests hold these to the stylesheet.

/** Every duration of the chrome, in milliseconds (the --pu-duration-* tokens). Under reduced motion the tokens are 0,
 *  but the spinner's, which slows to 1,600: read prefers-reduced-motion and do the same. */
export const DURATIONS = {
  press: 90,
  fast: 140,
  open: 200,
  close: 100,
  sheet: 240,
  sheetClose: 160,
  page: 220,
  pulse: 1600,
  spin: 700,
} as const;

/** The two curves: `out` for everything that moves, `colour` (CSS's own ease) for fills and colours. Nothing in the
 *  chrome overshoots. */
export const EASES = {
  out: 'cubic-bezier(0.22, 1, 0.36, 1)',
  colour: 'cubic-bezier(0.25, 0.1, 0.25, 1)',
} as const;

/** How far what opens and closes grows from and shrinks to (--pu-open-scale, --pu-close-scale), and how far a press
 *  gives in the compact and comfortable scopes (--pu-press-scale; under touch nothing gives). */
export const SCALES = { open: 0.97, close: 0.99, press: 0.97 } as const;
