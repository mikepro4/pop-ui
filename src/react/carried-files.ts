'use client';
// What is carried over a part and let go on it, and what a paste brings: files of the device's, told apart from a piece
// of a page and from words that come with a picture of themselves. Shared by the parts that take files (PictureField,
// Composer).
//
// Nothing that is let go on the part is opened by the browser, nor a file that has been over it and is let go beside it,
// whatever it lands on (a number, a switch, a text), but on a file input, which takes it, or a text edited in place,
// whose editor may. Every other drop is the page's own. For all of this the part is the last to hear a drop: what a zone
// of the application's own takes, on its way or over the whole page, is left to it. What the part itself takes is
// prevented and not stopped: such a zone hears it after the part, and looks at `defaultPrevented`.
import { useEffect, useRef, useState, type DragEvent as ReactDragEvent, type RefObject } from 'react';
import { typedFieldAt } from './menu-host.ts';
import { ownEvents } from './parts.ts';

const typesOf = (data: DataTransfer | null): string[] => Array.from(data?.types ?? []);
const elementAt = (at: EventTarget | null): Element | null => {
  const node = at as Node | null;
  return node && 'closest' in node ? (node as Element) : (node?.parentElement ?? null);
};

/** What is carried is a file of the device's: a picture dragged out of a page names files too, but comes with markup. */
export function carriesFile(data: DataTransfer | null): boolean {
  const types = typesOf(data);
  return types.includes('Files') && !types.includes('text/html');
}

/** Whether a file let go at `at` may be taken there: by a file input, or by the editor of a text edited in place, which
 *  hears of no drop where the drag over it is refused. */
function takesFiles(at: EventTarget | null): boolean {
  const near = elementAt(at)?.closest('input[type="file"], [contenteditable]');
  return Boolean(near && near.getAttribute('contenteditable') !== 'false');
}

/** The files of a drop or a paste, folders left out. */
export function filesOf(data: DataTransfer | null): File[] {
  const files = Array.from(data?.files ?? []);
  const folders = new Set(
    Array.from(data?.items ?? [])
      .filter((item) => item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory)
      .map((item) => item.getAsFile()?.name),
  );
  return files.filter((file) => !folders.has(file.name));
}

/** The last piece of an address or a path, as a file is named. */
function lastPiece(line: string): string {
  const piece = line.trim().split(/[\\/]/).pop() ?? '';
  try {
    return decodeURIComponent(piece);
  } catch {
    return piece;
  }
}

/**
 * The files of a paste into a text; none where it is a text itself. Words copied in an office program, or in a page, come
 * with a picture of themselves that nobody asked for. A picture copied by itself comes with no words, or with its own
 * markup and address; a file copied in the system's windows, with its name.
 */
export function pastedFiles(data: DataTransfer | null): File[] {
  const files = filesOf(data);
  const words = files.length ? (data?.getData('text/plain').trim() ?? '') : '';
  if (!words) return files;
  const names = new Set(files.map((file) => file.name));
  if (words.split(/[\r\n]+/).every((line) => names.has(lastPiece(line)))) return files;
  const markup = data?.getData('text/html') ?? '';
  return /<img\b/i.test(markup) && !markup.replace(/<!--[^]*?-->|<style[^]*?<\/style>|<[^>]*>/gi, '').trim() ? files : [];
}

/** The words of a link or of a text that is carried. (An address that is the picture itself says nothing.) */
const wordsOf = (data: DataTransfer): string => (data.getData('text/plain') || data.getData('text/uri-list').split(/[\r\n]+/).filter((line) => line && !/^(#|data:)/i.test(line)).join('\n')).trim();
const carriesWords = (data: DataTransfer | null): boolean => typesOf(data).some((type) => type === 'text/plain' || type === 'text/uri-list');
/** Let go at `at`, words are put in by the browser: `at` is a field, and what is carried has words. (A picture out of a page
 *  has an address and its markup alone, of which a field makes nothing.) */
const isTheFields = (data: DataTransfer | null, at: EventTarget | null): boolean => !carriesFile(data) && typesOf(data).includes('text/plain') && Boolean(typedFieldAt(elementAt(at)));

export type CarriedOptions = {
  /** Whether it takes files now. When it does not, nothing shows, and nothing let go on it is opened. */
  takes(): boolean;
  /** The files let go, all in one call, folders left out (none, when only folders were let go). */
  onFiles(files: File[]): void;
  /** Words or a link let go on the part, but words on a field of its own, which takes them itself. A picture out of a page
   *  is a file where the part takes those, else its address. Left out, none of this is the part's. */
  onWords?: ((words: string) => void) | undefined;
};

export type Carried = {
  /** Something the part takes is held over it. */
  over: boolean;
  /** Put these on the part's element. */
  handlers: Record<'onDragStart' | 'onDragEnd' | 'onDragEnter' | 'onDragOver' | 'onDragLeave' | 'onDrop', (event: ReactDragEvent<HTMLElement>) => void>;
};

/** What is carried over a part, and let go on it or beside it. */
export function useCarried(root: RefObject<HTMLElement | null>, options: CarriedOptions): Carried {
  const latest = useRef(options);
  latest.current = options;
  const [over, setOver] = useState(false);
  /** While something that has been carried over the part is still about: takes the listeners off. */
  const watching = useRef<(() => void) | null>(null);
  /** It is a file, which the part has asked for: let go beside the part, it is not opened either. */
  const invited = useRef(false);
  /** It was taken up inside the part: words moved within its own field. */
  const mine = useRef(false);
  const watch = (): void => {
    const view = root.current?.ownerDocument.defaultView;
    if (!view || watching.current) return;
    const inside = (event: DragEvent): boolean => Boolean(root.current?.contains(event.target as Node | null));
    // Heard last, at the window: what anything on the way has taken is prevented by then, and is left to it. The
    // browser would open the rest, a file, a picture or a link of another page, in place of this one or in a tab.
    // Many a zone of an application's begins to listen only once a drag is in the page, which may be after this: so
    // these two are put last again as each event goes in.
    const last = (): void => {
      view.removeEventListener('dragover', untaken);
      view.addEventListener('dragover', untaken);
      view.removeEventListener('drop', drop);
      view.addEventListener('drop', drop);
    };
    const along = (event: DragEvent): void => {
      last();
      if (!inside(event)) setOver(false);
    };
    const untaken = (event: DragEvent): void => {
      const data = event.dataTransfer;
      if (event.defaultPrevented || !data) return;
      // Over the part, words let go on a field of its own are the field's.
      if (inside(event) ? isTheFields(data, event.target) : !invited.current || takesFiles(event.target)) return;
      event.preventDefault();
      data.dropEffect = 'none';
    };
    const drop = (event: DragEvent): void => {
      untaken(event);
      done();
    };
    // Nothing is told when it is let go outside the window or by Esc; the pointer moves again only after it.
    const done = (): void => {
      setOver(false);
      invited.current = false;
      mine.current = false;
      watching.current?.();
      watching.current = null;
    };
    view.addEventListener('dragover', along, true);
    view.addEventListener('drop', last, true);
    view.addEventListener('pointermove', done, true);
    last();
    watching.current = () => {
      view.removeEventListener('dragover', along, true);
      view.removeEventListener('drop', last, true);
      view.removeEventListener('pointermove', done, true);
      view.removeEventListener('dragover', untaken);
      view.removeEventListener('drop', drop);
    };
  };
  useEffect(() => () => watching.current?.(), []);

  const words = (event: ReactDragEvent<HTMLElement>): boolean => Boolean(latest.current.onWords) && !mine.current && carriesWords(event.dataTransfer);
  const carried = (event: ReactDragEvent<HTMLElement>): void => {
    watch();
    const file = carriesFile(event.dataTransfer);
    if (!file && !words(event)) return;
    const takes = !file || latest.current.takes();
    if (file) invited.current = true;
    setOver(takes);
    if (isTheFields(event.dataTransfer, event.target)) return;
    // Prevented when it takes none, too: the browser would open the file in place of the page.
    event.preventDefault();
    event.dataTransfer.dropEffect = takes ? 'copy' : 'none';
  };
  const handlers = ownEvents({
    onDragStart: () => {
      mine.current = true;
    },
    onDragEnd: () => {
      mine.current = false;
    },
    onDragEnter: carried,
    onDragOver: carried,
    onDragLeave: (event: ReactDragEvent<HTMLElement>) => {
      if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setOver(false);
    },
    onDrop: (event: ReactDragEvent<HTMLElement>) => {
      const { dataTransfer: data, target } = event;
      const file = carriesFile(data);
      if (!file && (!words(event) || isTheFields(data, target))) return;
      event.preventDefault();
      setOver(false);
      const { takes, onFiles, onWords } = latest.current;
      const files = !takes() ? [] : file ? filesOf(data) : pastedFiles(data);
      if (file ? takes() : files.length) onFiles(files);
      else if (!file) onWords!(wordsOf(data));
    },
  });
  return { over, handlers };
}
