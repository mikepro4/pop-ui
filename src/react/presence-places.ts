// Where other people's pointers are, kept outside React: the application tells each place as it comes to it, however often, and
// nothing is drawn again for it. What stands there (PresenceCursors) hears it.
import type { PersonPlace } from './people.ts';

export type PresencePlaces = {
  /** Where somebody's pointer is now; null: nowhere here. */
  tell(id: string, at: PersonPlace | null): void;
  of(id: string): PersonPlace | null;
  /** Hears whom each telling is of. */
  listen(heard: (id: string) => void): () => void;
};

export function createPresencePlaces(): PresencePlaces {
  const places = new Map<string, PersonPlace>();
  const listeners = new Set<(id: string) => void>();
  return {
    tell(id, at) {
      if (at && Number.isFinite(at.x) && Number.isFinite(at.y)) places.set(id, { x: at.x, y: at.y });
      else if (!places.delete(id)) return;
      for (const heard of [...listeners]) heard(id);
    },
    of: (id) => places.get(id) ?? null,
    listen(heard) {
      listeners.add(heard);
      return () => void listeners.delete(heard);
    },
  };
}
