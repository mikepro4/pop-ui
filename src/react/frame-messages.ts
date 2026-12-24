'use client';
// The words of the editor's frame (EditorShell, PanelGroup and its edges, Tabs, TopBar, the context menu): kept in
// a module of their own, read only by those parts, so a part that is not one of them pays nothing for them. A
// consumer replaces any of them through MessagesProvider's `frame`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type FrameMessages = {
  /** The shell's name, when it is given no label. */
  editor: string;
  /** The picture's region. */
  picture: string;
  /** An edge's name: "Width of the layers". */
  widthOf: (panel: string) => string;
  /** A foot edge's name: "Height of the timeline". */
  heightOf: (panel: string) => string;
  pixels: (px: number) => string;
  /** The fold button, and the edge's menu: "Fold the layers". */
  fold: (panel: string) => string;
  /** The rail's first button, and the edge's menu: "Open the layers". */
  open: (panel: string) => string;
  /** The tag an edge shows when a release would fold its panel. */
  foldTag: string;
  /** The edge's menu: back to the panel's resting size. */
  toRest: (px: number) => string;
  /** An edge's tooltip: how it is used. */
  edgeHint: (rest: number) => string;
  /** Said when a key folds or opens a panel. */
  folded: (panel: string) => string;
  opened: (panel: string) => string;
  onlyThePicture: string;
  showEverything: string;
  /** The bar. */
  bar: string;
  mainMenu: string;
  /** Which parts that left the bar the main menu now holds. */
  holds: (parts: string) => string;
  /** The adding toolbar's name, and Add… when it shows its plus alone. */
  add: string;
  /** Add…'s word. */
  addMore: string;
  notSaved: string;
  saveToProject: string;
  rename: (title: string) => string;
  /** The title as a reader hears it: "Spring launch, in Harbour", and "Not saved" after it when visiting. */
  inPlace: (title: string, place: string, state: string) => string;
  more: string;
  back: string;
  /** A tab's state after its word. */
  keyedTab: string;
  newCount: (count: number) => string;
  /** The context menu: the field's four lines, the caption, and what Paste says when the browser keeps the clipboard. */
  cut: string;
  copy: string;
  paste: string;
  selectAll: string;
  pasteByKeys: (keys: string) => string;
  /** The name of the menu of text being typed: "Text menu". */
  text: string;
  caption: (kind: string, name: string) => string;
};

export const FRAME_MESSAGES: FrameMessages = {
  editor: 'Editor',
  picture: 'Picture',
  widthOf: (panel) => `Width of the ${panel.toLowerCase()}`,
  heightOf: (panel) => `Height of the ${panel.toLowerCase()}`,
  pixels: (px) => `${px} pixels`,
  fold: (panel) => `Fold the ${panel.toLowerCase()}`,
  open: (panel) => `Open the ${panel.toLowerCase()}`,
  foldTag: 'Fold',
  toRest: (px) => `Back to ${px} px`,
  edgeHint: (rest) => `Drag to resize, double-click for ${rest}`,
  folded: (panel) => `${panel} folded`,
  opened: (panel) => `${panel} open`,
  onlyThePicture: 'Only the picture',
  showEverything: 'Show everything',
  bar: 'Bar',
  mainMenu: 'Main menu',
  holds: (parts) => `Also holds ${parts}`,
  add: 'Add',
  addMore: 'Add…',
  notSaved: 'Not saved',
  saveToProject: 'Save to my project',
  rename: (title) => `${title}: press to rename`,
  inPlace: (title, place, state) => [title, place ? `in ${place}` : '', state].filter(Boolean).join(', '),
  more: 'More',
  back: 'Back',
  keyedTab: 'keyed',
  newCount: (count) => `${count} new`,
  cut: 'Cut',
  copy: 'Copy',
  paste: 'Paste',
  selectAll: 'Select all',
  text: 'Text',
  pasteByKeys: (keys) => `Press ${keys} to paste here: this menu cannot read what you copied`,
  caption: (kind, name) => `${kind} · ${name}`,
};

/** The frame's words in force where a part is drawn: POP UI's, with the consumer's `frame` over them. */
export function useFrameMessages(): FrameMessages {
  const given = useMessages().frame;
  return useMemo(() => (given ? { ...FRAME_MESSAGES, ...given } : FRAME_MESSAGES), [given]);
}
