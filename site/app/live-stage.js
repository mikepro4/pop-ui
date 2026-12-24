'use client';
// The stage of the part whose page this is (site/src/stage.ts), with what stands on it: a file of its own, so that a page
// brings its own part and no other. `.made/stages.js` is written by the build (pages.mjs).
import { createElement as h } from 'react';
import { STAGES } from '../.made/stages.js';
import { Stage } from '../src/stage.ts';

export const LiveStage = ({ slug, ...props }) => h(Stage, { ...props, part: STAGES[slug] });
