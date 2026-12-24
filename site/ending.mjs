// How the site's build ends (build.mjs), by what came of the pages beside the first one.
//
//   every page was made            it ends well
//   some could not be              they are left out and named, the others go out. For a person and for CI that is an error;
//                                  the host puts up the rest
//   none could be                  an error everywhere. Heroku makes a release of a build that succeeds and of no other
//                                  (devcenter.heroku.com/articles/release-phase, build-and-release-using-the-api), so the
//                                  site that is up stays up, all of it, until a build succeeds

/**
 * @param {{ left?: ReadonlyMap<string, string>, error?: unknown }} came  the pages left out, each with why; or why there is none
 * @param {boolean} host
 * @returns {{ code: 0 | 1, says: string }}
 */
export function endOf({ left = new Map(), error }, host) {
  if (error !== undefined) return { code: 1, says: loud('NONE OF THE PAGES BESIDE THE FIRST ONE COULD BE MADE', [error instanceof Error ? error.message : String(error)], host ? 'This build ends with an error, so that the site that is up stays up.' : 'site/out has the first page alone.') };
  if (!left.size) return { code: 0, says: '' };
  return { code: host ? 0 : 1, says: loud(`THE SITE IS WITHOUT ${left.size === 1 ? 'ONE OF ITS PAGES' : `${left.size} OF ITS PAGES`}`, [...left].map(([name, why]) => `/${name}: ${why}`), 'Every other page is in it, with no link to what is not there.') };
}

const loud = (/** @type {string} */ head, /** @type {string[]} */ lines, /** @type {string} */ foot) => ['', `!!! ${head}`, ...lines.flatMap((line) => line.split('\n')).map((line) => `!!!   ${line}`), `!!! ${foot}`, ''].join('\n');
