// Copy and paste by their keys, through the copy or the paste the browser itself makes of the press: the text comes
// and goes with the event, so nobody is asked for leave to read the clipboard, as a script of the page's would be.

/** What ends the wait for it: the browser tells its copy or paste before the key comes up or another goes down. */
const ENDS = ['keyup', 'keydown'] as const;

/**
 * Hears the browser's own copy or paste of a key just pressed, wherever it is told (to the body, where no text is
 * chosen). `use` gets the event's clipboard, and the browser's own part of it (a copy of the text chosen in the page)
 * is not made.
 */
export function onClipboardKey(doc: Document, kind: 'copy' | 'paste', use: (clipboard: DataTransfer) => void): void {
  const heard = (event: ClipboardEvent): void => {
    stop();
    event.preventDefault();
    event.stopPropagation();
    if (event.clipboardData) use(event.clipboardData);
  };
  const stop = (): void => {
    doc.removeEventListener(kind, heard, true);
    for (const end of ENDS) doc.removeEventListener(end, stop, true);
  };
  doc.addEventListener(kind, heard, true);
  for (const end of ENDS) doc.addEventListener(end, stop, true);
}
