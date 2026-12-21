// For the components' tests only: renders a tree into a fresh element of the small DOM and gives it back with a
// query and a way to unmount it. Import dom.test-helper.ts first.
import { dom } from './dom.test-helper.ts';
import { act, type ReactElement } from 'react';
import { createRoot } from 'react-dom/client';

export function mountTree(tree: ReactElement) {
  const host = dom.document.createElement('div');
  dom.document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(tree));
  return {
    host,
    q: <E extends Element = HTMLElement>(selector: string) => host.querySelector(selector) as E,
    render: (next: ReactElement) => act(() => root.render(next)),
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}
