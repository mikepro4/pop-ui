import { Composer } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

export default function Ask() {
  const knobs = useKnobs();
  const [value, setValue] = useKnob<string>('value');
  const [working, setWorking] = useKnob<boolean>('working');
  return (
    <Composer
      {...knobs}
      value={value}
      onChange={setValue}
      working={working}
      onStop={() => setWorking(false)}
      onSend={({ text }) => {
        console.log(text);
        setValue('');
        setWorking(true);
      }}
    />
  );
}

export const stage: StageOf = {
  start: { value: '', working: false, placeholder: 'Say what to change' },
  first: ['value', 'placeholder', 'working', 'held', 'lines', 'slash', 'label'],
  knobs: { lines: { min: 1, max: 12, step: 1 } },
  inCode: { attachments: 'What goes with the words.', addMenu: 'The lines of its + button.', tools: 'Your buttons at its start.', end: 'What stands before Send: who answers.', heldAction: 'What the held words offer to do.', waiting: 'What is sent once the answer is done.', draftKey: 'Where a draft is kept in the browser.' },
  width: 360,
};
