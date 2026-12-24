'use client';
// What throws as it is drawn is put away, and one line stands in its place: the page around it stays, and its words can still be read.
import { Component, createElement as h, type ReactNode } from 'react';
import { Button } from '../../src/react/button.ts';

export type CaughtProps = {
  children: ReactNode;
  /** Start over, by the one that can put more back than what is drawn here; it gives this a new `key`. Left out, what is drawn is mounted anew. */
  onAgain?(): void;
};

export class Caught extends Component<CaughtProps, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  override render(): ReactNode {
    if (!this.state.failed) return this.props.children;
    const again = this.props.onAgain ?? (() => this.setState({ failed: false }));
    return h('p', { className: 'doc-stage__caught', role: 'alert' }, 'The part stopped with an error.', h(Button, { onClick: again, children: 'Start over' }));
  }
}
