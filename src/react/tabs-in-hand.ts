'use client';
// A list that is one tab stop though its items hold controls of their own: the controls of the item in hand are in the
// tab order, those of every other item out of it (tabindex -1, so a press or a reader still reaches them), whatever the
// consumer put there. Each control's own tabindex is kept, and given back as its item comes into hand; one that its
// part changes meanwhile (an arrow moving a group's stop) is read again.

const TABBABLE = 'a[href], button, input, select, textarea, summary, iframe, audio[controls], video[controls], [contenteditable], [tabindex]';

/** Keeps it so in `list`, whose items' controls stand in the elements `parts` names, for the item `inHand` says an
 *  element is in or not. Gives a way to work it out again (another item in hand) and to stop, giving every one back. */
export function tabsOnlyIn(list: HTMLElement, parts: string, inHand: (control: Element) => boolean): { again(): void; stop(): void } {
  /** The controls taken out of the order, with the tabindex each had (null: none written). */
  const taken = new Map<Element, string | null>();
  const giveBack = (el: Element, had: string | null): void => {
    if (had === null) el.removeAttribute('tabindex');
    else el.setAttribute('tabindex', had);
    taken.delete(el);
  };
  const Observer = list.ownerDocument.defaultView?.MutationObserver;
  const again = (): void => {
    for (const [el, had] of taken) if (!list.contains(el)) taken.delete(el);
      else if (inHand(el)) giveBack(el, had);
    for (const part of list.querySelectorAll(parts)) {
      for (const el of part.querySelectorAll<HTMLElement>(TABBABLE)) {
        if (el.tabIndex < 0 || inHand(el)) continue;
        taken.set(el, el.getAttribute('tabindex'));
        el.setAttribute('tabindex', '-1');
      }
    }
    // What was written here is not news.
    watch?.takeRecords();
  };
  const heard = (records: MutationRecord[]): void => {
    let news = false;
    for (const r of records) {
      if (r.type === 'attributes') {
        // Written by its own part: what it says now is what it is given back.
        const el = r.target as Element;
        if (taken.has(el)) {
          const now = el.getAttribute('tabindex');
          if (now === '-1') taken.set(el, now);
          else taken.delete(el);
        }
        news = true;
      } else if (Array.from(r.addedNodes).some((n) => n.nodeType === 1)) news = true;
    }
    if (news) again();
  };
  const watch = Observer ? new Observer(heard) : null;
  watch?.observe(list, { subtree: true, childList: true, attributes: true, attributeFilter: ['tabindex'] });
  again();
  return {
    again,
    stop() {
      watch?.disconnect();
      for (const [el, had] of taken) giveBack(el, had);
    },
  };
}
