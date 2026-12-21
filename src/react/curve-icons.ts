// The curve editor's marks: POP UI's own icons, by the editor's names for them.
import { ChainIcon, CopyIcon, CurveIcon, EaseHoldIcon, EyeIcon, EyeOffIcon, FitIcon, LineIcon, ListIcon, MagnetIcon, MinusIcon, NextKeyIcon, PasteIcon, PrevKeyIcon } from '../icons/icons.ts';

export const ICONS = {
  easy: CurveIcon,
  linear: LineIcon,
  hold: EaseHoldIcon,
  flatten: MinusIcon,
  joined: ChainIcon,
  copy: CopyIcon,
  paste: PasteIcon,
  snap: MagnetIcon,
  fit: FitIcon,
  library: ListIcon,
  before: PrevKeyIcon,
  after: NextKeyIcon,
  eye: EyeIcon,
  eyeOff: EyeOffIcon,
} as const;
