// The guard: what may never enter this repository's history.
//
// This repository is public and its history cannot be taken back, so a few things are refused before they are
// committed (by the pre-commit hook) and again before they are merged (by CI):
//
//   - a package of POP's private repository, named anywhere (POP UI depends on nothing of POP's);
//   - shader source, GLSL or WGSL (no shader belongs in POP UI's 0.x releases);
//   - a raster picture or a video anywhere but under docs/pictures/ (which carries its own notice);
//   - .env files and anything that looks like a key, a token or a database address with a password in it.
//
// It has no dependency and needs only Node and git.
//
//   node scripts/guard.mjs                the files staged for the next commit (what the hook runs)
//   node scripts/guard.mjs --all          every file git tracks (what CI runs)
//   node scripts/guard.mjs --diff <ref>   the files changed since <ref> (CI, on a pull request's base)
//   node scripts/guard.mjs --files a b    the named files, read from the disk
//
// It prints each refusal as `file:line  what was found` and exits with 1, or says how many files it read and
// exits with 0.

import { execFileSync } from 'node:child_process';
import { readFileSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * @typedef {{ file: string, line: number, rule: string, message: string }} Refusal
 * @typedef {{ rule: string, message: string, pattern: RegExp }} ContentRule
 */

/** The only file whose text is not read for the content rules: this one, which must spell the patterns out. */
const SELF = new Set(['scripts/guard.mjs']);

/** Where pictures may live. Everything there is checked by a person and carries its own notice. */
const PICTURES_DIR = 'docs/pictures/';

const RASTER = new Set(['png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'bmp', 'ico']);
const VIDEO = new Set(['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv']);
const SHADER = new Set(['glsl', 'vert', 'frag', 'wgsl']);

/** @type {readonly ContentRule[]} */
const CONTENT_RULES = [
  {
    rule: 'private package',
    message: 'names a package of POP\'s private repository (@poppp/...). POP UI depends on nothing of POP\'s',
    pattern: /(?<![\w-])@poppp\//,
  },
  { rule: 'shader', message: 'holds shader source (gl_FragColor)', pattern: /\bgl_FragColor\b/ },
  { rule: 'shader', message: 'holds shader source (gl_Position)', pattern: /\bgl_Position\b/ },
  { rule: 'shader', message: 'holds shader source (#version 300 es)', pattern: /#version\s+300\s+es\b/ },
  { rule: 'shader', message: 'holds shader source (a precision statement)', pattern: /\bprecision\s+(?:lowp|mediump|highp)\s+float\b/ },
  { rule: 'shader', message: 'holds WGSL shader source (@fragment)', pattern: /(?<![\w.-])@fragment(?![\w-])/ },
  { rule: 'shader', message: 'holds WGSL shader source (@vertex)', pattern: /(?<![\w.-])@vertex(?![\w-])/ },
  { rule: 'secret', message: 'holds a private key', pattern: /-----BEGIN [A-Z ]*PRIVATE KEY-----/ },
  { rule: 'secret', message: 'holds what looks like an AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'secret', message: 'holds what looks like a GitHub token', pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}/ },
  { rule: 'secret', message: 'holds what looks like a GitHub token', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}/ },
  { rule: 'secret', message: 'holds what looks like an Anthropic key', pattern: /\bsk-ant-[A-Za-z0-9_-]{10,}/ },
  { rule: 'secret', message: 'holds what looks like an API key (sk-...)', pattern: /\bsk-[A-Za-z0-9]{20,}/ },
  { rule: 'secret', message: 'holds what looks like a Slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { rule: 'secret', message: 'holds what looks like a Resend key', pattern: /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}/ },
  { rule: 'secret', message: 'holds a MongoDB address with a user in it', pattern: /\bmongodb(?:\+srv)?:\/\/[^\s'"`]*@/ },
  { rule: 'secret', message: 'holds a Postgres address with a user in it', pattern: /\bpostgres(?:ql)?:\/\/[^\s'"`]*@/ },
  { rule: 'secret', message: 'holds a Redis address with a user in it', pattern: /\brediss?:\/\/[^\s'"`]*@/ },
];

/**
 * Checks one file by its path and its bytes. Paths are relative to the repository, with forward slashes.
 * @param {string} file
 * @param {Buffer} bytes
 * @returns {Refusal[]}
 */
export function checkFile(file, bytes) {
  /** @type {Refusal[]} */
  const found = [];
  const name = path.posix.basename(file);
  const ext = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';

  if (name === '.env' || name.startsWith('.env.')) {
    found.push({ file, line: 0, rule: 'secret', message: 'is an .env file; settings with secrets never enter the repository' });
  }
  if (SHADER.has(ext)) {
    found.push({ file, line: 0, rule: 'shader', message: `is a shader file (.${ext}); no shader belongs in POP UI` });
  }
  if ((RASTER.has(ext) || VIDEO.has(ext)) && !file.startsWith(PICTURES_DIR)) {
    const kind = VIDEO.has(ext) ? 'a video' : 'a raster picture';
    found.push({ file, line: 0, rule: 'picture', message: `is ${kind} (.${ext}) outside ${PICTURES_DIR}; draw it with CSS or SVG, or put it there and name it in the pull request` });
  }

  if (SELF.has(file) || isBinary(bytes)) return found;

  const lines = bytes.toString('utf8').split(/\r?\n/);
  lines.forEach((text, i) => {
    for (const { rule, message, pattern } of CONTENT_RULES) {
      if (pattern.test(text)) found.push({ file, line: i + 1, rule, message });
    }
  });
  return found;
}

/** @param {Buffer} bytes */
function isBinary(bytes) {
  return bytes.subarray(0, 8000).includes(0);
}

/**
 * @param {string[]} args
 * @param {string} cwd
 */
function git(args, cwd) {
  return execFileSync('git', args, { cwd, maxBuffer: 1 << 30 });
}

/**
 * @param {Buffer} out
 * @returns {string[]}
 */
function zList(out) {
  return out.toString('utf8').split('\0').filter(Boolean);
}

/**
 * Reads the files the chosen mode names, as [path, bytes]. Symbolic links and missing files are skipped.
 * @param {string[]} argv
 * @param {string} cwd
 * @returns {{ label: string, files: [string, Buffer][] }}
 */
export function collect(argv, cwd) {
  const [mode, ...rest] = argv;
  /** @param {string[]} list */
  const fromDisk = (list) => {
    /** @type {[string, Buffer][]} */
    const files = [];
    for (const file of list) {
      const full = path.join(cwd, file);
      try {
        if (!lstatSync(full).isFile()) continue;
      } catch {
        continue;
      }
      files.push([file.split(path.sep).join('/'), readFileSync(full)]);
    }
    return files;
  };

  if (mode === undefined || mode === '--staged') {
    const names = zList(git(['diff', '--cached', '--name-only', '--diff-filter=ACMR', '-z'], cwd));
    /** @type {[string, Buffer][]} */
    const files = names.map((file) => [file, git(['show', `:${file}`], cwd)]);
    return { label: 'staged', files };
  }
  if (mode === '--all') {
    return { label: 'tracked', files: fromDisk(zList(git(['ls-files', '-z'], cwd))) };
  }
  if (mode === '--diff') {
    const base = rest[0];
    if (!base) throw new UsageError('--diff needs a git ref to compare with, as in: --diff origin/main');
    const names = zList(git(['diff', '--name-only', '--diff-filter=ACMR', '-z', `${base}...HEAD`], cwd));
    return { label: `changed since ${base}`, files: fromDisk(names) };
  }
  if (mode === '--files') {
    return { label: 'named', files: fromDisk(rest) };
  }
  throw new UsageError(`unknown option ${mode}; use --staged, --all, --diff <ref> or --files <paths>`);
}

class UsageError extends Error {}

/**
 * @param {string[]} argv
 * @param {string} cwd
 * @returns {number} the exit code
 */
export function main(argv, cwd) {
  let collected;
  try {
    collected = collect(argv, cwd);
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    console.error(`The guard could not run: ${text}`);
    return 2;
  }
  const { label, files } = collected;
  const refusals = files.flatMap(([file, bytes]) => checkFile(file, bytes));
  const plural = files.length === 1 ? '' : 's';
  const count = label.startsWith('changed') ? `${files.length} file${plural} ${label}` : `${files.length} ${label} file${plural}`;
  if (refusals.length === 0) {
    console.log(`The guard read ${count}: nothing refused.`);
    return 0;
  }
  console.error(`The guard read ${count} and refused ${refusals.length} thing${refusals.length === 1 ? '' : 's'}:\n`);
  for (const r of refusals) {
    const where = r.line > 0 ? `${r.file}:${r.line}` : r.file;
    console.error(`  ${where}  ${r.message} [${r.rule}]`);
  }
  console.error('\nNothing was changed. Remove these from the commit, or say in the pull request why the guard is wrong.');
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = git(['rev-parse', '--show-toplevel'], process.cwd()).toString('utf8').trim();
  process.exitCode = main(process.argv.slice(2), root);
}
