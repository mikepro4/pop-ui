'use client';
// The inspector folded to a rail that still works: the subject's tile, every tab as its icon, each opening its view as a
// flyout beside the rail (toward the picture) without unfolding the panel, then the consumer's few quick controls. In a
// docked panel's rail the dock draws the first button, which opens the panel, where its fold button stood; elsewhere the
// rail draws its own.
import { createElement as h, useContext, useMemo, useRef, useState, type JSX, type ReactNode, type Ref } from 'react';
import { PanelRightIcon } from '../icons/icons.ts';
import { DockRailContext, DockSlotContext } from './dock-slot.ts';
import { isRtl } from './float.ts';
import { leaveFocus } from './focus.ts';
import { useFrameMessages } from './frame-messages.ts';
import { IconButton } from './icon-button.ts';
import { useInspectorMessages } from './inspector-messages.ts';
import { Letter, SubjectTile, subjectWords, tabsFor, type InspectorSubject } from './inspector-subject.ts';
import { openedFrom } from './layers.ts';
import { cx, joinRefs, useBrowserLayoutEffect, type Side } from './parts.ts';
import { Popover } from './popover.ts';
import { saidTab, tabMarks, type Tab } from './tabs.ts';
import { Tooltip } from './tooltip.ts';

export type InspectorRailProps<T extends string = string> = {
  subject: InspectorSubject;
  tabs: readonly Tab<T>[];
  /** true, or why the tab does not apply to the subject: dimmed in place, never removed. */
  applies?(tab: T): true | string;
  /** A tab's body, drawn in its flyout beside the rail. */
  renderTab(tab: T): ReactNode;
  /** A few quick controls under the tabs: IconButtons that open small popovers. */
  quick?: ReactNode;
  /** Open the inspector: the rail's first button, where the fold button was. In a docked panel's rail (`dock.rail`)
   *  the dock draws that button itself and opens the panel. */
  onOpen(): void;
  /** Whether the rail draws its own first button. Default true, but false in a docked panel's rail. */
  openButton?: boolean;
  /** The key that opens the panel, for its button's tooltip: "⌥ ⌘ 2". */
  keys?: string;
  /** The panel's name, from which the rail's is made ("Inspector, folded"). Default messages.inspector.inspector. */
  label?: string;
  className?: string;
  ref?: Ref<HTMLDivElement>;
};

/** Between the rail and a flyout: the air between two surfaces. */
const FLY_GAP = 8;

export function InspectorRail<T extends string = string>(props: InspectorRailProps<T>): JSX.Element {
  const { subject, renderTab, quick } = props;
  const words = useInspectorMessages();
  const frame = useFrameMessages();
  const root = useRef<HTMLDivElement | null>(null);
  const rootRef = useMemo(() => joinRefs<HTMLDivElement | null>(root, props.ref), [props.ref]);
  const slot = useContext(DockSlotContext);
  const inDock = useContext(DockRailContext);
  const label = props.label ?? words.inspector;
  const tabs = tabsFor(props.tabs, props.applies);
  // The tab whose flyout is open; the side of the rail the picture is on, and how far the flyout stands from the tab's
  // button to be FLY_GAP from the rail itself, both read as it opens.
  const [fly, setFly] = useState<{ tab: T; side: Side; offset: number } | null>(null);
  // Unfolded by a key while a flyout is open: the rail is gone from under it, and so is the flyout.
  const away = slot !== null && !slot.folded;
  const flyout = useRef<HTMLDivElement | null>(null);
  // Before the page is painted, with the flyout still there: what was typed in it is kept, as by any leaving, and the
  // keyboard goes to the same tab in the panel.
  useBrowserLayoutEffect(() => {
    if (!away || !fly) return;
    const el = flyout.current;
    const focused = el?.ownerDocument.activeElement;
    // In the flyout, or in something opened from inside it (a field's own menu).
    if (el && focused && openedFrom(el, focused)) {
      leaveFocus(el);
      const tabs = Array.from(root.current?.closest('.pu-dock')?.querySelectorAll<HTMLElement>('.pu-dock__body [role="tab"]') ?? []);
      tabs.find((t) => t.dataset.tab === fly.tab)?.focus({ preventScroll: true });
    }
    setFly(null);
  }, [away]);

  const toward = (): { side: Side; offset: number } => {
    const el = root.current;
    if (!el) return { side: 'left', offset: FLY_GAP };
    const box = el.getBoundingClientRect();
    // Docked, the picture is on the side the panel does not stand at; alone, on the side with more of the window.
    const left = slot ? (slot.side === 'end') === !isRtl(el) : box.left >= (el.ownerDocument.defaultView?.innerWidth ?? 0) - box.right;
    const button = el.querySelector('.pu-inspectorrail__tab')?.getBoundingClientRect();
    return { side: left ? 'left' : 'right', offset: FLY_GAP + (button ? Math.max(0, left ? button.left - box.left : box.right - button.right) : 0) };
  };
  const about = subjectWords(subject, words);
  const openButton = props.openButton ?? !inDock;
  return h(
    'div',
    {
      ref: rootRef,
      role: 'region',
      'aria-label': words.folded(label),
      'data-subject': subject.kind,
      className: cx('pu-inspectorrail', props.className),
    },
    openButton ? h(IconButton, { icon: PanelRightIcon, label: words.open(label), side: 'left', ...(props.keys ? { keys: props.keys } : {}), onClick: () => props.onOpen() }) : null,
    openButton ? h('i', { className: 'pu-inspectorrail__rule', 'aria-hidden': true }) : null,
    h(Tooltip, {
      label: about.name,
      ...(subject.what ? { more: subject.what } : {}),
      side: 'start',
      kind: 'label',
      children: h('span', { className: 'pu-inspectorrail__subject', role: 'img', 'aria-label': about.said }, h(SubjectTile, { subject, alone: true })),
    }),
    h('i', { className: 'pu-inspectorrail__rule', 'aria-hidden': true }),
    tabs.map((tab) => {
      const off = tab.disabled !== undefined && tab.disabled !== false;
      return h(
        'span',
        { key: tab.id, className: 'pu-inspectorrail__tab' },
        h(Popover, {
          label: tab.label,
          title: tab.label,
          open: fly?.tab === tab.id && !off,
          ref: flyout,
          onOpenChange: (open: boolean) => setFly((now) => (open ? { tab: tab.id, ...toward() } : now?.tab === tab.id ? null : now)),
          side: fly?.side ?? 'left',
          align: 'start',
          offset: fly?.offset ?? FLY_GAP,
          // Beside the rail under a finger too: the rail is a desk's (and a tablet's); a phone has the panel's sheet.
          sheet: false,
          trigger: h(IconButton, {
            icon: tab.icon ?? h(Letter, { of: tab.label }),
            label: saidTab(tab, frame.keyedTab),
            ...(tab.keys ? { keys: tab.keys } : {}),
            ...(off ? { disabled: tab.disabled as true | string } : {}),
            side: 'left',
            tone: 'plain',
          }),
          children: h('div', { className: 'pu-inspectorrail__fly' }, fly?.tab === tab.id ? h('div', { className: 'pu-inspector__view' }, renderTab(tab.id)) : null),
        }),
        tabMarks(tab),
      );
    }),
    quick ? h('i', { className: 'pu-inspectorrail__rule', 'aria-hidden': true }) : null,
    quick ? h('div', { className: 'pu-inspectorrail__quick' }, quick) : null,
  );
}
