// A small reader of POP UI's own stylesheets, for their tests and for writing src/styles/tokens.ts. It reads the
// subset of CSS those files are written in (rules, at-rules with blocks, at-rule statements, comments) and gives
// back every block with the chain of preludes above it. It is not a general CSS parser and does not try to be.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

/** One block of declarations, with every prelude that encloses it, outermost first. */
export type Block = {
  file: string;
  /** e.g. ['@layer pop-ui.tokens', '@media (pointer: coarse)', ':root:not([data-density])'] */
  path: string[];
  /** The block's own prelude: the last of `path`. */
  prelude: string;
  /** Its declarations in order, property and value as written (comments taken out). */
  decls: { prop: string; value: string }[];
};

/** At-rule statements at any depth (`@import "x";`, `@layer a, b;`). */
export type Statement = { file: string; path: string[]; text: string };

export type Sheet = { file: string; text: string; blocks: Block[]; statements: Statement[] };

export const STYLES_DIR = fileURLToPath(new URL('../../src/styles/', import.meta.url));

/** The stylesheets, in the order index.css imports them. */
export const SHEETS = [
  'tokens.css',
  'scopes.css',
  'base.css',
  'scrollbars.css',
  'components/parts.css',
  'components/button.css',
  'components/tooltip.css',
  'components/menu.css',
  'components/popover.css',
  'components/value.css',
  'components/keyframe.css',
  'components/value-row.css',
  'components/sheet.css',
  'components/panel.css',
  'components/dial.css',
  'components/dial-field.css',
  'components/ease-glyph.css',
  'components/ease-row.css',
  'components/ease-library.css',
  'components/bezier-pad.css',
  'components/spring-pad.css',
  'components/stagger-pad.css',
  'components/curve-editor.css',
  'components/curves-view.css',
  'components/transport.css',
  'components/timeline.css',
  'components/beats.css',
  'components/markers.css',
  'components/scenes.css',
  'components/transitions.css',
  'components/minimap.css',
  'components/frame.css',
  'components/handle.css',
  'components/lights.css',
  'components/shell.css',
  'components/tabs.css',
  'components/top-bar.css',
  'components/skeleton.css',
  'components/readiness.css',
  'components/key-hint.css',
  'components/cut-name.css',
  'components/inspector.css',
  'components/layers.css',
  'components/tiles.css',
  'components/plate.css',
  'components/label.css',
  'components/style-tiles.css',
  'components/card.css',
  'components/before-after.css',
  'components/rest-options.css',
  'components/library-browser.css',
  'components/field.css',
  'components/segmented.css',
  'components/select.css',
  'components/toggle.css',
  'components/text-field.css',
  'components/lists.css',
  'components/numbers.css',
  'components/colour.css',
  'components/picture-field.css',
  'components/focus-point.css',
  'components/font-picker.css',
  'components/steps.css',
  'components/job-rows.css',
  'components/choice-turn.css',
  'components/talk.css',
  'components/composer.css',
  'components/suggestions.css',
  'components/answerer-chip.css',
  'components/steps-card.css',
  'components/chat.css',
  'components/chat-button.css',
  'components/chat-list.css',
  'components/stops.css',
  'components/dialog.css',
  'components/toast.css',
  'components/badge.css',
  'components/empty-state.css',
  'components/palette.css',
  'components/keys-sheet.css',
  'components/command-palette.css',
  'components/side-nav.css',
  'components/tab-bar.css',
  'components/tool-rail.css',
  'components/canvas.css',
  'components/canvas-rulers.css',
  'components/selection.css',
  'components/text-in-place.css',
  'components/presence.css',
  'components/loupe.css',
  'components/looks.css',
] as const;

export function stripComments(text: string): string {
  return text.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
}

/** Splits at `;` outside parentheses and quotes. */
function splitDecls(text: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let quote = '';
  let now = '';
  for (const c of text) {
    if (quote) {
      if (c === quote) quote = '';
    } else if (c === '"' || c === "'") quote = c;
    else if (c === '(') depth++;
    else if (c === ')') depth--;
    if (c === ';' && depth === 0 && !quote) {
      out.push(now);
      now = '';
    } else now += c;
  }
  out.push(now);
  return out.map((s) => s.trim()).filter(Boolean);
}

export function readSheet(file: string, text: string): Sheet {
  const src = stripComments(text);
  const blocks: Block[] = [];
  const statements: Statement[] = [];

  /** Reads from `i` to the matching `}` (or the end), under `path`; returns where it stopped. */
  function walk(i: number, path: string[]): number {
    let chunk = '';
    let quote = '';
    let depth = 0;
    const own: string[] = [];
    while (i < src.length) {
      const c = src[i] ?? '';
      if (quote) {
        chunk += c;
        if (c === quote) quote = '';
        i++;
        continue;
      }
      if (c === '"' || c === "'") {
        quote = c;
        chunk += c;
        i++;
        continue;
      }
      if (c === '(') depth++;
      if (c === ')') depth--;
      if (c === '{' && depth === 0) {
        // The chunk holds declarations of this block, then the nested block's prelude after the last `;`.
        const cut = chunk.lastIndexOf(';');
        const before = cut === -1 ? '' : chunk.slice(0, cut + 1);
        const prelude = (cut === -1 ? chunk : chunk.slice(cut + 1)).trim();
        own.push(...splitDecls(before));
        i = walk(i + 1, [...path, prelude.replace(/\s+/g, ' ')]);
        chunk = '';
        continue;
      }
      if (c === '}' && depth === 0) {
        own.push(...splitDecls(chunk));
        flush(path, own);
        return i + 1;
      }
      chunk += c;
      i++;
    }
    own.push(...splitDecls(chunk));
    flush(path, own);
    return i;
  }

  function flush(path: string[], own: string[]) {
    const decls: Block['decls'] = [];
    for (const d of own) {
      if (d.startsWith('@')) {
        statements.push({ file, path, text: d.replace(/\s+/g, ' ') });
        continue;
      }
      const colon = d.indexOf(':');
      if (colon === -1) throw new Error(`${file}: cannot read "${d}" under ${path.join(' > ') || 'the top'}`);
      decls.push({ prop: d.slice(0, colon).trim(), value: d.slice(colon + 1).trim().replace(/\s+/g, ' ') });
    }
    if (decls.length && path.length) blocks.push({ file, path, prelude: path[path.length - 1] ?? '', decls });
  }

  walk(0, []);
  return { file, text, blocks, statements };
}

export function loadSheets(): Sheet[] {
  return SHEETS.map((name) => readSheet(name, readFileSync(STYLES_DIR + name, 'utf8')));
}

export function loadIndex(): Sheet {
  return readSheet('index.css', readFileSync(STYLES_DIR + 'index.css', 'utf8'));
}

/** Every custom property a sheet declares. */
export function declared(sheets: readonly Sheet[]): Set<string> {
  const out = new Set<string>();
  for (const s of sheets) for (const b of s.blocks) for (const d of b.decls) if (d.prop.startsWith('--')) out.add(d.prop);
  return out;
}

/** Every custom property read through var(), with the files that read it. */
export function readThroughVar(sheets: readonly Sheet[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const s of sheets)
    for (const b of s.blocks)
      for (const d of b.decls)
        for (const m of d.value.matchAll(/var\(\s*(--[\w-]+)/g)) {
          const name = m[1] ?? '';
          const files = out.get(name) ?? new Set<string>();
          files.add(s.file);
          out.set(name, files);
        }
  return out;
}

/** The selectors of a prelude, split at top-level commas. */
export function selectors(prelude: string): string[] {
  const out: string[] = [];
  let depth = 0;
  let now = '';
  for (const c of prelude) {
    if (c === '(' || c === '[') depth++;
    if (c === ')' || c === ']') depth--;
    if (c === ',' && depth === 0) {
      out.push(now.trim());
      now = '';
    } else now += c;
  }
  if (now.trim()) out.push(now.trim());
  return out;
}

/** A block's declarations of custom properties as a map. */
export function props(block: Block): Map<string, string> {
  return new Map(block.decls.filter((d) => d.prop.startsWith('--')).map((d) => [d.prop, d.value]));
}

/** The comment table of the six ranges in tokens.css: one line per range, `name  from  below`. */
export type Range = { name: string; from: number; below: number | null };

export function readRanges(text: string): Range[] {
  const table = /RANGES:([\s\S]*?)\*\//.exec(text);
  if (!table) throw new Error('tokens.css has no RANGES table');
  const out: Range[] = [];
  for (const line of (table[1] ?? '').split('\n')) {
    const m = /^\s*\*?\s*([a-z][a-z ]*?)\s{2,}(\d+)\s+(\d+|—)\s{2,}/.exec(line);
    if (m) out.push({ name: m[1] ?? '', from: Number(m[2]), below: m[3] === '—' ? null : Number(m[3]) });
  }
  return out;
}
