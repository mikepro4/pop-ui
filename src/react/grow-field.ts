// What makes a textarea as tall as its text, for every field that grows with its words (Textarea, Composer). Its least
// and its most lines are the stylesheet's.

/** Whether the browser sizes a field by its text itself (field-sizing: content). */
export function growsItself(field: Element): boolean {
  const view = field.ownerDocument.defaultView as (Window & { CSS?: typeof CSS }) | null;
  return Boolean(view?.CSS?.supports?.('field-sizing', 'content'));
}

/** Elsewhere it is measured after each change, the place it stands in held meanwhile so that nothing scrolls round it. */
export function growField(field: HTMLTextAreaElement): void {
  const place = field.parentElement;
  if (place) place.style.minHeight = `${place.offsetHeight}px`;
  field.style.height = 'auto';
  field.style.height = `${field.scrollHeight}px`;
  if (place) place.style.minHeight = '';
}
