'use client';
// One quiet live region per document, made on first use, through which a hook says what a person cannot see
// (a typed text that was not understood, a reset). Hidden from the eye, heard by a screen reader.

const regions = new WeakMap<Document, HTMLElement>();

/** Says `words` in the live region of `where` (the document the value is drawn in; by default the global one). */
export function announce(words: string, where?: Document): void {
  const doc = where ?? (typeof document === 'undefined' ? undefined : document);
  if (!doc || !doc.body || words === '') return;
  let region = regions.get(doc);
  if (!region || !region.isConnected) {
    region = doc.createElement('div');
    region.setAttribute('role', 'status');
    region.setAttribute('aria-live', 'polite');
    region.setAttribute('aria-atomic', 'true');
    region.setAttribute('data-pop-ui-announcer', '');
    Object.assign(region.style, {
      position: 'absolute',
      width: '1px',
      height: '1px',
      margin: '-1px',
      padding: '0',
      border: '0',
      overflow: 'hidden',
      clipPath: 'inset(50%)',
      whiteSpace: 'nowrap',
    });
    doc.body.append(region);
    regions.set(doc, region);
  }
  // A new element each time, so the same words said twice are heard twice.
  const line = doc.createElement('div');
  line.textContent = words;
  region.replaceChildren(line);
}
