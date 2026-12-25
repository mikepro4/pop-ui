// Finding in what is on a page as a person types (Find, part-page.ts). What is found says so of itself (`data-find`), and what
// holds it goes when nothing in it is left (`data-finds`). ↵ opens the first by its own link (`data-opens`). They are
// the page's own: a part that is live inside one of them may draw anything, and none of that is looked at.

/** The words a person types, each of which must be in what is found. */
export function matches(text: string, typed: string): boolean {
  const all = text.toLowerCase();
  return typed.toLowerCase().split(/\s+/).every((word) => all.includes(word));
}

/** Makes one field find in the place it names. */
export function findIn(place: HTMLElement): void {
  const input = place.querySelector('input');
  const said = place.querySelector('[role=status]');
  const within = document.getElementById(place.dataset.within ?? '');
  if (!input || !said || !within) return;
  const items = [...within.querySelectorAll<HTMLElement>('[data-find]')].filter((one) => !one.parentElement?.closest('[data-find]'));
  const groups = [...within.querySelectorAll<HTMLElement>('[data-finds]')].map((group) => ({ group, holds: items.filter((one) => group.contains(one)) }));
  const find = (): void => {
    const typed = input.value.trim();
    let count = 0;
    for (const one of items) {
      const found = !typed || matches(one.dataset.find || (one.textContent ?? ''), typed);
      one.hidden = !found;
      if (found) count += 1;
    }
    for (const { group, holds } of groups) group.hidden = holds.every((one) => one.hidden);
    said.textContent = !typed ? '' : count ? `${count} ${count === 1 ? place.dataset.one : place.dataset.many}` : 'None';
  };
  input.addEventListener('input', find);
  input.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !input.value.trim()) return;
    const first = items.find((one) => !one.hidden && one.querySelector('a[href]'));
    (first?.querySelector<HTMLElement>('a[data-opens]') ?? first?.querySelector<HTMLElement>('a[href]'))?.click();
  });
  // A browser that comes back to the page gives the field its words again.
  if (input.value) find();
}
