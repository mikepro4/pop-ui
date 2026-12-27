'use client';
// Replaces any of POP UI's words below it. A provider inside another one changes only the words it names; the
// units' names, and a family's own words (`ease`, `timeline`, `picture`, `frame`), are joined, not replaced as a whole.
import { createContext, createElement, useContext, useMemo, type JSX, type ReactNode } from 'react';
import { MESSAGES, type Messages } from './messages.ts';
import { usePageTheme } from './page-theme.ts';

const MessagesContext = createContext<Messages>(MESSAGES);

/** A platform's names are joined, not replaced as a whole: a consumer renames one key and keeps the rest. */
function joinKeys(above: Messages['keys'], given: Messages['keys']): NonNullable<Messages['keys']> {
  const out: NonNullable<Messages['keys']> = { ...above, ...given };
  for (const platform of ['mac', 'windows', 'linux'] as const) out[platform] = { ...above?.[platform], ...given?.[platform] };
  return out;
}

export function MessagesProvider(props: { messages: Partial<Messages>; children: ReactNode }): JSX.Element {
  const above = useContext(MessagesContext);
  const { messages, children } = props;
  const joined = useMemo<Messages>(
    () => {
      const joined: Messages = { ...above, ...messages, units: { ...above.units, ...messages.units } };
      if (above.ease || messages.ease) joined.ease = { ...above.ease, ...messages.ease };
      if (above.timeline || messages.timeline) joined.timeline = { ...above.timeline, ...messages.timeline };
      if (above.picture || messages.picture) joined.picture = { ...above.picture, ...messages.picture };
      if (above.frame || messages.frame) joined.frame = { ...above.frame, ...messages.frame };
      if (above.inspector || messages.inspector) joined.inspector = { ...above.inspector, ...messages.inspector };
      if (above.keys || messages.keys) joined.keys = joinKeys(above.keys, messages.keys);
      if (above.layers || messages.layers) joined.layers = { ...above.layers, ...messages.layers };
      if (above.looking || messages.looking) joined.looking = { ...above.looking, ...messages.looking };
      if (above.choices || messages.choices) joined.choices = { ...above.choices, ...messages.choices };
      if (above.lists || messages.lists) joined.lists = { ...above.lists, ...messages.lists };
      if (above.moments || messages.moments) joined.moments = { ...above.moments, ...messages.moments };
      if (above.numbers || messages.numbers) joined.numbers = { ...above.numbers, ...messages.numbers };
      if (above.held || messages.held) joined.held = { ...above.held, ...messages.held };
      if (above.colour || messages.colour) joined.colour = { ...above.colour, ...messages.colour };
      if (above.feedback || messages.feedback) joined.feedback = { ...above.feedback, ...messages.feedback };
      if (above.pictures || messages.pictures) joined.pictures = { ...above.pictures, ...messages.pictures };
      if (above.looks || messages.looks) joined.looks = { ...above.looks, ...messages.looks };
      if (above.motion || messages.motion) joined.motion = { ...above.motion, ...messages.motion };
      if (above.overlays || messages.overlays) joined.overlays = { ...above.overlays, ...messages.overlays };
      if (above.chat || messages.chat) joined.chat = { ...above.chat, ...messages.chat };
      if (above.scenes || messages.scenes) joined.scenes = { ...above.scenes, ...messages.scenes };
      if (above.places || messages.places) joined.places = { ...above.places, ...messages.places };
      if (above.transitions || messages.transitions) joined.transitions = { ...above.transitions, ...messages.transitions };
      if (above.canvas || messages.canvas) joined.canvas = { ...above.canvas, ...messages.canvas };
      if (above.presence || messages.presence) joined.presence = { ...above.presence, ...messages.presence };
      return joined;
    },
    [above, messages],
  );
  return createElement(MessagesContext.Provider, { value: joined }, children);
}

/** The words in force where a part is drawn. Nearly every part has some, so the page's theme is asked after here too. */
export function useMessages(): Messages {
  usePageTheme();
  return useContext(MessagesContext);
}
