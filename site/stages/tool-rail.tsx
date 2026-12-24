import { ToolRail, type Tool } from '@mikepro4/pop-ui/draft';
import { DropIcon, SparkleIcon, TextIcon, TrashIcon, WandIcon } from '@mikepro4/pop-ui/icons';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const tools: Tool[] = [
  { id: 'words', label: 'Words', icon: TextIcon },
  { id: 'fill', label: 'Fill', icon: DropIcon },
  {
    id: 'effects',
    label: 'Effects',
    icon: SparkleIcon,
    tools: [
      { id: 'glow', label: 'Glow', icon: SparkleIcon },
      { id: 'blur', label: 'Blur', icon: DropIcon },
    ],
  },
  { id: 'motion', label: 'Motion', icon: WandIcon, tone: 'key' },
  { id: 'delete', label: 'Delete', icon: TrashIcon, tone: 'danger' },
];

export default function TextTools() {
  const knobs = useKnobs();
  const [chosen, setChosen] = useKnob<string | null>('chosen');
  return (
    <ToolRail
      {...knobs}
      where={{ label: 'Title', icon: TextIcon, hue: 1 }}
      tools={tools}
      chosen={chosen}
      onPick={(tool) => setChosen(tool.id === chosen ? null : tool.id)}
    />
  );
}

export const stage: StageOf = {
  start: { label: 'Text tools', chosen: null },
  first: ['chosen', 'label'],
  knobs: { chosen: { options: [null, 'words', 'fill', 'glow', 'blur', 'motion'] } },
  inCode: { tools: 'The tools, and those a tool holds.', where: 'What they act on.', resetKey: 'The thing in hand: another begins at the top.' },
  width: 360,
};
