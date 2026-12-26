import { ChatButton } from '@mikepro4/pop-ui/draft';
import { useKnobs, type StageOf } from '../src/knob.ts';

export default function OpenChat() {
  const knobs = useKnobs();
  return (
    <ChatButton
      {...knobs}
      onPress={() => console.log('open the chat')}
    />
  );
}

export const stage: StageOf = {
  start: { state: 'unread', more: 'Drag it to another corner' },
  first: ['state', 'label'],
  defaults: { state: 'idle' },
  inCode: { keys: 'The key its tooltip shows.', icon: 'Its icon.' },
};
