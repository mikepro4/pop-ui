// What a page gave a part in an earlier draw is let go of. A page writes its functions in the call, so each draw brings
// new ones, and each holds what that draw had: were they kept, a long session would keep every draw there was. They are
// counted after the garbage is collected, not weighed: the last draw or two may stay, whatever else the machine does.
import { mount } from './render.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { createElement as h, type ReactNode } from 'react';
import { joinRefs } from './parts.ts';
import { ScenesView } from './scenes-view.ts';
import { Popover } from './popover.ts';
import { TextField } from './text-field.ts';
import { Timeline } from './timeline.ts';

setFlagsFromString('--expose-gc');
const collect = runInNewContext('gc') as () => void;
const DRAWS = 60;

/** A function of one draw, holding what that draw had. */
type Own = () => () => void;
/** Which draws are still held once `draw` has had them all. */
async function held(draw: (own: Own, i: number) => void): Promise<number[]> {
  const had: WeakRef<{ i: number }>[] = [];
  for (let i = 0; i < DRAWS; i++) {
    const what = { i };
    had.push(new WeakRef(what));
    draw(() => () => void what, i);
  }
  for (let i = 0; i < 4; i++) {
    await new Promise((done) => void setTimeout(done, 5));
    collect();
  }
  return had.flatMap((ref) => ref.deref()?.i ?? []);
}

test('refs joined anew keep only the last ones: the first the same at every draw, another new', async () => {
  const kept = { current: null };
  const left = await held((own) => void joinRefs<unknown>(kept, own()));
  assert.ok(left.length <= 1, `the draws still held: ${left.join(' ')}`);
});

const PARTS: Record<string, (own: Own, odd: boolean) => ReactNode> = {
  TextField: (own, odd) => h(TextField, { label: 'Name', value: odd ? 'a' : 'b', onInput: own(), onCommit: own(), ref: own() }),
  Popover: (own, odd) => h(Popover, { label: 'More', open: odd, onOpenChange: own(), trigger: h('button', { type: 'button', ref: own(), onClick: own() }, 'More'), children: 'x' }),
  'Timeline with ScenesView': (own, odd) =>
    h(
      Timeline,
      { length: 4, fps: 24, time: odd ? 1 : 2, rows: [], onTime: own(), onZoom: own(), ref: own() },
      h(ScenesView, { scenes: [{ id: 'a', name: 'A', seconds: 4 }, { id: 'b', name: 'B', seconds: odd ? 3 : 2 }], open: 'a', onOpen: own(), onLengthCommit: own(), ref: own() }),
    ),
};
for (const [name, part] of Object.entries(PARTS))
  test(`${name}, drawn again and again with functions written in the call, holds those of the last draws`, async () => {
    let m: ReturnType<typeof mount> | undefined;
    const left = await held((own, i) => {
      const node = part(own, i % 2 === 1);
      if (m) m.render(node);
      else m = mount(node);
    });
    m?.unmount();
    assert.ok(left.length <= 8, `the draws still held: ${left.join(' ')}`);
  });
