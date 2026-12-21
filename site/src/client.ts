// The page in the browser: the markup written by the build is taken over by React, so the server's first picture and
// the browser's are the same, and the parts work from there.
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { App } from './app.ts';

const root = document.getElementById('app');
if (root) hydrateRoot(root, createElement(App));
