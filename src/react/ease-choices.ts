// What a part with a library of easings in it hands on to that library, and the names it calls an easing by itself.
import type { EaseLibraryProps, OwnEase } from './ease-library.ts';

export type LibraryChoices = Pick<EaseLibraryProps, 'own' | 'allows' | 'house' | 'houseName' | 'ownInAll' | 'tapKeeps'>;
/** As a part's own props have them. */
type Given = { [K in keyof LibraryChoices]?: LibraryChoices[K] | undefined };

export const choicesOf = ({ own, allows, house, houseName, ownInAll, tapKeeps }: Given): LibraryChoices => ({
  ...(own ? { own } : {}),
  ...(allows ? { allows } : {}),
  ...(house ? { house } : {}),
  ...(houseName !== undefined ? { houseName } : {}),
  ...(ownInAll ? { ownInAll } : {}),
  ...(tapKeeps ? { tapKeeps } : {}),
});

/** The easings that have a name of somebody's: the person's own, then the team's. */
export const namedEases = ({ own, house }: Given): readonly OwnEase[] | undefined => (house ? [...(own ?? []), ...house] : own);
