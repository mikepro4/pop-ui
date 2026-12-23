'use client';
// The words of loading (ReadinessBadge, ReadinessList, ProgressRing): kept in a module of their own, read only by those
// parts. A consumer replaces any of them through MessagesProvider's `feedback`.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type FeedbackMessages = {
  /** The five states of a thing. */
  waiting: string;
  loading: string;
  preparing: string;
  ready: string;
  couldNotLoad: string;
  /** In place of the seconds it took: it was on the device. */
  here: string;
  /** Everything needed soon is here. */
  readyToPlay: string;
  /** The list's first choice, beside the consumer's part. */
  everything: string;
  everythingHere: string;
  offline: string;
  tryAgain: string;
  replace: string;
  /** What it means that a thing could not load, after its reason. */
  leftOut: string;
  /** In place of a reason that nobody gave. */
  noReason: string;
  copyReason: string;
  /** The list's name and its title. */
  whatItNeeds: string;
  /** Said as a load comes to be shown. */
  loadingNeeds: string;
  /** What a press on the badge gives, in its tooltip. */
  badgeHint: string;
  /** What "ready to play" means, before it. */
  playableHint: string;
  ofTotal: (ready: number, total: number) => string;
  failedCount: (count: number) => string;
  secondsLeft: (seconds: number) => string;
  took: (seconds: number) => string;
  /** How much has come, of how much, in bytes: one size when it is all here. */
  sizeOf: (got: number, all: number) => string;
};

/** Bytes, in the thousands a person buys them in. */
const size = (bytes: number): string => (bytes >= 999.95e6 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes >= 1e5 ? `${(bytes / 1e6).toFixed(1)} MB` : bytes >= 1000 ? `${Math.round(bytes / 1000)} KB` : `${Math.round(bytes)} B`);

export const FEEDBACK_MESSAGES: FeedbackMessages = {
  waiting: 'Waiting',
  loading: 'Loading',
  preparing: 'Getting ready',
  ready: 'Ready',
  couldNotLoad: 'Could not load',
  here: 'On this device',
  readyToPlay: 'Ready to play',
  everything: 'Everything',
  everythingHere: 'Everything is here',
  offline: 'Offline',
  tryAgain: 'Try again',
  replace: 'Replace…',
  leftOut: 'Its layer is left out.',
  noReason: 'No reason was given.',
  copyReason: 'Copy the reason',
  whatItNeeds: 'What this piece needs',
  loadingNeeds: 'Loading what this piece needs',
  badgeHint: 'Press for the list of what it needs.',
  playableHint: 'What it needs first is here, and the rest goes on loading.',
  ofTotal: (ready, total) => `${ready} of ${total}`,
  failedCount: (count) => `${count} could not load`,
  secondsLeft: (seconds) => (seconds < 1 ? 'less than a second left' : seconds < 90 ? `about ${Math.round(seconds)} s left` : `about ${Math.round(seconds / 60)} min left`),
  took: (seconds) => (seconds < 9.95 ? `${Math.max(0.1, seconds).toFixed(1)} s` : seconds < 90 ? `${Math.round(seconds)} s` : `${Math.round(seconds / 60)} min`),
  sizeOf: (got, all) => (got >= all ? size(all) : `${size(got)} of ${size(all)}`),
};

/** The words in force where a part is drawn: POP UI's, with the consumer's `feedback` over them. */
export function useFeedbackWords(): FeedbackMessages {
  const given = useMessages().feedback;
  return useMemo(() => (given ? { ...FEEDBACK_MESSAGES, ...given } : FEEDBACK_MESSAGES), [given]);
}
