// Checks that every commit in a range carries a Signed-off-by line (the Developer Certificate of Origin), as
// CONTRIBUTING.md asks. Merge commits are not counted. No dependency.
//
//   node scripts/dco.mjs <base> <head>     every commit reachable from <head> and not from <base>

import { execFileSync } from 'node:child_process';

const SIGNED_OFF = /^Signed-off-by: \S.* <[^<>\s]+>\s*$/m;

/**
 * @param {string} base
 * @param {string} head
 * @returns {{ sha: string, subject: string }[]} the commits that are not signed off
 */
export function unsigned(base, head) {
  const out = execFileSync('git', ['log', '--no-merges', '--format=%H%x00%s%x00%B%x1e', `${base}..${head}`], {
    maxBuffer: 1 << 28,
  }).toString('utf8');
  return out
    .split('\x1e')
    .map((entry) => entry.replace(/^\n/, ''))
    .filter(Boolean)
    .map((entry) => {
      const [sha = '', subject = '', body = ''] = entry.split('\0');
      return { sha, subject, signed: SIGNED_OFF.test(body) };
    })
    .filter((c) => !c.signed)
    .map(({ sha, subject }) => ({ sha, subject }));
}

const [base, head] = process.argv.slice(2);
if (!base || !head) {
  console.error('Usage: node scripts/dco.mjs <base> <head>');
  process.exitCode = 2;
} else {
  const missing = unsigned(base, head);
  if (missing.length === 0) {
    console.log('Every commit is signed off.');
  } else {
    console.error(`${missing.length} commit${missing.length === 1 ? ' is' : 's are'} not signed off:\n`);
    for (const c of missing) console.error(`  ${c.sha.slice(0, 12)}  ${c.subject}`);
    console.error('\nSign each one: git commit --amend -s for the last, or git rebase --signoff <base> for all, then push again.');
    process.exitCode = 1;
  }
}
