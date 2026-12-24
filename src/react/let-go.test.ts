// What a page gave a part in an earlier draw is let go of. A page writes its functions in the call, so each draw brings
// new ones, and each holds what that draw had: were they kept, a long session would keep every draw there was. They are
// counted after the garbage is collected, not weighed: the last draw or two may stay, whatever else the machine does.
//
// Each is counted twice: on the source, and on the package as an application's build has it. A minifier puts a function
// that is called once in the place of its call, and what a function made there then keeps is all that any other made
// beside it reads: a ref that let go in the source kept every draw in a production build.
import { mount } from './render.test-helper.ts';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { build, transform } from 'esbuild';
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

type Package = { joinRefs: typeof joinRefs; Popover: typeof Popover; ScenesView: typeof ScenesView; TextField: typeof TextField; Timeline: typeof Timeline };
const SOURCE: Package = { joinRefs, Popover, ScenesView, TextField, Timeline };
const FILES: Record<keyof Package, string> = { joinRefs: 'parts', Popover: 'popover', ScenesView: 'scenes-view', TextField: 'text-field', Timeline: 'timeline' };

/**
 * A function that only gives back another, and is called once with names alone, put in the place of its call: SWC and
 * Terser do that, and esbuild, which the package is built with, does not. `code` is as esbuild writes it, unminified.
 */
function inlined(code: string): string {
  let out = code;
  for (const [whole, name, params, body] of code.matchAll(/^function (\w+)\((\w+(?:, \w+)*)\) \{\n  return ((?:\([^\n]*?\)|\w+) => [\s\S]*?);\n\}\n/gm)) {
    const rest = out.replace(whole!, '');
    const call = new RegExp(`\\b${name}\\((\\w+(?:, \\w+)*)\\)`);
    const given = call.exec(rest)?.[1]?.split(', ');
    if (rest === out || rest.split(new RegExp(`\\b${name}\\b`)).length !== 2 || given?.length !== params!.split(', ').length) continue;
    const put = params!.split(', ').reduce((as, param, n) => as.replace(new RegExp(`(?<!(?<!\\.\\.)\\.)\\b${param}\\b(?!:)`, 'g'), given[n]!), body!);
    out = rest.replace(call, () => `(${put})`);
  }
  return out;
}

/** Code as an application's build has it, and what it exports. */
async function built<T>(contents: string): Promise<T> {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const bundle = await build({ stdin: { contents, resolveDir: here, loader: 'ts' }, bundle: true, write: false, format: 'cjs', platform: 'browser', external: ['react', 'react-dom', 'react/jsx-runtime'], define: { 'process.env.NODE_ENV': '"production"' }, logLevel: 'silent' });
  const { code } = await transform(inlined(bundle.outputFiles[0]!.text), { minify: true });
  const made = { exports: {} as T };
  new Function('require', 'module', 'exports', code)(createRequire(import.meta.url), made, made.exports);
  return made.exports;
}
const BUILT = await built<Package>(Object.entries(FILES).map(([name, file]) => `export { ${name} } from './${file}.ts';`).join('\n'));

/** How refs were joined once: well in the source, for the one given back is made in a function of its own. */
const ONCE = `
  const joined = new WeakMap();
  function refOf(refs) {
    return (value) => { for (const ref of refs) ref(value); };
  }
  export function joinRefs(...given) {
    const refs = given.filter((ref) => !!ref);
    const had = joined.get(refs[0]);
    if (had && refs.every((ref, i) => ref === had.refs[i])) return had.ref;
    const ref = refOf(refs);
    joined.set(refs[0], { refs, ref });
    return ref;
  }
`;
test('what keeps every draw only once it is minified is seen here to keep them', async () => {
  const has = await built<Package>(ONCE);
  const kept = { current: null };
  assert.equal((await held((own) => void has.joinRefs<unknown>(kept as never, own()))).length, DRAWS);
});

const WAYS: readonly (readonly [string, Package])[] = [['', SOURCE], [', minified', BUILT]];
for (const [how, { joinRefs: join }] of WAYS)
  test(`refs joined anew keep only the last ones: the first the same at every draw, another new${how}`, async () => {
    const kept = { current: null };
    const left = await held((own) => void join<unknown>(kept, own()));
    assert.ok(left.length <= 1, `the draws still held: ${left.join(' ')}`);
  });

const PARTS: Record<string, (of: Package, own: Own, odd: boolean) => ReactNode> = {
  TextField: ({ TextField }, own, odd) => h(TextField, { label: 'Name', value: odd ? 'a' : 'b', onInput: own(), onCommit: own(), ref: own() }),
  Popover: ({ Popover }, own, odd) => h(Popover, { label: 'More', open: odd, onOpenChange: own(), trigger: h('button', { type: 'button', ref: own(), onClick: own() }, 'More'), children: 'x' }),
  'Timeline with ScenesView': ({ ScenesView, Timeline }, own, odd) =>
    h(
      Timeline,
      { length: 4, fps: 24, time: odd ? 1 : 2, rows: [], onTime: own(), onZoom: own(), ref: own() },
      h(ScenesView, { scenes: [{ id: 'a', name: 'A', seconds: 4 }, { id: 'b', name: 'B', seconds: odd ? 3 : 2 }], open: 'a', onOpen: own(), onLengthCommit: own(), ref: own() }),
    ),
};
for (const [how, of] of WAYS)
  for (const [name, part] of Object.entries(PARTS))
    test(`${name}, drawn again and again with functions written in the call, holds those of the last draws${how}`, async () => {
      let m: ReturnType<typeof mount> | undefined;
      const left = await held((own, i) => {
        const node = part(of, own, i % 2 === 1);
        if (m) m.render(node);
        else m = mount(node);
      });
      m?.unmount();
      assert.ok(left.length <= 8, `the draws still held: ${left.join(' ')}`);
    });
