'use client';
// After a finger's tap opens a sheet on its lift (pointerup), the lift goes on to the mouse events made for pages that
// know no touch: a mousedown on what is under the finger (the page, or the sheet's scrim), which takes focus out of the
// sheet, then a click, which a scrim takes as "close". So the lift's touchend is cancelled, which stops them, as the
// Menu does after a hold. Where the browser does not let it be cancelled, the one click that follows is stopped
// outside the sheet and focus is put back in it. Nothing stays armed: the guard is taken off after that click, or
// after a second when no lift or no click comes.

/** Arms the guard for the lift of the finger that just tapped. `inside` is the sheet's surface (null until drawn). */
export function guardLift(view: Window, inside: () => Element | null): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const regain = (): void => {
    const surface = inside();
    if (!surface || surface.contains(view.document.activeElement)) return;
    const target = surface.querySelector<HTMLElement>('.pu-sheet__title') ?? (surface as HTMLElement);
    target.focus?.({ preventScroll: true });
  };
  const click = (event: MouseEvent): void => {
    const surface = inside();
    if (surface && !surface.contains(event.target as Node | null)) {
      event.stopPropagation();
      event.preventDefault();
    }
    off();
    regain();
  };
  const lifted = (event: TouchEvent): void => {
    view.removeEventListener('touchend', lifted, true);
    if (event.cancelable) {
      event.preventDefault();
      off();
      return;
    }
    view.addEventListener('click', click, true);
  };
  const off = (): void => {
    clearTimeout(timer);
    view.removeEventListener('touchend', lifted, true);
    view.removeEventListener('click', click, true);
  };
  view.addEventListener('touchend', lifted, { capture: true, passive: false });
  timer = setTimeout(off, 1000);
  return off;
}
