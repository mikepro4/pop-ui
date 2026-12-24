import { useState } from 'react';
import { ChatList } from '@mikepro4/pop-ui/draft';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const start = [
  { id: 'calm', title: 'A calmer opening', about: 'The film', when: 'Now', group: 'here' },
  { id: 'title', title: 'Three titles', about: 'The film', when: '2 h', group: 'here' },
  { id: 'square', title: 'The square cut', about: 'The post', when: 'Monday', group: 'earlier' },
];

const groups = [
  { id: 'here', label: 'This piece' },
  { id: 'earlier', label: 'Earlier' },
];

export default function Chats() {
  const knobs = useKnobs();
  const [current, setCurrent] = useKnob<string>('current');
  const [chats, setChats] = useState(start);
  return (
    <ChatList
      {...knobs}
      chats={chats}
      groups={groups}
      current={current}
      onOpen={setCurrent}
      onRename={(id, title) =>
        setChats((now) => now.map((chat) => (chat.id === id ? { ...chat, title } : chat)))
      }
      onDelete={(id) => setChats((now) => now.filter((chat) => chat.id !== id))}
    />
  );
}

export const stage: StageOf = {
  start: { current: 'calm' },
  first: ['current', 'loading', 'label'],
  knobs: { current: { options: ['calm', 'title', 'square'] } },
  inCode: { chats: 'The chats, those of a group in their order.', groups: 'The groups in theirs.', query: 'The words looked for; left out, the list keeps them.', defaultQuery: 'The words it begins with.' },
  width: 320,
};
