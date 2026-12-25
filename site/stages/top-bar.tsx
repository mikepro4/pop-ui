import { TopBar } from '@mikepro4/pop-ui/draft';
import { ImageIcon, TextIcon } from '@mikepro4/pop-ui/icons';
import { Button } from '@mikepro4/pop-ui/react';
import { useKnob, useKnobs, type StageOf } from '../src/knob.ts';

const say = (what: string) => () => console.log(what);

export default function Bar() {
  const knobs = useKnobs();
  const [title, setTitle] = useKnob<string>('title');
  return (
    <div style={{ width: '100%' }}>
      <TopBar
        {...knobs}
        title={title}
        onPlace={say('place')}
        onRename={(commit) => setTitle(commit.value)}
        menu={[
          { id: 'projects', label: 'All projects' },
          { type: 'separator' },
          { id: 'keys', label: 'Keys', keys: '?' },
        ]}
        add={{ onAdd: say('add'), keys: 'A', more: 'Add words, a picture or a shape' }}
        adds={[
          { id: 'text', label: 'Text', icon: TextIcon, keys: 'T', onAdd: say('text') },
          { id: 'picture', label: 'Picture', icon: ImageIcon, onAdd: say('picture') },
        ]}
        actions={[
          {
            id: 'share',
            node: <Button>Share</Button>,
            menuLine: { id: 'share', label: 'Share…' },
          },
          { id: 'export', node: <Button tone="chosen">Export</Button>, keep: true },
        ]}
      />
    </div>
  );
}

export const stage: StageOf = {
  start: { title: 'Office tour', place: 'Northwind' },
  first: ['title', 'place', 'form', 'label'],
  defaults: { form: undefined },
  inCode: { onPlace: 'What a press on the place opens.', placeOpens: 'What a reader says it opens.', logo: 'Your mark, in the main menu’s button.', menu: 'The main menu’s lines.', status: 'The saved dot, or how ready it is.', visiting: 'Opened from somebody’s link.', add: 'Its one filled button.', adds: 'The kinds added all day.', mode: 'Your choice of mode.', zoom: 'The zoom’s read-out.', zoomLine: 'That one’s line in the menu.', actions: 'The buttons at its end.', shed: 'The widths at which each part leaves.' },
  wide: true,
};
