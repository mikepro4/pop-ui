// The lights' geometry and their drawing, without React: the same functions Lights and PlainLights use, for a server
// page, a worker that draws into an OffscreenCanvas, or Node. `paintLights` writes the picture into a buffer of yours.
export { colourAt, colourOfLight, drawLights, fieldAt, frameToLights, lightAt, lightsToFrame, outlineOf, paintLights } from './field.ts';
export type { Light, LightsValue, Place } from './field.ts';
