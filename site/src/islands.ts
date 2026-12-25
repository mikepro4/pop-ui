// What is live in a page that is otherwise only read: each piece stands there drawn, and is taken over by React when a reader is
// near it, by a file of its own. One who has asked their browser to save data has it at the first press or key instead.
import { createElement, useLayoutEffect, type ComponentType } from 'react';
import { hydrateRoot } from 'react-dom/client';

/** How far from the window a piece is near. */
const NEAR = '400px';

/** Says that a piece runs (`data-live`), in the frame in which it first has its own measure. */
function Live({ element, part, props }: { element: HTMLElement; part: ComponentType<any>; props: object | undefined }) {
  useLayoutEffect(() => {
    element.dataset.live = '';
  }, [element]);
  return createElement(part, props);
}

/**
 * Wakes each element once. `load` gives what stands in it, exactly as it was drawn there with the same `prefix` for its ids.
 */
export function wakeNear(elements: Iterable<HTMLElement>, prefix: (element: HTMLElement) => string, load: (element: HTMLElement) => Promise<{ part: ComponentType<any>; props?: object } | undefined>): void {
  const wake = (element: HTMLElement): void => {
    if (element.dataset.awake !== undefined) return;
    element.dataset.awake = '';
    void load(element).then((one) => one && hydrateRoot(element, createElement(Live, { element, part: one.part, props: one.props }), { identifierPrefix: prefix(element) }));
  };
  const { saveData } = (navigator as { connection?: { saveData?: boolean } }).connection ?? {};
  /** Several pieces of one thing are near as it is (`data-near`). */
  const near = new Map<Element, HTMLElement[]>();
  const watch = new IntersectionObserver((seen) => {
    for (const { isIntersecting, target } of seen) {
      if (!isIntersecting) continue;
      watch.unobserve(target);
      near.get(target)?.forEach(wake);
    }
  }, { rootMargin: NEAR });
  for (const element of elements) {
    const whole = element.closest('[data-near]') ?? element;
    if (saveData) for (const name of ['pointerdown', 'keydown', 'focusin']) whole.addEventListener(name, () => wake(element), { once: true });
    else {
      near.set(whole, [...(near.get(whole) ?? []), element]);
      watch.observe(whole);
    }
  }
}
