// What a link to a page shows where it is pasted, in a chat, a post or a document: the page's own title, its own sentence, and the
// editor. It says nothing that the page does not say itself: the words are read out of the page's head.
import { SITE } from './sections.ts';

/** docs/pictures/link.png, drawn by scripts/site-pictures.mjs in the size and the theme such pictures are looked at in. */
export const LINK = {
  width: 1200,
  height: 630,
  alt: 'A small motion editor made with POP UI: layers at the left, a moon over the sea in the middle, the values of what is chosen at the right, and a timeline with its keys below.',
} as const;

/** What a page's head says already: its title and its sentence, as they stand in its HTML. */
function saidOf(html: string, address: string): { title: string; says: string } {
  const title = /<title>([^<]+)<\/title>/.exec(html)?.[1];
  const says = /<meta name="description" content="([^"]+)"/.exec(html)?.[1];
  if (!title || !says) throw new Error(`${address} has no ${title ? 'sentence of its own' : 'title'}`);
  return { title: title.replaceAll('"', '&quot;'), says };
}

/** A page with what a link to it shows, and with the one address it is known by. `picture` is where the site gives the picture out. */
export function linked(html: string, address: string, picture: string): string {
  const { title, says } = saidOf(html, address);
  const [at, image] = [SITE + address, SITE + picture];
  const property = (name: string, content: string | number): string => `<meta property="og:${name}" content="${content}"/>`;
  const head = [
    `<link rel="canonical" href="${at}"/>`,
    property('type', 'website'), property('url', at), property('title', title), property('description', says),
    property('image', image), property('image:width', LINK.width), property('image:height', LINK.height), property('image:alt', LINK.alt),
    `<meta name="twitter:card" content="summary_large_image"/><meta name="twitter:image" content="${image}"/>`,
  ].join('');
  return html.replace('</head>', () => `${head}</head>`);
}
