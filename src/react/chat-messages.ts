'use client';
// The words of a chat beside an editor (its window, what is said in it, what is typed, the list of chats): kept in a
// module of their own, read only by the chat's parts, so a page without a chat pays nothing for them. A consumer
// replaces any of them through MessagesProvider's `chat`. Who answers is always named by the consumer: no word here
// names a product, a model or a kind of helper, and none is an example of what to ask.
import { useMemo } from 'react';
import { useMessages } from './messages-provider.ts';

export type ChatMessages = {
  // ------------------------------------------------------------------------------------------------ the window
  /** The chat's name, when it is given no label: its landmark's, and the log's. */
  chat: string;
  /** The round button's name, and what opens a folded chat. */
  open: string;
  fold: string;
  /** Larger, and back to its place: the window's button and its menu's line. */
  larger: string;
  smaller: string;
  /** The name of an edge that resizes the window; its value is `size`. */
  resize: string;
  /** The same of the edge that makes the field taller. */
  resizeField: string;
  /** The tag beside an edge being dragged, "380 × 560"; a width alone is said with its unit, "340 px". */
  size: (width: number, height?: number) => string;
  /** The menu's four corners. `mirrored` is true where the page reads from right to left: there the start is the right. */
  snapTo: (corner: 'top-start' | 'top-end' | 'bottom-start' | 'bottom-end', mirrored?: boolean) => string;
  /** After the round button's name while an answer waits to be read: "Open the chat, new answer". */
  newAnswer: string;

  // ------------------------------------------------------------------------------------------- what is said
  /** The name of a message of the person's own, and of one by whoever answers: "Ada said". */
  you: string;
  said: (name: string) => string;
  /** The name of an answer that is still arriving: "Ada is answering". */
  answering: (name: string) => string;
  /** The pill that goes down to the newest words. */
  latest: string;
  copy: string;
  copied: string;
  /** What Copy says where the browser keeps its clipboard to itself. */
  copyFailed: string;
  /** One answer is one step: taken back whole, and put back whole. */
  undoThis: string;
  redoThis: string;
  /** In place of the count of changes, once an answer is taken back. */
  takenBack: string;
  /** The line under what an answer changed: "3 changes, one step". */
  changes: (count: number) => string;
  /** The same as a sentence, at the end of what a screen reader hears: "3 changes." */
  changesSaid: (count: number) => string;
  /** The name of the button that is a changed thing: "Slower title, Scene 1: go to it". */
  goTo: (where: string) => string;
  /** The first line of a changed thing's own menu. */
  goToIt: string;
  backToHere: string;
  tryAgain: string;
  goOn: string;
  /** Beside Try again and Go on, when an answer that did not finish had changed something. */
  undoDone: string;
  /** An answer's end when the consumer gives no reason of its own. */
  ended: Readonly<Record<'failed' | 'stopped', string>>;
  /** A finished answer as a screen reader hears it, once and whole. `who` is `said(name)`; `after` a reason or a count. */
  spoken: (who: string, text: string, after?: string) => string;
  /** The fold of a long answer. */
  showAll: string;
  showLess: string;
  /** Under a question's replies, and after the name of the one that was given. */
  typeYourOwn: string;
  yourAnswer: string;
  /** The name of the list of what goes, or went, with a message. */
  attached: string;

  // -------------------------------------------------------------------------------------------------- work
  working: string;
  stop: string;
  stopNamed: (name: string) => string;
  /** The one action of a job, by the job's name: "Try again, Tall film". */
  actionNamed: (action: string, name: string) => string;
  /** The seconds of work, written once a second: "38 s", "2 min 5 s". */
  seconds: (count: number) => string;
  /** The line that work folds to: "4 steps". */
  steps: (count: number) => string;
  /** After a step's own words, for a screen reader: "step 2 of 3, now". `state` is one of `stepStates`. */
  stepOf: (step: number, count: number, state: string) => string;
  /** `stopped` is the step that work was stopped at; `to-come`, one of a card's that is not next yet. */
  stepStates: Readonly<Record<'done' | 'now' | 'next' | 'failed' | 'stopped' | 'to-come', string>>;
  /** A job's state in a word: it waits for something, it waits its turn, it is being made, and its three ends. */
  jobState: Readonly<Record<'waiting' | 'queued' | 'making' | 'done' | 'failed' | 'stopped', string>>;
  /** Said once as a job's state changes: "Square film: Done", "Tall film failed: The picture was too large." */
  jobSaid: (title: string, state: string, why?: string) => string;

  // ------------------------------------------------------------------------------------ options as pictures
  keep: string;
  kept: (name: string) => string;
  /** The option goes with the next message. */
  referTo: string;
  fullScreen: string;

  // ------------------------------------------------------------------------------------------ what is typed
  /** The field's name. */
  message: string;
  send: string;
  /** Send's words while an answer is being made. */
  sendAfter: string;
  /** The button of what can go with a message, and the name of the same list under a typed slash. */
  add: string;
  leaveOut: (label: string) => string;
  /** How many things go with the message, where there is no room to show them: "2 attached". */
  attachedCount: (count: number) => string;
  /** The list of messages that go after the answer; and one of them: "Waiting: And the ending too". */
  waiting: string;
  waitingText: (text: string) => string;
  edit: string;
  removeWaiting: string;
  /** The row of next steps that came with an answer: by whom, and when nobody is named. */
  writtenBy: (name: string) => string;
  nextSteps: string;
  why: (reason: string) => string;
  /** A next step's own menu. */
  sendIt: string;
  putInField: string;
  notThis: string;
  /** The title of the sheet about whoever answers. */
  whoAnswers: string;
  answerer: Readonly<Record<'connected' | 'working' | 'connecting' | 'not-connected' | 'update' | 'offline', string>>;
  /** The chip's name: "Ada, a detail: Connected". */
  answererNamed: (name: string, detail: string | undefined, state: string) => string;
  /** Said once as the state changes: "Ada, not connected". */
  answererSaid: (name: string, state: string) => string;

  // -------------------------------------------------------------------------------------- the list of chats
  chats: string;
  /** The search field's name and its placeholder. */
  findChat: string;
  newChat: string;
  rename: string;
  delete: string;
  pin: string;
  unpin: string;
  noChats: string;
  noneFound: (query: string) => string;
  clearFind: string;
  /** Said as a search settles: "3 chats". */
  chatsCount: (count: number) => string;
  /** A chat's marks as a screen reader hears them after its name. */
  chatMarks: Readonly<Record<'unread' | 'working', string>>;
};

const counted = (count: number, one: string): string => (count === 1 ? `1 ${one}` : `${count} ${one}s`);

export const CHAT_MESSAGES: ChatMessages = {
  chat: 'Chat',
  open: 'Open the chat',
  fold: 'Fold the chat',
  larger: 'Larger',
  smaller: 'Smaller',
  resize: 'Resize the chat',
  resizeField: 'Resize the field',
  size: (width, height) => (height === undefined ? `${width} px` : `${width} × ${height}`),
  snapTo: (corner, mirrored = false) => {
    const left = corner.endsWith('start') !== mirrored;
    return `Move to the ${corner.startsWith('top') ? 'top' : 'bottom'} ${left ? 'left' : 'right'}`;
  },
  newAnswer: 'new answer',

  you: 'You said',
  said: (name) => `${name} said`,
  answering: (name) => `${name} is answering`,
  latest: 'Latest',
  copy: 'Copy',
  copied: 'Copied',
  copyFailed: 'Not copied: the browser did not allow it',
  undoThis: 'Undo this',
  redoThis: 'Redo this',
  takenBack: 'Taken back',
  changes: (count) => (count === 1 ? '1 change' : `${count} changes, one step`),
  changesSaid: (count) => `${counted(count, 'change')}.`,
  goTo: (where) => `${where}: go to it`,
  goToIt: 'Go to it',
  backToHere: 'Back to here',
  tryAgain: 'Try again',
  goOn: 'Go on',
  undoDone: 'Undo what was done',
  ended: { failed: 'This answer could not be finished.', stopped: 'Stopped before it was finished.' },
  spoken: (who, text, after) => `${who}: ${[text, after].filter(Boolean).join(' ')}`,
  showAll: 'Show all of it',
  showLess: 'Show less',
  typeYourOwn: 'Or type your own answer.',
  yourAnswer: 'your answer',
  attached: 'Attached',

  working: 'Working',
  stop: 'Stop',
  stopNamed: (name) => `Stop ${name}`,
  actionNamed: (action, name) => `${action}, ${name}`,
  seconds: (count) => (count < 60 ? `${count} s` : `${Math.floor(count / 60)} min ${count % 60} s`),
  steps: (count) => counted(count, 'step'),
  stepOf: (step, count, state) => `step ${step} of ${count}, ${state}`,
  stepStates: { done: 'done', now: 'now', next: 'next', failed: 'failed', stopped: 'stopped', 'to-come': 'to come' },
  jobState: { waiting: 'Waiting', queued: 'Queued', making: 'Making', done: 'Done', failed: 'Failed', stopped: 'Stopped' },
  jobSaid: (title, state, why) => (why ? `${title} ${state.toLowerCase()}: ${why}` : `${title}: ${state}`),

  keep: 'Keep',
  kept: (name) => `Kept ${name}`,
  referTo: 'Refer to this',
  fullScreen: 'Full screen',

  message: 'Message',
  send: 'Send',
  sendAfter: 'Send after this answer',
  add: 'Add to the message',
  leaveOut: (label) => `Leave out ${label}`,
  attachedCount: (count) => `${count} attached`,
  waiting: 'Waiting',
  waitingText: (text) => `Waiting: ${text}`,
  edit: 'Edit',
  removeWaiting: 'Do not send it',
  writtenBy: (name) => `Written for this piece by ${name}`,
  nextSteps: 'Next steps',
  why: (reason) => `Why: ${reason}`,
  sendIt: 'Send it',
  putInField: 'Put it in the field',
  notThis: 'Not this',
  whoAnswers: 'Who answers',
  answerer: { connected: 'Connected', working: 'Working', connecting: 'Connecting…', 'not-connected': 'Not connected', update: 'Update needed', offline: 'Offline' },
  answererNamed: (name, detail, state) => (detail ? `${name}, ${detail}: ${state}` : `${name}: ${state}`),
  answererSaid: (name, state) => `${name}, ${state.toLowerCase()}`,

  chats: 'Chats',
  findChat: 'Find a chat',
  newChat: 'New chat',
  rename: 'Rename',
  delete: 'Delete',
  pin: 'Pin',
  unpin: 'Unpin',
  noChats: 'No chats yet',
  noneFound: (query) => `No chat matches “${query}”`,
  clearFind: 'Clear the search',
  chatsCount: (count) => counted(count, 'chat'),
  chatMarks: { unread: 'new answer', working: 'working' },
};

/** The records inside the family: a state's word replaced leaves the others of its record as they are. */
const RECORDS = ['ended', 'stepStates', 'jobState', 'answerer', 'chatMarks'] as const;

/** The chat's words in force where a part is drawn: POP UI's, with the consumer's `chat` over them. */
export function useChatMessages(): ChatMessages {
  const given = useMessages().chat;
  return useMemo(() => {
    if (!given) return CHAT_MESSAGES;
    const words: Record<string, unknown> = { ...CHAT_MESSAGES, ...given };
    for (const record of RECORDS) words[record] = { ...CHAT_MESSAGES[record], ...given[record] };
    return words as ChatMessages;
  }, [given]);
}
