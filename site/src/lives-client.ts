// Takes over the live examples where the page has them written (lives.ts), once a reader is near the first (first-script.ts).
import { createElement } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { LIVES } from './lives.ts';

for (const element of document.querySelectorAll<HTMLElement>('[data-live]')) {
  const id = element.dataset.live as keyof typeof LIVES;
  hydrateRoot(element, createElement(LIVES[id]), { identifierPrefix: `${id}-` });
}
