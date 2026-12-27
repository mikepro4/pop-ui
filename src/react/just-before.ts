'use client';
// The page as it still stands, a moment before it is another: what a drawing is about to change can be read there, and
// nowhere later.
import { Component, type ReactNode } from 'react';

/** Told just before the page changes, when `of` has: nothing but a class component is. */
export class JustBefore extends Component<{ of: unknown; tell(): void }> {
  override getSnapshotBeforeUpdate(before: { of: unknown }): null {
    if (before.of !== this.props.of) this.props.tell();
    return null;
  }
  // (React asks for one beside the other.)
  override componentDidUpdate(): void {}
  override render(): ReactNode {
    return null;
  }
}
