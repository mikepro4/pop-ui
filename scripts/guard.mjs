// The guard: what may never enter this repository's history.
//
// This repository is public and its history cannot be taken back, so a few things are refused before they are
// committed (by the pre-commit hook, once a contributor has switched it on) and before they are merged (by CI):
//
//   - a package of POP's private repository, named anywhere (POP UI depends on nothing of POP's);
//   - shaders (no shader belongs in POP UI's 0.x releases): GLSL and WGSL source as a file or inside another file,
//     and HLSL, Metal, SPIR-V and game-engine shader files by their names;
//   - pictures, films and archives anywhere but under docs/pictures/ (which carries its own notice), known by their
//     name or by their first bytes, and pictures written into text as data: addresses (plain, escaped or as HTML
//     entities) or as base64;
//   - binary data of any kind outside docs/pictures/: a NUL byte, or bytes that are not UTF-8 (this also refuses
//     UTF-16 and Latin-1 text);
//   - .env files, and anything that looks like a key, a token or an address with a password in it;
//   - symbolic links and submodules (none are needed, and both can point outside the repository).
//
// It catches what it knows how to look for. A person or a separate reviewing session still reads every change.
// It has no dependency and needs only Node and git. It never runs anything it reads.
//
//   node scripts/guard.mjs                         the files staged for the next commit (what the hook runs)
//   node scripts/guard.mjs --all                   every file git tracks, as it stands on the disk (what CI runs)
//   node scripts/guard.mjs --diff <base> [<head>]  the files changed between <base> and <head> (HEAD if left out),
//                                                  read from git's objects, never from the disk
//   node scripts/guard.mjs --tree <commit>         every file of <commit>, read from git's objects, never from the
//                                                  disk (the base check runs this over a pull request it never
//                                                  checks out)
//   node scripts/guard.mjs --files a b             the named files, read from the disk
//
// It prints each refusal as `file:line  what was found` and exits with 1, or says how many files it read and
// exits with 0. It never prints what it found, so a key is not copied into a log.

import { execFileSync } from 'node:child_process';
import { isUtf8 } from 'node:buffer';
import { readFileSync, lstatSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * A content rule reads one line at a time. With `with`, it is a pair: it refuses a file only when some line matches
 * `pattern` and some line, the same or another, matches `with`.
 * @typedef {{ file: string, line: number, rule: string, message: string }} Refusal
 * @typedef {{ rule: string, message: string, pattern: RegExp, with?: RegExp }} ContentRule
 * @typedef {{ file: string, kind: 'file' | 'symlink' | 'submodule', bytes: Buffer }} Entry
 */

/** Where pictures may live. Everything there is checked by a person and carries its own notice. */
const PICTURES_DIR = 'docs/pictures/';

/**
 * This file must spell its patterns out. Only the lines between the two markers below, and only in this file at
 * this path, are not read for the rules that would find themselves (private packages and shaders). The exemption
 * holds only while the region is small (at most SELF_MAX_LINES lines between the markers) and holds nothing but
 * data: string and regular-expression literals, object keys, the punctuation of arrays and objects, and comments.
 * Anything else there (a call, a name, an operator, a template string) and nothing is exempt. The other rules
 * still read every line, here as everywhere.
 */
const SELF = 'scripts/guard.mjs';
const SELF_BEGIN = '// guard: the patterns begin';
const SELF_END = '// guard: the patterns end';
const SELF_EXEMPT_RULES = new Set(['private package', 'shader']);
const SELF_MAX_LINES = 90;

const RASTER = new Set([
  'png', 'jpg', 'jpeg', 'gif', 'webp', 'avif', 'heic', 'heif', 'tif', 'tiff', 'bmp', 'ico', 'cur', 'icns',
  'psd', 'exr', 'hdr', 'ktx2', 'jxl', 'ppm', 'pgm', 'pbm', 'pnm', 'pam', 'tga', 'qoi',
]);
const VIDEO = new Set(['mp4', 'mov', 'webm', 'm4v', 'avi', 'mkv', 'ogv', 'mpg', 'mpeg']);
const ARCHIVE = new Set(['zip', '7z', 'rar', 'tar', 'gz', 'tgz']);
const SHADER = new Set([
  'glsl', 'vert', 'frag', 'wgsl', 'vs', 'fs', 'vsh', 'fsh', 'hlsl', 'comp', 'geom', 'tesc', 'tese',
  'metal', 'shader', 'spv', 'cginc', 'usf', 'ush',
]);

/** The first bytes of pictures, films and archives, whatever the file is called. */
/** @type {readonly { what: string, test: (b: Buffer) => boolean }[]} */
const MAGIC = [
  { what: 'a PNG picture', test: (b) => starts(b, [0x89, 0x50, 0x4e, 0x47]) },
  { what: 'a JPEG picture', test: (b) => starts(b, [0xff, 0xd8, 0xff]) },
  { what: 'a GIF picture', test: (b) => ascii(b, 0, 'GIF87a') || ascii(b, 0, 'GIF89a') },
  { what: 'a RIFF file (WebP, AVI or WAV)', test: (b) => ascii(b, 0, 'RIFF') },
  { what: 'an ISO media file (MP4, MOV, HEIC or AVIF)', test: (b) => ascii(b, 4, 'ftyp') },
  { what: 'a Photoshop file', test: (b) => ascii(b, 0, '8BPS') },
  { what: 'a zip archive', test: (b) => starts(b, [0x50, 0x4b, 0x03, 0x04]) || starts(b, [0x50, 0x4b, 0x05, 0x06]) },
  { what: 'a Matroska or WebM film', test: (b) => starts(b, [0x1a, 0x45, 0xdf, 0xa3]) },
  { what: 'an Ogg file', test: (b) => ascii(b, 0, 'OggS') },
  { what: 'an OpenEXR picture', test: (b) => starts(b, [0x76, 0x2f, 0x31, 0x01]) },
  { what: 'a KTX texture', test: (b) => starts(b, [0xab, 0x4b, 0x54, 0x58]) },
  { what: 'a Radiance HDR picture', test: (b) => ascii(b, 0, '#?RADIANCE') || ascii(b, 0, '#?RGBE') },
  { what: 'a JPEG XL picture', test: (b) => starts(b, [0xff, 0x0a]) },
  { what: 'a Netpbm picture (PBM, PGM, PPM or PAM)', test: (b) => NETPBM.test(b.toString('latin1', 0, 512)) },
];

/**
 * A Netpbm picture is plain text when written in ASCII: P1 to P7, white space, perhaps comment lines, then its
 * width as digits (or, for P7, the word that starts its header).
 */
const NETPBM = /^P[1-7]\s+(?:#[^\n]*\n\s*)*(?:\d|(?:WIDTH|HEIGHT|DEPTH|MAXVAL|TUPLTYPE)\b)/;

/** The rules that would find their own patterns in this file: the only ones the self-exemption reaches. */
/** @type {readonly ContentRule[]} */
const SELF_MATCHING_RULES = [
  // guard: the patterns begin
  {
    rule: 'private package',
    message: 'names a package of POP\'s private repository; POP UI depends on nothing of POP\'s',
    pattern: /(?<![\w-])@poppp\//,
  },
  { rule: 'shader', message: 'holds GLSL shader source (the fragment colour)', pattern: /\bgl_FragColor\b/ },
  { rule: 'shader', message: 'holds GLSL shader source (the vertex position)', pattern: /\bgl_Position\b/ },
  { rule: 'shader', message: 'holds GLSL shader source (the fragment coordinate)', pattern: /\bgl_FragCoord\b/ },
  { rule: 'shader', message: 'holds GLSL shader source (a #version line)', pattern: /^\s*#version\s+\d+/ },
  {
    rule: 'shader',
    message: 'holds GLSL shader source (a precision statement)',
    pattern: /\bprecision\s+(?:lowp|mediump|highp)\s+(?:float|int)\b/,
  },
  { rule: 'shader', message: 'holds shader source (a main function)', pattern: /\bvoid\s+main\s*\(/ },
  { rule: 'shader', message: 'holds GLSL shader source (a texture lookup)', pattern: /\btexture2D\s*\(/ },
  // A declaration counts only when the line also ends a statement or assigns: `;` or `=` right after the name, or
  // after a `,` or `)` later on the same line (a parameter list). Prose such as "stored in float form," is not one.
  {
    rule: 'shader',
    message: 'holds GLSL shader source (a uniform, varying, attribute, in or out declaration)',
    pattern: /\b(?:uniform|varying|attribute|in|out)\s+(?:(?:lowp|mediump|highp)\s+)?(?:float|int|[iu]?vec[234]|mat[234]|sampler2D|samplerCube)\s+[A-Za-z_]\w*\s*(?:\[[^\]]*\]\s*)?(?:[;=]|[,)].*[;=])/,
  },
  {
    rule: 'shader',
    message: 'holds WGSL shader source (an entry point)',
    pattern: /(?<![\w.-])@(?:fragment|vertex|compute)(?![\w-])/,
  },
  { rule: 'shader', message: 'holds WGSL shader source (a binding)', pattern: /(?<![\w.-])@(?:group|binding)\s*\(/ },
  { rule: 'shader', message: 'holds WGSL shader source (a uniform or storage variable)', pattern: /\bvar\s*<\s*(?:uniform|storage)\b/ },
  {
    rule: 'shader',
    message: 'holds WGSL shader source (a function and a vector of f32 in the same file)',
    pattern: /\bfn\s+[A-Za-z_]\w*\s*\(/,
    with: /\bvec[234]\s*<\s*f32\s*>/,
  },
  // guard: the patterns end
];

/** The rules whose patterns cannot find themselves, so they need no exemption anywhere. */
/** @type {readonly ContentRule[]} */
const OTHER_RULES = [
  { rule: 'picture', message: 'holds a picture or film written as a data: address', pattern: /\bdata:(?:image|video)\//i },
  { rule: 'picture', message: 'holds a picture or film written as an escaped data: address', pattern: /\bdata%3a(?:image|video)%2f/i },
  {
    rule: 'picture',
    message: 'holds a picture or film written as a data: address with an HTML entity',
    pattern: /\bdata(?:&colon;|&#0*58;?|&#x0*3a;?)(?:image|video)/i,
  },
  {
    rule: 'picture',
    message: 'holds a picture or film written as base64 (known by its first characters)',
    pattern: /(?<![A-Za-z0-9+/])(?:iVBORw0KGgo|\/9j\/4|R0lGOD|UklGR|AAAA[A-Za-z0-9+/][GWm2]Z0eXA)[A-Za-z0-9+/]{40,}/,
  },

  { rule: 'secret', message: 'holds a private key', pattern: /-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY/ },
  { rule: 'secret', message: 'holds what looks like an AWS access key', pattern: /\bAKIA[0-9A-Z]{16}\b/ },
  { rule: 'secret', message: 'holds what looks like a GitHub token', pattern: /\bgh[pousr]_[A-Za-z0-9]{20,}/ },
  { rule: 'secret', message: 'holds what looks like a GitHub token', pattern: /\bgithub_pat_[A-Za-z0-9_]{20,}/ },
  { rule: 'secret', message: 'holds what looks like an Anthropic key', pattern: /\bsk-ant-[A-Za-z0-9_-]{10,}/ },
  { rule: 'secret', message: 'holds what looks like an OpenAI project key', pattern: /\bsk-proj-[A-Za-z0-9_-]{20,}/ },
  { rule: 'secret', message: 'holds what looks like an API key (sk-...)', pattern: /\bsk-(?=[A-Za-z0-9_-]*\d)[A-Za-z0-9_-]{20,}/ },
  { rule: 'secret', message: 'holds what looks like an API key (sk-...)', pattern: /\bsk-[A-Za-z]{40,}/ },
  { rule: 'secret', message: 'holds what looks like a Stripe key', pattern: /\b(?:[srp]k_live|[sr]k_test)_[A-Za-z0-9]{8,}/ },
  { rule: 'secret', message: 'holds what looks like a Google API key', pattern: /\bAIza[0-9A-Za-z_-]{30,}/ },
  { rule: 'secret', message: 'holds what looks like an npm token', pattern: /\bnpm_[A-Za-z0-9]{30,}/ },
  { rule: 'secret', message: 'holds what looks like a Slack token', pattern: /\bxox[baprs]-[A-Za-z0-9-]{10,}/ },
  { rule: 'secret', message: 'holds what looks like a Resend key', pattern: /\bre_[A-Za-z0-9]{6,}_[A-Za-z0-9]{12,}/ },
  {
    rule: 'secret',
    message: 'holds what looks like a JSON web token',
    pattern: /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  },
  { rule: 'secret', message: 'holds what looks like a bearer token', pattern: /\bBearer [A-Za-z0-9._-]{30,}/ },
  { rule: 'secret', message: 'holds a Cloudinary address with a key in it', pattern: /\bcloudinary:\/\/[^\s'"`]*@/ },
  { rule: 'secret', message: 'holds a MongoDB address with a user in it', pattern: /\bmongodb(?:\+srv)?:\/\/[^\s'"`]*@/ },
  { rule: 'secret', message: 'holds a Postgres address with a user in it', pattern: /\bpostgres(?:ql)?:\/\/[^\s'"`]*@/ },
  { rule: 'secret', message: 'holds a Redis address with a user in it', pattern: /\brediss?:\/\/[^\s'"`]*@/ },
  // A password of three characters or fewer (`a:b`, `abc:xyz`) is a placeholder in documentation, not a secret.
  {
    rule: 'secret',
    message: 'holds an address with a user and a password in it',
    pattern: /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@'"`]+:[^\s/@'"`]{4,}@/i,
  },
];

/** @type {readonly ContentRule[]} */
const CONTENT_RULES = [...SELF_MATCHING_RULES, ...OTHER_RULES];

/**
 * @param {Buffer} b
 * @param {number[]} bytes
 */
function starts(b, bytes) {
  return b.length >= bytes.length && bytes.every((v, i) => b[i] === v);
}

/**
 * @param {Buffer} b
 * @param {number} at
 * @param {string} text
 */
function ascii(b, at, text) {
  return b.length >= at + text.length && b.toString('latin1', at, at + text.length) === text;
}

/**
 * Where a quoted string that opens at `at` closes, just past its closing quote; -1 if it does not close on the line.
 * @param {string} line
 * @param {number} at
 */
function endOfString(line, at) {
  const quote = line[at];
  for (let i = at + 1; i < line.length; i++) {
    if (line[i] === '\\') i++;
    else if (line[i] === quote) return i + 1;
  }
  return -1;
}

/**
 * Where a regular-expression literal that opens at `at` closes, just past its flags; -1 if it does not close.
 * @param {string} line
 * @param {number} at
 */
function endOfRegex(line, at) {
  let inClass = false;
  for (let i = at + 1; i < line.length; i++) {
    const c = line[i];
    if (c === '\\') i++;
    else if (c === '[') inClass = true;
    else if (c === ']') inClass = false;
    else if (c === '/' && !inClass) {
      let end = i + 1;
      while (end < line.length && 'dgimsuyv'.includes(line[end] ?? '')) end++;
      return end;
    }
  }
  return -1;
}

/**
 * True when the lines hold only data: string and regular-expression literals, object keys, the punctuation of
 * arrays and objects (`[ ] { } ,`), white space and comments. Nothing in such lines can run.
 * @param {string[]} lines
 */
function onlyData(lines) {
  let inComment = false;
  for (const line of lines) {
    let i = 0;
    while (i < line.length) {
      if (inComment) {
        const close = line.indexOf('*/', i);
        if (close < 0) break;
        inComment = false;
        i = close + 2;
        continue;
      }
      const c = line[i] ?? '';
      if (c === ' ' || c === '\t') i++;
      else if (line.startsWith('//', i)) break;
      else if (line.startsWith('/*', i)) {
        inComment = true;
        i += 2;
      } else if ('[]{},'.includes(c)) i++;
      else if (c === "'" || c === '"') {
        i = endOfString(line, i);
        if (i < 0) return false;
      } else if (c === '/') {
        i = endOfRegex(line, i);
        if (i < 0) return false;
      } else {
        const key = /^[A-Za-z_]\w*\s*:/.exec(line.slice(i));
        if (!key) return false;
        i += key[0].length;
      }
    }
  }
  return !inComment;
}

/**
 * The lines of this file that hold its own patterns, as a set of line numbers counted from 1. Empty unless both
 * markers stand alone on their lines, once each, in order, with at most SELF_MAX_LINES lines between them, and
 * those lines hold only data.
 * @param {string[]} lines
 * @returns {Set<number>}
 */
function selfExemptLines(lines) {
  const begins = lines.flatMap((l, i) => (l.trim() === SELF_BEGIN ? [i] : []));
  const ends = lines.flatMap((l, i) => (l.trim() === SELF_END ? [i] : []));
  const [begin] = begins;
  const [end] = ends;
  if (begins.length !== 1 || ends.length !== 1 || begin === undefined || end === undefined || end < begin) return new Set();
  const inside = lines.slice(begin + 1, end);
  if (inside.length > SELF_MAX_LINES || !onlyData(inside)) return new Set();
  const exempt = new Set();
  for (let i = begin; i <= end; i++) exempt.add(i + 1);
  return exempt;
}

/**
 * Checks one file by its path and its bytes. Paths are relative to the repository, with forward slashes.
 * @param {string} file
 * @param {Buffer} bytes
 * @param {'file' | 'symlink' | 'submodule'} [kind]
 * @returns {Refusal[]}
 */
export function checkFile(file, bytes, kind = 'file') {
  /** @type {Refusal[]} */
  const found = [];
  /** @param {string} rule @param {string} message */
  const refuse = (rule, message) => found.push({ file, line: 0, rule, message });

  // A control character in a path (a newline, a tab, an escape) has no honest use, and a newline in a file's name
  // could start a line of its own in CI's log, where a line of the right form is read as a command to the runner.
  if (/[\u0000-\u001f\u007f-\u009f]/.test(file)) {
    refuse('path', 'has a control character (such as a newline or an escape) in its path; rename it');
    return found;
  }

  if (kind === 'symlink') {
    refuse('link', 'is a symbolic link; POP UI needs none, and a link can point outside the repository');
    return found;
  }
  if (kind === 'submodule') {
    refuse('link', 'is a submodule; POP UI has none in its 0.x releases');
    return found;
  }

  const name = path.posix.basename(file);
  const ext = name.includes('.') ? (name.split('.').pop() ?? '').toLowerCase() : '';
  const pictures = file.startsWith(PICTURES_DIR);

  if (name === '.env' || name.startsWith('.env.') || name.endsWith('.env') || name === '.envrc') {
    refuse('secret', 'is an environment file; settings with secrets never enter the repository');
  }
  if (name === '.gitmodules') {
    refuse('link', 'declares submodules; POP UI has none in its 0.x releases');
  }
  if (SHADER.has(ext)) {
    refuse('shader', `is a shader file (.${ext}); no shader belongs in POP UI`);
  }
  if (!pictures) {
    if (RASTER.has(ext) || VIDEO.has(ext) || ARCHIVE.has(ext)) {
      const what = VIDEO.has(ext) ? 'a film' : ARCHIVE.has(ext) ? 'an archive' : 'a raster picture';
      refuse('picture', `is ${what} (.${ext}) outside ${PICTURES_DIR}; draw it with CSS or SVG, or put it there and name it in the pull request`);
    } else {
      const magic = MAGIC.find((m) => m.test(bytes));
      if (magic) refuse('picture', `is ${magic.what} by its first bytes, whatever its name says, outside ${PICTURES_DIR}`);
    }
    if (bytes.includes(0)) {
      refuse('binary', 'holds binary data (a NUL byte), or text that is not UTF-8 such as UTF-16; only UTF-8 text belongs outside docs/pictures/');
    } else if (!isUtf8(bytes)) {
      refuse('binary', 'is not valid UTF-8 (binary data, or text in another encoding such as Latin-1); only UTF-8 text belongs outside docs/pictures/');
    }
  }

  const text = bytes.toString('utf8');
  const lines = text.split(/\r?\n/);
  const exempt = file === SELF ? selfExemptLines(lines) : new Set();
  /** @param {ContentRule} r @param {number} i */
  const reads = (r, i) => !(r.rule === 'picture' && pictures) && !(exempt.has(i + 1) && SELF_EXEMPT_RULES.has(r.rule));

  const seen = new Set();
  lines.forEach((line, i) => {
    seen.clear();
    for (const r of CONTENT_RULES) {
      if (r.with || seen.has(r.rule) || !reads(r, i)) continue;
      if (r.pattern.test(line)) {
        seen.add(r.rule);
        found.push({ file, line: i + 1, rule: r.rule, message: r.message });
      }
    }
  });

  for (const r of CONTENT_RULES) {
    const other = r.with;
    if (!other) continue;
    const at = lines.findIndex((line, i) => reads(r, i) && r.pattern.test(line));
    if (at >= 0 && lines.some((line, i) => reads(r, i) && other.test(line))) {
      if (!found.some((f) => f.line === at + 1 && f.rule === r.rule)) {
        found.push({ file, line: at + 1, rule: r.rule, message: r.message });
      }
    }
  }
  return found;
}

/**
 * @param {string[]} args
 * @param {string} cwd
 * @param {string | Buffer} [input]
 */
function git(args, cwd, input) {
  return execFileSync('git', args, { cwd, maxBuffer: 1 << 30, ...(input === undefined ? {} : { input }) });
}

/**
 * Turns a ref the caller named into the commit it names, or stops with a usage error. A ref that looks like an
 * option is never passed to git.
 * @param {string | undefined} ref
 * @param {string} what
 * @param {string} cwd
 */
function commit(ref, what, cwd) {
  if (!ref || ref.startsWith('-')) throw new UsageError(`${what} needs a git commit, as in: ${what} origin/main`);
  try {
    return git(['rev-parse', '--verify', '--quiet', '--end-of-options', `${ref}^{commit}`], cwd).toString('utf8').trim();
  } catch {
    throw new UsageError(`git knows no commit ${ref}`);
  }
}

/**
 * Reads many blobs from git's object store in one call.
 * @param {string[]} shas
 * @param {string} cwd
 * @returns {Buffer[]}
 */
function blobs(shas, cwd) {
  if (shas.length === 0) return [];
  const out = git(['cat-file', '--batch'], cwd, `${shas.join('\n')}\n`);
  /** @type {Buffer[]} */
  const result = [];
  let at = 0;
  for (const sha of shas) {
    const eol = out.indexOf(0x0a, at);
    const head = out.toString('utf8', at, eol).split(' ');
    if (head[1] === 'missing' || head.length < 3) throw new Error(`git has no object ${sha}`);
    const size = Number(head[2]);
    result.push(out.subarray(eol + 1, eol + 1 + size));
    at = eol + 1 + size + 1;
  }
  return result;
}

/**
 * @param {string} mode
 * @returns {'file' | 'symlink' | 'submodule'}
 */
function kindOf(mode) {
  if (mode === '120000') return 'symlink';
  if (mode === '160000') return 'submodule';
  return 'file';
}

/**
 * Turns git's "<mode> <sha> ... <path>" records into entries, reading each file's bytes from git, not the disk.
 * @param {{ mode: string, sha: string, file: string }[]} records
 * @param {string} cwd
 * @returns {Entry[]}
 */
function fromGit(records, cwd) {
  const readable = records.filter((r) => kindOf(r.mode) !== 'submodule');
  const bytes = blobs(readable.map((r) => r.sha), cwd);
  /** @type {Map<string, Buffer>} */
  const byFile = new Map(readable.map((r, i) => [r.file, bytes[i] ?? Buffer.alloc(0)]));
  return records.map((r) => ({ file: r.file, kind: kindOf(r.mode), bytes: byFile.get(r.file) ?? Buffer.alloc(0) }));
}

/**
 * Parses `git diff --raw -z --no-renames` output: ":old new oldsha newsha status\0path\0" per file.
 * @param {Buffer} out
 */
function rawRecords(out) {
  const parts = out.toString('utf8').split('\0');
  /** @type {{ mode: string, sha: string, file: string }[]} */
  const records = [];
  for (let i = 0; i + 1 < parts.length; i += 2) {
    const meta = (parts[i] ?? '').replace(/^:/, '').split(' ');
    const file = parts[i + 1] ?? '';
    if (meta.length < 5 || !file) continue;
    records.push({ mode: meta[1] ?? '', sha: meta[3] ?? '', file });
  }
  return records;
}

/**
 * Parses `git ls-files --stage -z` ("<mode> <sha> <stage>\t<path>") or `git ls-tree -r -z`
 * ("<mode> <type> <sha>\t<path>") output.
 * @param {Buffer} out
 * @param {'stage' | 'tree'} format
 */
function listRecords(out, format) {
  return out
    .toString('utf8')
    .split('\0')
    .filter(Boolean)
    .map((line) => {
      const tab = line.indexOf('\t');
      const meta = line.slice(0, tab).split(' ');
      const sha = (format === 'tree' ? meta[2] : meta[1]) ?? '';
      return { mode: meta[0] ?? '', sha, file: line.slice(tab + 1) };
    });
}

/**
 * Reads the files the chosen mode names.
 * @param {string[]} argv
 * @param {string} cwd
 * @returns {{ label: string, files: Entry[] }}
 */
export function collect(argv, cwd) {
  const [mode, ...rest] = argv;
  const filter = '--diff-filter=ACMRT';

  if (mode === undefined || mode === '--staged') {
    const out = git(['diff', '--cached', '--raw', '-z', '--no-renames', '--no-abbrev', filter], cwd);
    return { label: 'staged', files: fromGit(rawRecords(out), cwd) };
  }
  if (mode === '--all') {
    const records = listRecords(git(['ls-files', '--stage', '-z'], cwd), 'stage');
    // Every tracked file as it stands on the disk (in CI the same as the commit), so that `npm run check` reads
    // what is being worked on. A link is known by lstat and never followed; a file missing from the disk is read
    // from git's index instead.
    /** @type {Entry[]} */
    const files = [];
    /** @type {{ mode: string, sha: string, file: string }[]} */
    const fromIndex = [];
    for (const r of records) {
      if (kindOf(r.mode) !== 'file') {
        fromIndex.push(r);
        continue;
      }
      const full = path.join(cwd, r.file);
      let stat;
      try {
        stat = lstatSync(full);
      } catch {
        fromIndex.push(r);
        continue;
      }
      if (stat.isSymbolicLink()) files.push({ file: r.file, kind: 'symlink', bytes: Buffer.alloc(0) });
      else if (stat.isFile()) files.push({ file: r.file, kind: 'file', bytes: readFileSync(full) });
      else fromIndex.push(r);
    }
    return { label: 'tracked', files: [...files, ...fromGit(fromIndex, cwd)] };
  }
  if (mode === '--diff') {
    const [baseRef, headRef = 'HEAD'] = rest;
    const base = commit(baseRef, '--diff', cwd);
    const head = commit(headRef, '--diff', cwd);
    const out = git(['diff', '--raw', '-z', '--no-renames', '--no-abbrev', filter, `${base}...${head}`], cwd);
    return { label: `changed since ${baseRef}`, files: fromGit(rawRecords(out), cwd) };
  }
  if (mode === '--tree') {
    const head = commit(rest[0], '--tree', cwd);
    const out = git(['ls-tree', '-r', '-z', '--full-tree', head], cwd);
    return { label: `in commit ${head.slice(0, 12)}`, files: fromGit(listRecords(out, 'tree'), cwd) };
  }
  if (mode === '--files') {
    /** @type {Entry[]} */
    const files = [];
    for (const file of rest) {
      const full = path.join(cwd, file);
      const rel = path.relative(cwd, full).split(path.sep).join('/');
      let stat;
      try {
        stat = lstatSync(full);
      } catch {
        continue;
      }
      if (stat.isSymbolicLink()) files.push({ file: rel, kind: 'symlink', bytes: Buffer.alloc(0) });
      else if (stat.isFile()) files.push({ file: rel, kind: 'file', bytes: readFileSync(full) });
    }
    return { label: 'named', files };
  }
  throw new UsageError(`unknown option ${mode}; use --staged, --all, --diff <base> [<head>], --tree <commit> or --files <paths>`);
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
  const refusals = files.flatMap((f) => checkFile(f.file, f.bytes, f.kind));
  const plural = files.length === 1 ? '' : 's';
  const trailing = label.startsWith('changed') || label.startsWith('in ');
  const count = trailing ? `${files.length} file${plural} ${label}` : `${files.length} ${label} file${plural}`;
  if (refusals.length === 0) {
    console.log(`The guard read ${count}: nothing refused.`);
    return 0;
  }
  console.error(`The guard read ${count} and refused ${refusals.length} thing${refusals.length === 1 ? '' : 's'}:\n`);
  for (const r of refusals) {
    // Every path is printed escaped and quoted, so no name can write a line of its own into a log.
    const where = JSON.stringify(r.line > 0 ? `${r.file}:${r.line}` : r.file);
    console.error(`  ${where}  ${r.message} [${r.rule}]`);
  }
  console.error('\nNothing was changed. Remove these from the commit, or say in the pull request why the guard is wrong.');
  return 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = git(['rev-parse', '--show-toplevel'], process.cwd()).toString('utf8').trim();
  process.exitCode = main(process.argv.slice(2), root);
}
