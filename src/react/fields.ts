'use client';
// The fields POP UI draws (useValue's input), each with a way to ask whether it holds something not yet committed.
// An undo key in such a field with nothing of its own to undo is passed on to the history; any other editable text
// keeps its undo keys.

const fields = new WeakMap<Element, () => boolean>();

export function registerField(element: Element, uncommitted: () => boolean): void {
  fields.set(element, uncommitted);
}

const TEXT_INPUTS = new Set(['', 'text', 'search', 'url', 'tel', 'email', 'password', 'number']);

/** 'none' when the element is not editable text; 'clean' for a POP UI field with nothing uncommitted; 'own' otherwise. */
export function textUndoOf(element: Element | null): 'none' | 'clean' | 'own' {
  if (!element) return 'none';
  const tag = element.tagName;
  const field = element as HTMLInputElement;
  const editable =
    (tag === 'INPUT' && TEXT_INPUTS.has((element.getAttribute('type') ?? '').toLowerCase()) && !field.readOnly && !field.disabled) ||
    (tag === 'TEXTAREA' && !field.readOnly && !field.disabled) ||
    (element as HTMLElement).isContentEditable === true ||
    element.getAttribute('role') === 'textbox';
  if (!editable) return 'none';
  const uncommitted = fields.get(element);
  return uncommitted && !uncommitted() ? 'clean' : 'own';
}
