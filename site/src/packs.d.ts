// The wall's packs of parts, written as the scripts are built (live.mjs).
declare module 'packs' {
  import type { ComponentType } from 'react';
  const packs: readonly (() => Promise<{ default: Readonly<Record<string, ComponentType>> }>)[];
  export default packs;
}
