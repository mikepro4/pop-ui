// POP UI's interface icons as data, with no React: every icon's drawing on the 16 px grid, by name. Each icon is
// its own export, so a bundle keeps only those it names; ICON_PATHS holds them all, for a page that looks icons up by
// name. iconMarkup (markup.ts) writes one as an SVG string; the React components (icons.ts) draw the same paths.
//
// The drawing standard: a 16 × 16 grid with a 1 px margin; a 1.5 px line with round caps and joins; every straight
// edge that runs along an axis placed so that the edges of its 1.5 px line, or of a solid shape, fall on half
// pixels, so it is crisp at 2× and half crisp at 1×. The tests hold every icon to it.

/**
 * One icon's drawing. `line` is drawn by the line alone; `solid` is filled and drawn by the line too (a solid mark
 * whose edge is the line's); `fill` is filled with no line (shapes set on whole and half pixels).
 */
export type IconPaths = { readonly line?: string; readonly solid?: string; readonly fill?: string };

export const alignBottomPaths: IconPaths = { fill: 'M1.5 13H14.5V14H1.5ZM4 3H6A0.5 0.5 0 0 1 6.5 3.5V10.5A0.5 0.5 0 0 1 6 11H4A0.5 0.5 0 0 1 3.5 10.5V3.5A0.5 0.5 0 0 1 4 3ZM10 6H12A0.5 0.5 0 0 1 12.5 6.5V10.5A0.5 0.5 0 0 1 12 11H10A0.5 0.5 0 0 1 9.5 10.5V6.5A0.5 0.5 0 0 1 10 6Z' };
export const alignCentrePaths: IconPaths = { fill: 'M8 1.5H9V14.5H8ZM3.5 3.5H13.5A0.5 0.5 0 0 1 14 4V6A0.5 0.5 0 0 1 13.5 6.5H3.5A0.5 0.5 0 0 1 3 6V4A0.5 0.5 0 0 1 3.5 3.5ZM5.5 9.5H11.5A0.5 0.5 0 0 1 12 10V12A0.5 0.5 0 0 1 11.5 12.5H5.5A0.5 0.5 0 0 1 5 12V10A0.5 0.5 0 0 1 5.5 9.5Z' };
export const alignLeftPaths: IconPaths = { fill: 'M2 1.5H3V14.5H2ZM5.5 3.5H12.5A0.5 0.5 0 0 1 13 4V6A0.5 0.5 0 0 1 12.5 6.5H5.5A0.5 0.5 0 0 1 5 6V4A0.5 0.5 0 0 1 5.5 3.5ZM5.5 9.5H9.5A0.5 0.5 0 0 1 10 10V12A0.5 0.5 0 0 1 9.5 12.5H5.5A0.5 0.5 0 0 1 5 12V10A0.5 0.5 0 0 1 5.5 9.5Z' };
export const alignMiddlePaths: IconPaths = { fill: 'M1.5 8H14.5V9H1.5ZM4 3H6A0.5 0.5 0 0 1 6.5 3.5V13.5A0.5 0.5 0 0 1 6 14H4A0.5 0.5 0 0 1 3.5 13.5V3.5A0.5 0.5 0 0 1 4 3ZM10 5H12A0.5 0.5 0 0 1 12.5 5.5V11.5A0.5 0.5 0 0 1 12 12H10A0.5 0.5 0 0 1 9.5 11.5V5.5A0.5 0.5 0 0 1 10 5Z' };
export const alignRightPaths: IconPaths = { fill: 'M13 1.5H14V14.5H13ZM3.5 3.5H10.5A0.5 0.5 0 0 1 11 4V6A0.5 0.5 0 0 1 10.5 6.5H3.5A0.5 0.5 0 0 1 3 6V4A0.5 0.5 0 0 1 3.5 3.5ZM6.5 9.5H10.5A0.5 0.5 0 0 1 11 10V12A0.5 0.5 0 0 1 10.5 12.5H6.5A0.5 0.5 0 0 1 6 12V10A0.5 0.5 0 0 1 6.5 9.5Z' };
export const alignTopPaths: IconPaths = { fill: 'M1.5 2H14.5V3H1.5ZM4 5H6A0.5 0.5 0 0 1 6.5 5.5V12.5A0.5 0.5 0 0 1 6 13H4A0.5 0.5 0 0 1 3.5 12.5V5.5A0.5 0.5 0 0 1 4 5ZM10 5H12A0.5 0.5 0 0 1 12.5 5.5V9.5A0.5 0.5 0 0 1 12 10H10A0.5 0.5 0 0 1 9.5 9.5V5.5A0.5 0.5 0 0 1 10 5Z' };
export const arrowDownPaths: IconPaths = { line: 'M7.75 3.5V12.5M7.75 12.5L4.25 9M7.75 12.5L11.25 9' };
export const arrowLeftPaths: IconPaths = { line: 'M12.5 7.75H3.5M3.5 7.75L7 4.25M3.5 7.75L7 11.25' };
export const arrowRightPaths: IconPaths = { line: 'M3.5 7.75H12.5M12.5 7.75L9 4.25M12.5 7.75L9 11.25' };
export const arrowUpPaths: IconPaths = { line: 'M7.75 12.5V3.5M7.75 3.5L4.25 7M7.75 3.5L11.25 7' };
export const arrowUpRightPaths: IconPaths = { line: 'M4.75 10.75L10.75 4.75M10.75 4.75H6M10.75 4.75V9.5' };
export const attachPaths: IconPaths = { line: 'M10.75 5.25V10.25A2.75 2.75 0 0 1 5.25 10.25V4.25A1.75 1.75 0 0 1 8.75 4.25V9.75A0.75 0.75 0 0 1 7.25 9.75V5.75' };
export const beatPaths: IconPaths = { line: 'M4.75 13.25H11.25L9.5 2.75H6.5ZM8 10.25L11.5 5' };
export const bellPaths: IconPaths = { line: 'M3.75 10.5V7.25A4 4 0 0 1 11.75 7.25V10.5L12.75 11.75H2.75ZM6.5 13.25H9' };
export const boltPaths: IconPaths = { line: 'M9 1.75L4 8.75H7.5L7 13.75L12 6.75H8.5Z' };
export const bookmarkPaths: IconPaths = { line: 'M5.25 2.75H10.75V13.25L8 9.75L5.25 13.25Z' };
export const bookmarkFilledPaths: IconPaths = { solid: 'M5.25 2.75H10.75V13.25L8 9.75L5.25 13.25Z' };
export const bringForwardPaths: IconPaths = { fill: 'M2 6H3V14H2ZM3 13H10V14H3ZM9 11H10V13H9ZM3 6H5V7H3ZM7 2H13A1 1 0 0 1 14 3V9A1 1 0 0 1 13 10H7A1 1 0 0 1 6 9V3A1 1 0 0 1 7 2Z' };
export const cameraPaths: IconPaths = { line: 'M3.5 4.25H8.5A1.75 1.75 0 0 1 10.25 6V10A1.75 1.75 0 0 1 8.5 11.75H3.5A1.75 1.75 0 0 1 1.75 10V6A1.75 1.75 0 0 1 3.5 4.25ZM10.25 7.25L14.25 5V11L10.25 8.75', fill: 'M3.6 6.75A0.9 0.9 0 1 0 5.4 6.75A0.9 0.9 0 1 0 3.6 6.75Z' };
export const carouselPaths: IconPaths = { line: 'M5.75 3.25H9.75A1 1 0 0 1 10.75 4.25V11.25A1 1 0 0 1 9.75 12.25H5.75A1 1 0 0 1 4.75 11.25V4.25A1 1 0 0 1 5.75 3.25ZM2.25 4.75V10.75M13.75 4.75V10.75' };
export const chainPaths: IconPaths = { line: 'M6.6 9.4L9.4 6.6M7.4 4.75L8.75 3.4A2.72 2.72 0 0 1 12.6 7.25L11.25 8.6M8.6 11.25L7.25 12.6A2.72 2.72 0 0 1 3.4 8.75L4.75 7.4' };
export const chatPaths: IconPaths = { line: 'M13.5 7.75C13.5 10.5 11.05 12.5 8 12.5C7.25 12.5 6.5 12.4 5.85 12.15L3 13.25L3.65 10.75C2.9 9.95 2.5 8.9 2.5 7.75C2.5 5 4.95 3 8 3C11.05 3 13.5 5 13.5 7.75Z' };
export const checkPaths: IconPaths = { line: 'M3.5 8.5L6.5 11.5L12.5 4.5' };
export const chevronDownPaths: IconPaths = { line: 'M4 6L8 10L12 6' };
export const chevronLeftPaths: IconPaths = { line: 'M10 4L6 8L10 12' };
export const chevronRightPaths: IconPaths = { line: 'M6 4L10 8L6 12' };
export const chevronUpPaths: IconPaths = { line: 'M4 10L8 6L12 10' };
export const clockPaths: IconPaths = { line: 'M2 8A5.75 5.75 0 1 0 13.5 8A5.75 5.75 0 1 0 2 8ZM7.75 4.75V8L10 9.5' };
export const closePaths: IconPaths = { line: 'M4 4L12 12M12 4L4 12' };
export const collapsePaths: IconPaths = { line: 'M12.75 6.25H9.25V2.75M9.25 6.25L13 2.5M2.75 9.25H6.25V12.75M6.25 9.25L2.5 13' };
export const columnsPaths: IconPaths = { line: 'M3.75 2.75H12.25A2 2 0 0 1 14.25 4.75V11.25A2 2 0 0 1 12.25 13.25H3.75A2 2 0 0 1 1.75 11.25V4.75A2 2 0 0 1 3.75 2.75Z', fill: 'M4 4.5H5A0.5 0.5 0 0 1 5.5 5V11A0.5 0.5 0 0 1 5 11.5H4A0.5 0.5 0 0 1 3.5 11V5A0.5 0.5 0 0 1 4 4.5ZM7.5 4.5H8.5A0.5 0.5 0 0 1 9 5V11A0.5 0.5 0 0 1 8.5 11.5H7.5A0.5 0.5 0 0 1 7 11V5A0.5 0.5 0 0 1 7.5 4.5ZM11 4.5H12A0.5 0.5 0 0 1 12.5 5V11A0.5 0.5 0 0 1 12 11.5H11A0.5 0.5 0 0 1 10.5 11V5A0.5 0.5 0 0 1 11 4.5Z' };
export const computerPaths: IconPaths = { line: 'M4 2.75H12A1.25 1.25 0 0 1 13.25 4.043V8.957A1.25 1.25 0 0 1 12 10.25H4A1.25 1.25 0 0 1 2.75 8.957V4.043A1.25 1.25 0 0 1 4 2.75ZM1.75 12.75H14.25' };
export const copyPaths: IconPaths = { line: 'M7.5 6.25H12.5A1.25 1.25 0 0 1 13.75 7.5V12.5A1.25 1.25 0 0 1 12.5 13.75H7.5A1.25 1.25 0 0 1 6.25 12.5V7.5A1.25 1.25 0 0 1 7.5 6.25ZM9.75 6.25V3.5A1.25 1.25 0 0 0 8.5 2.25H3.5A1.25 1.25 0 0 0 2.25 3.5V8.5A1.25 1.25 0 0 0 3.5 9.75H6.25' };
export const cubePaths: IconPaths = { line: 'M7.75 2L12.75 4.8V11.2L7.75 14L2.75 11.2V4.8ZM2.75 4.8L7.75 7.6L12.75 4.8M7.75 7.6V14' };
export const cursorPaths: IconPaths = { line: 'M3.75 2.25V12.25L6.25 9.75L8.25 13.5L9.75 12.75L7.75 9.25H11.25Z' };
export const curvePaths: IconPaths = { line: 'M3.25 12.75C8.25 12.75 7.75 3.25 12.75 3.25', fill: 'M2 12.75A1.25 1.25 0 1 0 4.5 12.75A1.25 1.25 0 1 0 2 12.75ZM11.5 3.25A1.25 1.25 0 1 0 14 3.25A1.25 1.25 0 1 0 11.5 3.25Z' };
export const dangerPaths: IconPaths = { line: 'M2 8A5.75 5.75 0 1 0 13.5 8A5.75 5.75 0 1 0 2 8ZM7.75 5V8.6M7.75 10.8V10.81' };
export const diamondPaths: IconPaths = { line: 'M8 2.4L13.6 8L8 13.6L2.4 8Z' };
export const diamondDotPaths: IconPaths = { line: 'M8 2.4L13.6 8L8 13.6L2.4 8Z', fill: 'M6.6 8A1.4 1.4 0 1 0 9.4 8A1.4 1.4 0 1 0 6.6 8Z' };
export const diamondFilledPaths: IconPaths = { solid: 'M8 2.4L13.6 8L8 13.6L2.4 8Z' };
export const dicePaths: IconPaths = { line: 'M5.75 2.75H10.25A3 3 0 0 1 13.25 5.75V10.25A3 3 0 0 1 10.25 13.25H5.75A3 3 0 0 1 2.75 10.25V5.75A3 3 0 0 1 5.75 2.75Z', fill: 'M4.35 5.5A1.15 1.15 0 1 0 6.65 5.5A1.15 1.15 0 1 0 4.35 5.5ZM6.85 8A1.15 1.15 0 1 0 9.15 8A1.15 1.15 0 1 0 6.85 8ZM9.35 10.5A1.15 1.15 0 1 0 11.65 10.5A1.15 1.15 0 1 0 9.35 10.5Z' };
export const distributeHorizontalPaths: IconPaths = { line: 'M2.75 2.75V13.25M13.25 2.75V13.25', fill: 'M5.5 5H6.5A0.5 0.5 0 0 1 7 5.5V10.5A0.5 0.5 0 0 1 6.5 11H5.5A0.5 0.5 0 0 1 5 10.5V5.5A0.5 0.5 0 0 1 5.5 5ZM9.5 4H10.5A0.5 0.5 0 0 1 11 4.5V11.5A0.5 0.5 0 0 1 10.5 12H9.5A0.5 0.5 0 0 1 9 11.5V4.5A0.5 0.5 0 0 1 9.5 4Z' };
export const distributeVerticalPaths: IconPaths = { line: 'M2.75 2.75H13.25M2.75 13.25H13.25', fill: 'M5.5 5H10.5A0.5 0.5 0 0 1 11 5.5V6.5A0.5 0.5 0 0 1 10.5 7H5.5A0.5 0.5 0 0 1 5 6.5V5.5A0.5 0.5 0 0 1 5.5 5ZM4.5 9H11.5A0.5 0.5 0 0 1 12 9.5V10.5A0.5 0.5 0 0 1 11.5 11H4.5A0.5 0.5 0 0 1 4 10.5V9.5A0.5 0.5 0 0 1 4.5 9Z' };
export const downloadPaths: IconPaths = { line: 'M7.75 2.75V9.75M4.75 7L7.75 10L10.75 7M2.75 12.75H12.75' };
export const dropPaths: IconPaths = { line: 'M8 2.5C8 2.5 4 6.7 4 9.5A4 4 0 0 0 12 9.5C12 6.7 8 2.5 8 2.5ZM6.25 9.75A1.75 1.75 0 0 0 7.75 11.5' };
export const easeHoldPaths: IconPaths = { line: 'M2.25 12.75H10.75V5.25', solid: 'M10.75 1.75L12.5 3.5L10.75 5.25L9 3.5Z' };
export const easeSpringPaths: IconPaths = { line: 'M2.75 13.25C4.75 13.25 5.25 2.75 7.5 2.75C9.25 2.75 9 6.5 10.75 6.5C12 6.5 12 5.25 13.25 5.25' };
export const easeStepsPaths: IconPaths = { line: 'M2.75 13.25H5.75V10.25H8.75V7.25H11.75V4.25H13.25' };
export const expandPaths: IconPaths = { line: 'M3.25 12.75L12.75 3.25M8.75 3.25H12.75V7.25M3.25 8.75V12.75H7.25' };
export const externalPaths: IconPaths = { line: 'M9.25 2.75H13.25V6.75M13 3L7.75 8.25M6.5 3.75H4.5A1.75 1.75 0 0 0 2.75 5.5V11.5A1.75 1.75 0 0 0 4.5 13.25H10.5A1.75 1.75 0 0 0 12.25 11.5V9.5' };
export const eyePaths: IconPaths = { line: 'M1.75 8C1.75 8 4 3.75 8 3.75C12 3.75 14.25 8 14.25 8C14.25 8 12 12.25 8 12.25C4 12.25 1.75 8 1.75 8ZM6.25 8A1.75 1.75 0 1 0 9.75 8A1.75 1.75 0 1 0 6.25 8Z' };
export const eyeOffPaths: IconPaths = { line: 'M6.3 4A5.6 5.6 0 0 1 8 3.75C12 3.75 14.25 8 14.25 8A10.4 10.4 0 0 1 12.55 10.2M10.9 11.4A5.6 5.6 0 0 1 8 12.25C4 12.25 1.75 8 1.75 8A10.3 10.3 0 0 1 4.45 4.9M6.75 6.8A1.75 1.75 0 0 0 9.2 9.25M2.75 2.75L13.25 13.25' };
export const eyedropperPaths: IconPaths = { line: 'M9 4.5L11.5 7M8 5.5L10.5 8L5.2 13.3A1.8 1.8 0 0 1 4.1 13.8L2.5 14L2.7 12.4A1.8 1.8 0 0 1 3.2 11.3L8 5.5ZM9 4.5L10.6 2.9A1.77 1.77 0 0 1 13.1 5.4L11.5 7' };
export const filmPaths: IconPaths = { line: 'M4.75 3.25H11.25A2.5 2.5 0 0 1 13.75 5.75V10.25A2.5 2.5 0 0 1 11.25 12.75H4.75A2.5 2.5 0 0 1 2.25 10.25V5.75A2.5 2.5 0 0 1 4.75 3.25Z', fill: 'M6.5 5.5V10.5L10.5 8Z' };
export const filterPaths: IconPaths = { line: 'M2.25 3.25H13.75L9.25 8.75V12.75L6.75 13.75V8.75Z' };
export const fitPaths: IconPaths = { line: 'M2.75 5.75V2.75H5.75M10.25 2.75H13.25V5.75M13.25 10.25V13.25H10.25M5.75 13.25H2.75V10.25' };
export const flagPaths: IconPaths = { line: 'M3.75 13.75V2.75M3.75 3.25H11.75L9.75 6L11.75 8.75H3.75' };
export const folderPaths: IconPaths = { line: 'M1.75 4.5A1.75 1.75 0 0 1 3.5 2.75H5.8C6.3 2.75 6.77 2.95 7.1 3.31L7.95 4.25H12A1.75 1.75 0 0 1 13.75 6V11A1.75 1.75 0 0 1 12 12.75H3.5A1.75 1.75 0 0 1 1.75 11ZM1.75 6.25H13.75' };
export const framePaths: IconPaths = { line: 'M4.75 1.75V13.75M10.75 1.75V13.75M1.75 4.75H13.75M1.75 10.75H13.75' };
export const frameWavesPaths: IconPaths = { line: 'M4.25 2.75H11.75A2 2 0 0 1 13.75 4.75V11.25A2 2 0 0 1 11.75 13.25H4.25A2 2 0 0 1 2.25 11.25V4.75A2 2 0 0 1 4.25 2.75ZM2.5 9.5C4.3 7.1 6.1 7.1 8 9.5C9.9 11.9 11.7 11.9 13.5 9.5M2.5 6.5C4.3 4.1 6.1 4.1 8 6.5C9.9 8.9 11.7 8.9 13.5 6.5' };
export const globePaths: IconPaths = { line: 'M2.25 7.75A5.75 5.75 0 1 0 13.75 7.75A5.75 5.75 0 1 0 2.25 7.75ZM2.25 7.75H13.75M8 2C9.6 3.55 10.4 5.47 10.4 7.75C10.4 10.03 9.6 11.95 8 13.5C6.4 11.95 5.6 10.03 5.6 7.75C5.6 5.47 6.4 3.55 8 2Z' };
export const gridPaths: IconPaths = { line: 'M3.45 2.25H5.55A1.2 1.2 0 0 1 6.75 3.45V5.55A1.2 1.2 0 0 1 5.55 6.75H3.45A1.2 1.2 0 0 1 2.25 5.55V3.45A1.2 1.2 0 0 1 3.45 2.25ZM9.95 2.25H12.05A1.2 1.2 0 0 1 13.25 3.45V5.55A1.2 1.2 0 0 1 12.05 6.75H9.95A1.2 1.2 0 0 1 8.75 5.55V3.45A1.2 1.2 0 0 1 9.95 2.25ZM3.45 8.75H5.55A1.2 1.2 0 0 1 6.75 9.95V12.05A1.2 1.2 0 0 1 5.55 13.25H3.45A1.2 1.2 0 0 1 2.25 12.05V9.95A1.2 1.2 0 0 1 3.45 8.75ZM9.95 8.75H12.05A1.2 1.2 0 0 1 13.25 9.95V12.05A1.2 1.2 0 0 1 12.05 13.25H9.95A1.2 1.2 0 0 1 8.75 12.05V9.95A1.2 1.2 0 0 1 9.95 8.75Z' };
export const gridDensePaths: IconPaths = { fill: 'M2.5 2H4.5A0.5 0.5 0 0 1 5 2.5V4.5A0.5 0.5 0 0 1 4.5 5H2.5A0.5 0.5 0 0 1 2 4.5V2.5A0.5 0.5 0 0 1 2.5 2ZM7 2H9A0.5 0.5 0 0 1 9.5 2.5V4.5A0.5 0.5 0 0 1 9 5H7A0.5 0.5 0 0 1 6.5 4.5V2.5A0.5 0.5 0 0 1 7 2ZM11.5 2H13.5A0.5 0.5 0 0 1 14 2.5V4.5A0.5 0.5 0 0 1 13.5 5H11.5A0.5 0.5 0 0 1 11 4.5V2.5A0.5 0.5 0 0 1 11.5 2ZM2.5 6.5H4.5A0.5 0.5 0 0 1 5 7V9A0.5 0.5 0 0 1 4.5 9.5H2.5A0.5 0.5 0 0 1 2 9V7A0.5 0.5 0 0 1 2.5 6.5ZM7 6.5H9A0.5 0.5 0 0 1 9.5 7V9A0.5 0.5 0 0 1 9 9.5H7A0.5 0.5 0 0 1 6.5 9V7A0.5 0.5 0 0 1 7 6.5ZM11.5 6.5H13.5A0.5 0.5 0 0 1 14 7V9A0.5 0.5 0 0 1 13.5 9.5H11.5A0.5 0.5 0 0 1 11 9V7A0.5 0.5 0 0 1 11.5 6.5ZM2.5 11H4.5A0.5 0.5 0 0 1 5 11.5V13.5A0.5 0.5 0 0 1 4.5 14H2.5A0.5 0.5 0 0 1 2 13.5V11.5A0.5 0.5 0 0 1 2.5 11ZM7 11H9A0.5 0.5 0 0 1 9.5 11.5V13.5A0.5 0.5 0 0 1 9 14H7A0.5 0.5 0 0 1 6.5 13.5V11.5A0.5 0.5 0 0 1 7 11ZM11.5 11H13.5A0.5 0.5 0 0 1 14 11.5V13.5A0.5 0.5 0 0 1 13.5 14H11.5A0.5 0.5 0 0 1 11 13.5V11.5A0.5 0.5 0 0 1 11.5 11Z' };
export const gripPaths: IconPaths = { fill: 'M4.65 3.75A1.1 1.1 0 1 0 6.85 3.75A1.1 1.1 0 1 0 4.65 3.75ZM9.15 3.75A1.1 1.1 0 1 0 11.35 3.75A1.1 1.1 0 1 0 9.15 3.75ZM4.65 8A1.1 1.1 0 1 0 6.85 8A1.1 1.1 0 1 0 4.65 8ZM9.15 8A1.1 1.1 0 1 0 11.35 8A1.1 1.1 0 1 0 9.15 8ZM4.65 12.25A1.1 1.1 0 1 0 6.85 12.25A1.1 1.1 0 1 0 4.65 12.25ZM9.15 12.25A1.1 1.1 0 1 0 11.35 12.25A1.1 1.1 0 1 0 9.15 12.25Z' };
export const groupPaths: IconPaths = { line: 'M2.25 4.25V2.25H4.25M11.75 2.25H13.75V4.25M13.75 11.75V13.75H11.75M4.25 13.75H2.25V11.75', fill: 'M6 5H10A1 1 0 0 1 11 6V10A1 1 0 0 1 10 11H6A1 1 0 0 1 5 10V6A1 1 0 0 1 6 5Z' };
export const handPaths: IconPaths = { line: 'M5.25 8V4A1 1 0 0 1 7.25 4V7M7.25 7V3.25A1 1 0 0 1 9.25 3.25V7M9.25 7V4.25A1 1 0 0 1 11.25 4.25V9C11.25 11.8 9.75 13.5 7.5 13.5C5.9 13.5 5 12.8 4.1 11.3L2.75 8.9A1 1 0 0 1 4.45 7.9L5.25 9' };
export const hashPaths: IconPaths = { line: 'M6.25 2.25L5 13.25M11 2.25L9.75 13.25M3 5.75H13.5M2.5 9.75H13' };
export const heartPaths: IconPaths = { line: 'M8 13.25C8 13.25 2.25 9.85 2.25 5.9C2.25 4.15 3.55 2.75 5.2 2.75C6.4 2.75 7.45 3.45 8 4.5C8.55 3.45 9.6 2.75 10.8 2.75C12.45 2.75 13.75 4.15 13.75 5.9C13.75 9.85 8 13.25 8 13.25Z' };
export const heartFilledPaths: IconPaths = { solid: 'M8 13.25C8 13.25 2.25 9.85 2.25 5.9C2.25 4.15 3.55 2.75 5.2 2.75C6.4 2.75 7.45 3.45 8 4.5C8.55 3.45 9.6 2.75 10.8 2.75C12.45 2.75 13.75 4.15 13.75 5.9C13.75 9.85 8 13.25 8 13.25Z' };
export const hexagonPaths: IconPaths = { line: 'M8 2.25L13.25 5V11L8 13.75L2.75 11V5L8 2.25Z' };
export const historyPaths: IconPaths = { line: 'M2.75 7.75A5.25 5.25 0 1 0 4.512 3.75M2.75 2.5V5.25H5.369M7.75 5V7.75L9.75 9' };
export const homePaths: IconPaths = { line: 'M2.75 7.4L7.75 3L13.25 7.4V12.5A0.75 0.75 0 0 1 12.442 13.25H9.75V9.75H5.75V13.25H3.442A0.75 0.75 0 0 1 2.75 12.5Z' };
export const imagePaths: IconPaths = { line: 'M4.25 2.75H11.75A2 2 0 0 1 13.75 4.75V11.25A2 2 0 0 1 11.75 13.25H4.25A2 2 0 0 1 2.25 11.25V4.75A2 2 0 0 1 4.25 2.75ZM4.85 6.3A1.05 1.05 0 1 0 6.95 6.3A1.05 1.05 0 1 0 4.85 6.3ZM2.6 11.4L5.6 8.5L7.8 10.6L10.4 7.6L13.5 11' };
export const infoPaths: IconPaths = { line: 'M2 8A5.75 5.75 0 1 0 13.5 8A5.75 5.75 0 1 0 2 8ZM7.75 7.4V10.8M7.75 5.2V5.21' };
export const insertPaths: IconPaths = { line: 'M2.25 4.75H5.25V11.25H2.25M13.25 4.75H10.25V11.25H13.25M7.75 2.25V7.75M6 6L7.75 7.75L9.5 6M7.75 10.25V13.75' };
export const keyboardPaths: IconPaths = { line: 'M3.75 3.75H12.25A2 2 0 0 1 14.25 5.75V9.75A2 2 0 0 1 12.25 11.75H3.75A2 2 0 0 1 1.75 9.75V5.75A2 2 0 0 1 3.75 3.75ZM4.5 6.5H4.51M7 6.5H7.01M9.5 6.5H9.51M11.75 6.5H11.76M5.5 9.25H10.5' };
export const layersPaths: IconPaths = { line: 'M8 2.5L13.5 5.4L8 8.3L2.5 5.4ZM2.5 8.2L8 11.1L13.5 8.2M2.5 10.9L8 13.8L13.5 10.9' };
export const linePaths: IconPaths = { line: 'M4.75 11.25L11.25 4.75M2.25 11.25H4.75V13.75H2.25ZM11.25 2.25H13.75V4.75H11.25Z' };
export const listPaths: IconPaths = { line: 'M6 3.75H13.5M6 7.75H13.5M6 11.75H13.5M2.75 3.75H2.76M2.75 7.75H2.76M2.75 11.75H2.76' };
export const lockPaths: IconPaths = { line: 'M4.75 7.25H11.25A1.5 1.5 0 0 1 12.75 8.75V11.75A1.5 1.5 0 0 1 11.25 13.25H4.75A1.5 1.5 0 0 1 3.25 11.75V8.75A1.5 1.5 0 0 1 4.75 7.25ZM5.75 7.25V5.25A2.25 2.25 0 0 1 10.25 5.25V7.25M7.75 9.75V10.75' };
export const loopPaths: IconPaths = { line: 'M2.75 7.25V6.5A2.75 2.75 0 0 1 5.5 3.75H12.75M10.75 1.75L12.75 3.75L10.75 5.75M13.25 8.75V9.5A2.75 2.75 0 0 1 10.5 12.25H3.25M5.25 14.25L3.25 12.25L5.25 10.25' };
export const loopSpanPaths: IconPaths = { line: 'M2.75 3.75V12.25M13.25 3.75V12.25M10.75 9.75H5.75A1.75 1.75 0 0 1 5.75 6.25H10.25M8.75 4.5L10.5 6.25L8.75 8' };
export const magnetPaths: IconPaths = { line: 'M4.25 2.5V7.5A3.75 3.75 0 0 0 11.75 7.5V2.5M4.25 5.25H6.5M9.5 5.25H11.75' };
export const maskPaths: IconPaths = { line: 'M4.25 2.25H11.75A2 2 0 0 1 13.75 4.25V11.75A2 2 0 0 1 11.75 13.75H4.25A2 2 0 0 1 2.25 11.75V4.25A2 2 0 0 1 4.25 2.25Z', solid: 'M5 8A3 3 0 1 0 11 8A3 3 0 1 0 5 8Z' };
export const masonryPaths: IconPaths = { line: 'M3.75 2.75H6.25A1 1 0 0 1 7.25 3.827V8.25A1 1 0 0 1 6.25 9.25H3.75A1 1 0 0 1 2.75 8.25V3.827A1 1 0 0 1 3.75 2.75ZM3.625 11.25H6.375A0.875 0.875 0 0 1 7.25 12.25V12.25A0.875 0.875 0 0 1 6.375 13.25H3.625A0.875 0.875 0 0 1 2.75 12.25V12.25A0.875 0.875 0 0 1 3.625 11.25ZM10.317 2.75H12.183A1 1 0 0 1 13.25 3.827V5.173A1 1 0 0 1 12.183 6.25H10.317A1 1 0 0 1 9.25 5.173V3.827A1 1 0 0 1 10.317 2.75ZM10.317 8.25H12.183A1 1 0 0 1 13.25 9.25V12.107A1 1 0 0 1 12.183 13.25H10.317A1 1 0 0 1 9.25 12.107V9.25A1 1 0 0 1 10.317 8.25Z' };
export const menuPaths: IconPaths = { line: 'M2.5 4.25H13.5M2.5 7.75H13.5M2.5 11.25H13.5' };
export const micPaths: IconPaths = { line: 'M7.75 2H7.75A2.25 2.25 0 0 1 10.25 4.25V7.25A2.25 2.25 0 0 1 7.75 9.5H7.75A2.25 2.25 0 0 1 5.75 7.25V4.25A2.25 2.25 0 0 1 7.75 2ZM3.5 7.75A4.5 4.5 0 0 0 12.5 7.75M7.75 12.25V14' };
export const minusPaths: IconPaths = { line: 'M3.5 7.75H12.5' };
export const moonPaths: IconPaths = { line: 'M13.5 9.6A5.8 5.8 0 0 1 6.4 2.5A5.8 5.8 0 1 0 13.5 9.6Z' };
export const morePaths: IconPaths = { fill: 'M2.4 8A1.1 1.1 0 1 0 4.6 8A1.1 1.1 0 1 0 2.4 8ZM6.9 8A1.1 1.1 0 1 0 9.1 8A1.1 1.1 0 1 0 6.9 8ZM11.4 8A1.1 1.1 0 1 0 13.6 8A1.1 1.1 0 1 0 11.4 8Z' };
export const musicPaths: IconPaths = { line: 'M7.25 11.75V2.75C8.25 4.5 10.75 4.5 11.25 6.75M4.25 11.75A1.5 1.5 0 1 0 7.25 11.75A1.5 1.5 0 1 0 4.25 11.75Z' };
export const nextKeyPaths: IconPaths = { line: 'M9.75 4.5L13.25 8L9.75 11.5M5 5.25L7.75 8L5 10.75L2.25 8Z' };
export const palettePaths: IconPaths = { line: 'M8 2.25A5.5 5.5 0 1 0 8 13.25C8.75 13.25 9.15 12.75 9.15 12.15C9.15 11.3 8.5 11.15 8.5 10.4C8.5 9.7 9.05 9.25 9.75 9.25H11A2.5 2.5 0 0 0 13.5 6.75C13.5 4.25 11 2.25 8 2.25ZM5.25 7.75H5.26M6.25 5.25H6.26M9.25 4.65H9.26' };
export const panelBottomPaths: IconPaths = { line: 'M3.75 2.75H12.25A2 2 0 0 1 14.25 4.75V11.25A2 2 0 0 1 12.25 13.25H3.75A2 2 0 0 1 1.75 11.25V4.75A2 2 0 0 1 3.75 2.75Z', fill: 'M4 7.5H12A0.5 0.5 0 0 1 12.5 8V11A0.5 0.5 0 0 1 12 11.5H4A0.5 0.5 0 0 1 3.5 11V8A0.5 0.5 0 0 1 4 7.5Z' };
export const panelLeftPaths: IconPaths = { line: 'M3.75 2.75H12.25A2 2 0 0 1 14.25 4.75V11.25A2 2 0 0 1 12.25 13.25H3.75A2 2 0 0 1 1.75 11.25V4.75A2 2 0 0 1 3.75 2.75Z', fill: 'M4 4.5H5.5A0.5 0.5 0 0 1 6 5V11A0.5 0.5 0 0 1 5.5 11.5H4A0.5 0.5 0 0 1 3.5 11V5A0.5 0.5 0 0 1 4 4.5Z' };
export const panelRightPaths: IconPaths = { line: 'M3.75 2.75H12.25A2 2 0 0 1 14.25 4.75V11.25A2 2 0 0 1 12.25 13.25H3.75A2 2 0 0 1 1.75 11.25V4.75A2 2 0 0 1 3.75 2.75Z', fill: 'M10.5 4.5H12A0.5 0.5 0 0 1 12.5 5V11A0.5 0.5 0 0 1 12 11.5H10.5A0.5 0.5 0 0 1 10 11V5A0.5 0.5 0 0 1 10.5 4.5Z' };
export const pastePaths: IconPaths = { line: 'M5.75 3.75H4.841A1.75 1.75 0 0 0 3.25 5.236V11.55A1.75 1.75 0 0 0 4.841 13.25H11.159A1.75 1.75 0 0 0 12.75 11.55V5.236A1.75 1.75 0 0 0 11.159 3.75H10.25M6.5 2.25H9.5A0.75 0.75 0 0 1 10.25 3.15V4.15A0.75 0.75 0 0 1 9.5 4.75H6.5A0.75 0.75 0 0 1 5.75 4.15V3.15A0.75 0.75 0 0 1 6.5 2.25Z' };
export const pausePaths: IconPaths = { fill: 'M4.4 3H5.6A0.9 0.9 0 0 1 6.5 3.9V11.6A0.9 0.9 0 0 1 5.6 12.5H4.4A0.9 0.9 0 0 1 3.5 11.6V3.9A0.9 0.9 0 0 1 4.4 3ZM9.9 3H11.1A0.9 0.9 0 0 1 12 3.9V11.6A0.9 0.9 0 0 1 11.1 12.5H9.9A0.9 0.9 0 0 1 9 11.6V3.9A0.9 0.9 0 0 1 9.9 3Z' };
export const penPaths: IconPaths = { line: 'M7.75 1.75L11.75 8.5L10 12.75H5.5L3.75 8.5ZM7.75 2V7.25M5.25 14.25H10.25M6.65 8.5A1.1 1.1 0 1 0 8.85 8.5A1.1 1.1 0 1 0 6.65 8.5Z' };
export const pinPaths: IconPaths = { line: 'M9.5 2.5L13.5 6.5L11.5 7.1L9.3 9.3L9.5 12L4 6.5L6.7 6.7L8.9 4.5ZM6.2 9.8L2.5 13.5' };
export const playPaths: IconPaths = { fill: 'M5 3.6V12.4A0.5 0.5 0 0 0 5.76 12.83L12.86 8.43A0.5 0.5 0 0 0 12.86 7.57L5.76 3.17A0.5 0.5 0 0 0 5 3.6Z' };
export const plusPaths: IconPaths = { line: 'M7.75 3.25V12.25M3.25 7.75H12.25' };
export const prevKeyPaths: IconPaths = { line: 'M6.25 4.5L2.75 8L6.25 11.5M11 5.25L13.75 8L11 10.75L8.25 8Z' };
export const quotePaths: IconPaths = { line: 'M3 9.5C3 7.1 4.1 5.3 6.2 4.5M3 9.5A1.75 1.75 0 1 0 6.5 9.5A1.75 1.75 0 0 0 3 9.5ZM9.2 9.5C9.2 7.1 10.3 5.3 12.4 4.5M9.2 9.5A1.75 1.75 0 1 0 12.7 9.5A1.75 1.75 0 0 0 9.2 9.5Z' };
export const recPaths: IconPaths = { fill: 'M4.25 8A3.75 3.75 0 1 0 11.75 8A3.75 3.75 0 1 0 4.25 8Z' };
export const recRingPaths: IconPaths = { line: 'M3.5 8A4.5 4.5 0 1 0 12.5 8A4.5 4.5 0 1 0 3.5 8Z' };
export const recordPaths: IconPaths = { line: 'M8 2.25L13.75 8L8 13.75L2.25 8L8 2.25Z', fill: 'M6.1 8A1.9 1.9 0 1 0 9.9 8A1.9 1.9 0 1 0 6.1 8Z' };
export const redoPaths: IconPaths = { line: 'M10 3.25L13 6.25L10 9.25M13 6.25H6.75A3.5 3.5 0 0 0 6.75 13.25H9.5' };
export const resetPaths: IconPaths = { line: 'M2.75 8A5.25 5.25 0 1 0 4.288 4.288', solid: 'M5.42 5.42L3.16 3.16L2.73 5.85Z' };
export const reversePaths: IconPaths = { line: 'M12.75 4.25V11.75', solid: 'M9.75 4.25V11.75L4.25 8Z' };
export const ripplePaths: IconPaths = { line: 'M2.75 3V13M13.25 4.75H9.75M13.25 11.25H9.75M13.25 7.75H6M8.25 5.673L6 7.75L8.25 10.173' };
export const searchPaths: IconPaths = { line: 'M2.25 6.75A4.5 4.5 0 1 0 11.25 6.75A4.5 4.5 0 1 0 2.25 6.75ZM10.75 10.75L13.5 13.5' };
export const sendBackwardPaths: IconPaths = { fill: 'M6 2H14V3H6ZM6 9H14V10H6ZM6 3H7V9H6ZM13 3H14V9H13ZM2.5 6H4.5A0.5 0.5 0 0 1 5 6.5V13.5A0.5 0.5 0 0 1 4.5 14H2.5A0.5 0.5 0 0 1 2 13.5V6.5A0.5 0.5 0 0 1 2.5 6ZM5 11H10V14H5Z' };
export const shapePaths: IconPaths = { line: 'M4.75 2.75H11.25A2 2 0 0 1 13.25 4.75V11.25A2 2 0 0 1 11.25 13.25H4.75A2 2 0 0 1 2.75 11.25V4.75A2 2 0 0 1 4.75 2.75Z' };
export const shapesExcludePaths: IconPaths = { line: 'M2.25 2.25H9.75V6.008A4 4 0 1 1 6.008 9.75H2.25Z', fill: 'M2.5 2.5H9.5V6.031A4 4 0 0 0 6.031 9.5H2.5ZM10 6A4 4 0 1 1 6 10H10Z' };
export const shapesIntersectPaths: IconPaths = { line: 'M2.25 2.25H9.75V6.008A4 4 0 1 1 6.008 9.75H2.25Z', solid: 'M6.008 9.75H9.75V6.008A4 4 0 0 0 6.008 9.75Z' };
export const shapesSubtractPaths: IconPaths = { line: 'M9.75 6.008A4 4 0 1 1 6.008 9.75', solid: 'M2.25 2.25H9.75V6.008A4 4 0 0 0 6.008 9.75H2.25Z' };
export const shapesUnionPaths: IconPaths = { solid: 'M2.25 2.25H9.75V6.008A4 4 0 1 1 6.008 9.75H2.25Z' };
export const shufflePaths: IconPaths = { line: 'M2.5 4.75H4.4C5.5 4.75 6.3 5.25 6.9 6.15L9.1 9.85C9.7 10.75 10.5 11.25 11.6 11.25H13.5M13.5 11.25L11.75 9.5M13.5 11.25L11.75 13M2.5 11.25H4.4C5.25 11.25 5.9 10.95 6.45 10.4M9.6 5.6C10.15 5.05 10.8 4.75 11.65 4.75H13.5M13.5 4.75L11.75 3M13.5 4.75L11.75 6.5' };
export const slidersPaths: IconPaths = { line: 'M2.5 4.75H13.5M2.5 11.25H13.5', fill: 'M10 2.5H10A1 1 0 0 1 11 3.5V6A1 1 0 0 1 10 7H10A1 1 0 0 1 9 6V3.5A1 1 0 0 1 10 2.5ZM6 9H6A1 1 0 0 1 7 10V12.5A1 1 0 0 1 6 13.5H6A1 1 0 0 1 5 12.5V10A1 1 0 0 1 6 9Z' };
export const smilePaths: IconPaths = { line: 'M5.25 2.25H10.25A3 3 0 0 1 13.25 5.25V10.25A3 3 0 0 1 10.25 13.25H5.25A3 3 0 0 1 2.25 10.25V5.25A3 3 0 0 1 5.25 2.25ZM5.5 9C6.05 9.8 6.8 10.25 7.75 10.25C8.7 10.25 9.45 9.8 10 9M5.75 6.15H5.76M9.75 6.15H9.76' };
export const soloPaths: IconPaths = { line: 'M2.75 8A5.25 5.25 0 1 0 13.25 8A5.25 5.25 0 1 0 2.75 8Z', fill: 'M5.5 8A2.5 2.5 0 1 0 10.5 8A2.5 2.5 0 1 0 5.5 8Z' };
export const sortPaths: IconPaths = { line: 'M4.75 3V13M4.75 13L2.75 11M4.75 13L6.75 11M11.25 13V3M11.25 3L9.25 5M11.25 3L13.25 5' };
export const soundPaths: IconPaths = { line: 'M2.75 6.25V9.75H4.95L8.25 12.5V3.5L4.95 6.25H2.75ZM10.75 6A2.75 2.75 0 0 1 10.75 10M12.5 4.25A5.25 5.25 0 0 1 12.5 11.75' };
export const soundOffPaths: IconPaths = { line: 'M2.75 6.25V9.75H4.95L8.25 12.5V3.5L4.95 6.25H2.75ZM10.75 6A2.75 2.75 0 0 1 10.75 10M2.25 2.25L13.75 13.75' };
export const sparklePaths: IconPaths = { line: 'M7.25 2.25L8.45 5.55L11.75 6.75L8.45 7.95L7.25 11.25L6.05 7.95L2.75 6.75L6.05 5.55ZM12.25 10.25V13.25M10.75 11.75H13.75' };
export const sparksPaths: IconPaths = { line: 'M7 2.5C7.35 5.1 8.9 6.65 11.5 7C8.9 7.35 7.35 8.9 7 11.5C6.65 8.9 5.1 7.35 2.5 7C5.1 6.65 6.65 5.1 7 2.5ZM12.25 10.25C12.4 11.35 12.9 11.85 14 12C12.9 12.15 12.4 12.65 12.25 13.75C12.1 12.65 11.6 12.15 10.5 12C11.6 11.85 12.1 11.35 12.25 10.25Z' };
export const splitPaths: IconPaths = { line: 'M5.75 4.75H3.25A1 1 0 0 0 2.25 5.75V10.25A1 1 0 0 0 3.25 11.25H5.75M9.75 4.75H12.25A1 1 0 0 1 13.25 5.75V10.25A1 1 0 0 1 12.25 11.25H9.75M7.75 2.25V13.75' };
export const starPaths: IconPaths = { line: 'M8 2.25L9.75 5.9L13.75 6.45L10.85 9.25L11.55 13.25L8 11.35L4.45 13.25L5.15 9.25L2.25 6.45L6.25 5.9L8 2.25Z' };
export const starFilledPaths: IconPaths = { solid: 'M8 2.25L9.75 5.9L13.75 6.45L10.85 9.25L11.55 13.25L8 11.35L4.45 13.25L5.15 9.25L2.25 6.45L6.25 5.9L8 2.25Z' };
export const stopPaths: IconPaths = { fill: 'M5.5 4H10A1.5 1.5 0 0 1 11.5 5.5V10A1.5 1.5 0 0 1 10 11.5H5.5A1.5 1.5 0 0 1 4 10V5.5A1.5 1.5 0 0 1 5.5 4Z' };
export const successPaths: IconPaths = { line: 'M2.25 8A5.75 5.75 0 1 0 13.75 8A5.75 5.75 0 1 0 2.25 8ZM5.5 8.2L7.3 10L10.5 6.2' };
export const sunPaths: IconPaths = { line: 'M4.75 7.75A3 3 0 1 0 10.75 7.75A3 3 0 1 0 4.75 7.75ZM7.75 1.75V2.55M7.75 12.95V13.75M1.75 7.75H2.55M12.95 7.75H13.75M3.15 3.15L4.05 4.05M11.45 11.45L12.35 12.35M12.35 3.15L11.45 4.05M4.05 11.45L3.15 12.35' };
export const tagPaths: IconPaths = { line: 'M5 4.75H11A3.25 3.25 0 0 1 14.25 7.75V7.75A3.25 3.25 0 0 1 11 11.25H5A3.25 3.25 0 0 1 1.75 7.75V7.75A3.25 3.25 0 0 1 5 4.75ZM5 7.75H11' };
export const targetPaths: IconPaths = { line: 'M2.5 7.75A5.25 5.25 0 1 0 13 7.75A5.25 5.25 0 1 0 2.5 7.75ZM7.75 1.75V5.25M7.75 10.25V13.75M1.75 7.75H5.25M10.25 7.75H13.75', fill: 'M6.85 7.75A0.9 0.9 0 1 0 8.65 7.75A0.9 0.9 0 1 0 6.85 7.75Z' };
export const textPaths: IconPaths = { line: 'M3.25 4.75V3.25H12.75V4.75M7.75 3.25V12.75M6.092 12.75H9.592' };
export const toStartPaths: IconPaths = { fill: 'M3.9 3.25H4.1A0.9 0.9 0 0 1 5 4.15V11.85A0.9 0.9 0 0 1 4.1 12.75H3.9A0.9 0.9 0 0 1 3 11.85V4.15A0.9 0.9 0 0 1 3.9 3.25ZM13 3.6V12.4A0.5 0.5 0 0 1 12.24 12.83L6.04 8.43A0.5 0.5 0 0 1 6.04 7.57L12.24 3.17A0.5 0.5 0 0 1 13 3.6Z' };
export const transitionPaths: IconPaths = { line: 'M13.25 3.5V12.5L7.75 8L13.25 3.5Z', solid: 'M2.25 3.5V12.5L7.75 8L2.25 3.5Z' };
export const trashPaths: IconPaths = { line: 'M2.75 4.25H13.25M6.25 4.25V2.75H9.75V4.25M4.25 4.25L4.75 13.25H11.25L11.75 4.25M6.75 7.079V10.679M9.25 7.079V10.679' };
export const trophyPaths: IconPaths = { line: 'M5.25 2.75H10.75V6.073A3 3 0 0 1 5.25 6.073V2.75ZM5.25 3.75H2.75V4.782A2.25 2.25 0 0 0 5.37 7.105M10.75 3.75H13.25V4.782A2.25 2.25 0 0 1 10.63 7.105M7.75 9.169V11.75M5.65 13.25H10.35M6.25 11.75H9.75V13.25H6.25Z' };
export const undoPaths: IconPaths = { line: 'M6 3.25L3 6.25L6 9.25M3 6.25H9.25A3.5 3.5 0 0 1 9.25 13.25H6.5' };
export const ungroupPaths: IconPaths = { line: 'M3.25 2.25H7.25A1 1 0 0 1 8.25 3.25V7.25A1 1 0 0 1 7.25 8.25H3.25A1 1 0 0 1 2.25 7.25V3.25A1 1 0 0 1 3.25 2.25ZM11 7.75H12.75A1 1 0 0 1 13.75 8.75V12.75A1 1 0 0 1 12.75 13.75H8.75A1 1 0 0 1 7.75 12.75V11' };
export const unlockPaths: IconPaths = { line: 'M4.75 7.25H11.25A1.5 1.5 0 0 1 12.75 8.75V11.75A1.5 1.5 0 0 1 11.25 13.25H4.75A1.5 1.5 0 0 1 3.25 11.75V8.75A1.5 1.5 0 0 1 4.75 7.25ZM5.75 7.25V5.25A2.25 2.25 0 0 1 10.1 4.5M7.75 9.75V10.75' };
export const uploadPaths: IconPaths = { line: 'M7.75 9.25V2.75M5 5.5L7.75 2.75L10.5 5.5M4.75 7.25H3.75A1 1 0 0 0 2.75 8.25V12.25A1 1 0 0 0 3.75 13.25H11.75A1 1 0 0 0 12.75 12.25V8.25A1 1 0 0 0 11.75 7.25H10.75' };
export const userPaths: IconPaths = { line: 'M5.5 5.75A2.5 2.5 0 1 0 10.5 5.75A2.5 2.5 0 1 0 5.5 5.75ZM3.25 13.25C3.85 11.15 5.7 9.85 8 9.85C10.3 9.85 12.15 11.15 12.75 13.25' };
export const wandPaths: IconPaths = { line: 'M2.75 13L10.185 5.618M11.75 2V4.566M10.446 3.25H13M13.25 7.461V9M12.5 8.25H14M5.75 2.5V4.039M5 3.25H6.533' };
export const warningPaths: IconPaths = { line: 'M6.95 3.6Q7.75 2.2 8.55 3.6L13.6 12.4Q14.1 13.25 13.1 13.25H2.4Q1.4 13.25 1.9 12.4ZM7.75 6.25V9.25', fill: 'M6.8 11.25A0.95 0.95 0 1 0 8.7 11.25A0.95 0.95 0 1 0 6.8 11.25Z' };
export const wavePaths: IconPaths = { line: 'M2 9C3.25 5.5 4.75 5.5 6 9C7.25 12.5 8.75 12.5 10 9C11.25 5.5 12.5 6 14 8.5' };
export const windowPaths: IconPaths = { line: 'M3.75 2.75H12.25A2 2 0 0 1 14.25 4.75V11.25A2 2 0 0 1 12.25 13.25H3.75A2 2 0 0 1 1.75 11.25V4.75A2 2 0 0 1 3.75 2.75Z', fill: 'M3.7 5.25A0.8 0.8 0 1 0 5.3 5.25A0.8 0.8 0 1 0 3.7 5.25ZM5.95 5.25A0.8 0.8 0 1 0 7.55 5.25A0.8 0.8 0 1 0 5.95 5.25ZM8.2 5.25A0.8 0.8 0 1 0 9.8 5.25A0.8 0.8 0 1 0 8.2 5.25Z' };
export const wireframePaths: IconPaths = { line: 'M4.45 2.25H11.05A2.2 2.2 0 0 1 13.25 4.45V11.05A2.2 2.2 0 0 1 11.05 13.25H4.45A2.2 2.2 0 0 1 2.25 11.05V4.45A2.2 2.2 0 0 1 4.45 2.25ZM2.25 6.25H13.25M6.25 6.25V13.25' };
export const workAreaPaths: IconPaths = { line: 'M2.75 3.75V12.25M13.25 3.75V12.25', fill: 'M5 6H11V10H5Z' };
export const zoomInPaths: IconPaths = { line: 'M2.25 6.75A4.5 4.5 0 1 0 11.25 6.75A4.5 4.5 0 1 0 2.25 6.75ZM10.75 10.75L13.5 13.5M5 6.75H8.5M6.75 5V8.5' };
export const zoomOutPaths: IconPaths = { line: 'M2.25 6.75A4.5 4.5 0 1 0 11.25 6.75A4.5 4.5 0 1 0 2.25 6.75ZM10.75 10.75L13.5 13.5M5 6.75H8.5' };

/** Every icon by name. */
export const ICON_PATHS = {
  'align-bottom': alignBottomPaths,
  'align-centre': alignCentrePaths,
  'align-left': alignLeftPaths,
  'align-middle': alignMiddlePaths,
  'align-right': alignRightPaths,
  'align-top': alignTopPaths,
  'arrow-down': arrowDownPaths,
  'arrow-left': arrowLeftPaths,
  'arrow-right': arrowRightPaths,
  'arrow-up': arrowUpPaths,
  'arrow-up-right': arrowUpRightPaths,
  attach: attachPaths,
  beat: beatPaths,
  bell: bellPaths,
  bolt: boltPaths,
  bookmark: bookmarkPaths,
  'bookmark-filled': bookmarkFilledPaths,
  'bring-forward': bringForwardPaths,
  camera: cameraPaths,
  carousel: carouselPaths,
  chain: chainPaths,
  chat: chatPaths,
  check: checkPaths,
  'chevron-down': chevronDownPaths,
  'chevron-left': chevronLeftPaths,
  'chevron-right': chevronRightPaths,
  'chevron-up': chevronUpPaths,
  clock: clockPaths,
  close: closePaths,
  collapse: collapsePaths,
  columns: columnsPaths,
  computer: computerPaths,
  copy: copyPaths,
  cube: cubePaths,
  cursor: cursorPaths,
  curve: curvePaths,
  danger: dangerPaths,
  diamond: diamondPaths,
  'diamond-dot': diamondDotPaths,
  'diamond-filled': diamondFilledPaths,
  dice: dicePaths,
  'distribute-horizontal': distributeHorizontalPaths,
  'distribute-vertical': distributeVerticalPaths,
  download: downloadPaths,
  drop: dropPaths,
  'ease-hold': easeHoldPaths,
  'ease-spring': easeSpringPaths,
  'ease-steps': easeStepsPaths,
  expand: expandPaths,
  external: externalPaths,
  eye: eyePaths,
  'eye-off': eyeOffPaths,
  eyedropper: eyedropperPaths,
  film: filmPaths,
  filter: filterPaths,
  fit: fitPaths,
  flag: flagPaths,
  folder: folderPaths,
  frame: framePaths,
  'frame-waves': frameWavesPaths,
  globe: globePaths,
  grid: gridPaths,
  'grid-dense': gridDensePaths,
  grip: gripPaths,
  group: groupPaths,
  hand: handPaths,
  hash: hashPaths,
  heart: heartPaths,
  'heart-filled': heartFilledPaths,
  hexagon: hexagonPaths,
  history: historyPaths,
  home: homePaths,
  image: imagePaths,
  info: infoPaths,
  insert: insertPaths,
  keyboard: keyboardPaths,
  layers: layersPaths,
  line: linePaths,
  list: listPaths,
  lock: lockPaths,
  loop: loopPaths,
  'loop-span': loopSpanPaths,
  magnet: magnetPaths,
  mask: maskPaths,
  masonry: masonryPaths,
  menu: menuPaths,
  mic: micPaths,
  minus: minusPaths,
  moon: moonPaths,
  more: morePaths,
  music: musicPaths,
  'next-key': nextKeyPaths,
  palette: palettePaths,
  'panel-bottom': panelBottomPaths,
  'panel-left': panelLeftPaths,
  'panel-right': panelRightPaths,
  paste: pastePaths,
  pause: pausePaths,
  pen: penPaths,
  pin: pinPaths,
  play: playPaths,
  plus: plusPaths,
  'prev-key': prevKeyPaths,
  quote: quotePaths,
  rec: recPaths,
  'rec-ring': recRingPaths,
  record: recordPaths,
  redo: redoPaths,
  reset: resetPaths,
  reverse: reversePaths,
  ripple: ripplePaths,
  search: searchPaths,
  'send-backward': sendBackwardPaths,
  shape: shapePaths,
  'shapes-exclude': shapesExcludePaths,
  'shapes-intersect': shapesIntersectPaths,
  'shapes-subtract': shapesSubtractPaths,
  'shapes-union': shapesUnionPaths,
  shuffle: shufflePaths,
  sliders: slidersPaths,
  smile: smilePaths,
  solo: soloPaths,
  sort: sortPaths,
  sound: soundPaths,
  'sound-off': soundOffPaths,
  sparkle: sparklePaths,
  sparks: sparksPaths,
  split: splitPaths,
  star: starPaths,
  'star-filled': starFilledPaths,
  stop: stopPaths,
  success: successPaths,
  sun: sunPaths,
  tag: tagPaths,
  target: targetPaths,
  text: textPaths,
  'to-start': toStartPaths,
  transition: transitionPaths,
  trash: trashPaths,
  trophy: trophyPaths,
  undo: undoPaths,
  ungroup: ungroupPaths,
  unlock: unlockPaths,
  upload: uploadPaths,
  user: userPaths,
  wand: wandPaths,
  warning: warningPaths,
  wave: wavePaths,
  window: windowPaths,
  wireframe: wireframePaths,
  'work-area': workAreaPaths,
  'zoom-in': zoomInPaths,
  'zoom-out': zoomOutPaths,
} as const;

export type IconName = keyof typeof ICON_PATHS;

/** The names of every icon, in alphabetical order, for docs and tests. */
export const ICON_NAMES: readonly IconName[] = [
  'align-bottom',
  'align-centre',
  'align-left',
  'align-middle',
  'align-right',
  'align-top',
  'arrow-down',
  'arrow-left',
  'arrow-right',
  'arrow-up',
  'arrow-up-right',
  'attach',
  'beat',
  'bell',
  'bolt',
  'bookmark',
  'bookmark-filled',
  'bring-forward',
  'camera',
  'carousel',
  'chain',
  'chat',
  'check',
  'chevron-down',
  'chevron-left',
  'chevron-right',
  'chevron-up',
  'clock',
  'close',
  'collapse',
  'columns',
  'computer',
  'copy',
  'cube',
  'cursor',
  'curve',
  'danger',
  'diamond',
  'diamond-dot',
  'diamond-filled',
  'dice',
  'distribute-horizontal',
  'distribute-vertical',
  'download',
  'drop',
  'ease-hold',
  'ease-spring',
  'ease-steps',
  'expand',
  'external',
  'eye',
  'eye-off',
  'eyedropper',
  'film',
  'filter',
  'fit',
  'flag',
  'folder',
  'frame',
  'frame-waves',
  'globe',
  'grid',
  'grid-dense',
  'grip',
  'group',
  'hand',
  'hash',
  'heart',
  'heart-filled',
  'hexagon',
  'history',
  'home',
  'image',
  'info',
  'insert',
  'keyboard',
  'layers',
  'line',
  'list',
  'lock',
  'loop',
  'loop-span',
  'magnet',
  'mask',
  'masonry',
  'menu',
  'mic',
  'minus',
  'moon',
  'more',
  'music',
  'next-key',
  'palette',
  'panel-bottom',
  'panel-left',
  'panel-right',
  'paste',
  'pause',
  'pen',
  'pin',
  'play',
  'plus',
  'prev-key',
  'quote',
  'rec',
  'rec-ring',
  'record',
  'redo',
  'reset',
  'reverse',
  'ripple',
  'search',
  'send-backward',
  'shape',
  'shapes-exclude',
  'shapes-intersect',
  'shapes-subtract',
  'shapes-union',
  'shuffle',
  'sliders',
  'smile',
  'solo',
  'sort',
  'sound',
  'sound-off',
  'sparkle',
  'sparks',
  'split',
  'star',
  'star-filled',
  'stop',
  'success',
  'sun',
  'tag',
  'target',
  'text',
  'to-start',
  'transition',
  'trash',
  'trophy',
  'undo',
  'ungroup',
  'unlock',
  'upload',
  'user',
  'wand',
  'warning',
  'wave',
  'window',
  'wireframe',
  'work-area',
  'zoom-in',
  'zoom-out',
];
