// For the parts' tests only (named *.test-helper.ts, so a published build leaves it out): what a server sends of a tree,
// taken over by the browser, and whatever React says as it does. A part that is right from the server says nothing.
import { dom } from './dom.test-helper.ts';
import { act, type ReactNode } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import assert from 'node:assert/strict';

export type TakenOver = {
  host: HTMLElement;
  /** The markup as it came. */
  html: string;
  /** What React said of a difference: nothing, when there is none. */
  said: string[];
  unmount(): void;
};

/** `sent` is what the server drew, when that is another tree than the browser's (it knew less). */
export async function takenOver(tree: ReactNode, sent: ReactNode = tree): Promise<TakenOver> {
  const html = renderToString(sent);
  const host = dom.document.createElement('div');
  host.innerHTML = html;
  dom.document.body.append(host);
  const said: string[] = [];
  const { error } = console;
  console.error = (...words: unknown[]) => said.push(words.map(String).join(' '));
  let root!: ReturnType<typeof hydrateRoot>;
  try {
    await act(async () => void (root = hydrateRoot(host, tree, { onRecoverableError: (e) => said.push(String(e)) })));
  } finally {
    console.error = error;
  }
  return {
    host,
    html,
    said,
    unmount: () => {
      act(() => root.unmount());
      host.remove();
    },
  };
}

/** Each state by its name, sent and taken over without a word. */
export async function withoutAWord(states: Record<string, ReactNode>): Promise<void> {
  for (const [state, tree] of Object.entries(states)) {
    const taken = await takenOver(tree);
    try {
      assert.deepEqual(taken.said, [], state);
    } finally {
      taken.unmount();
    }
  }
}
