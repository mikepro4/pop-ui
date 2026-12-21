'use client';
// One quiet live region per document, made on first use, through which a hook says what a person cannot see
// (a typed text that was not understood, a reset). Hidden from the eye, heard by a screen reader.

let region: HTMLElement | null = null;

export function announce(words: string): void {
  if (typeof document === 'undefined' || words === '') return;
  if (!region || !region.isConnected || region.ownerDocument !== document) {
    region = document.createElement('div');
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
    document.body.append(region);
  }
  // A new element each time, so the same words said twice are heard twice.
  const line = document.createElement('div');
  line.textContent = words;
  region.replaceChildren(line);
}
