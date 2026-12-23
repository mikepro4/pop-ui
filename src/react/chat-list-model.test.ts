// The sums of a list of chats, without a page: what a search leaves, which group each chat is drawn in and in what order,
// and which one is in hand once another has gone.
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { rowAfter, rowsFound, rowsOf, sectionsOf, type ChatRow, type ChatSummary } from './chat-list-model.ts';

const chat = (id: string, more: Partial<ChatSummary> = {}): ChatSummary => ({ id, title: id, group: 'a', ...more });
const ids = (rows: readonly ChatRow[]): string => rows.map((row) => row.chat.id).join(' ');

describe('what a search leaves', () => {
  const rows = rowsOf([
    chat('1', { title: 'Écru opening', about: 'Scene 5' }),
    chat('2', { title: 'Square cut', about: 'The end card' }),
    chat('3', { title: 'IŞIK', about: '' }),
    chat('4', { title: 'A calmer end' }),
  ]);
  const found = (query: string): string => ids(rowsFound(rows, query));

  it('is every chat with all of its words, in its title or in what it is about, in the order they had', () => {
    assert.equal(found('end'), '2 4');
    assert.equal(found('card square'), '2', 'one word in each, in any order');
    assert.equal(found('end calmer x'), '');
  });

  it('is found whatever the case and the accents, and whatever the room round its words', () => {
    assert.equal(found('ecru'), '1');
    assert.equal(found('ÉCRU  OPEN '), '1');
    assert.equal(found('ışık'), '3');
    assert.equal(found('isik'), '3');
  });

  it('does not make one word of the end of the title and the start of what it is about', () => {
    assert.equal(found('openingscene'), '');
    assert.equal(found('gscene'), '');
  });

  it('is all of them, and the very same list, while nothing is typed', () => {
    assert.ok(rowsFound(rows, '') === rows);
    assert.ok(rowsFound(rows, '  \n') === rows);
  });

  it('is the application’s to say, which is given the search as it was typed', () => {
    const asked: string[] = [];
    const own = rowsFound(rows, ' End ', ({ id }, query) => {
      asked.push(query);
      return id === '3';
    });
    assert.equal(ids(own), '3');
    assert.deepEqual([...new Set(asked)], [' End ']);
    assert.ok(rowsFound(rows, ' ', () => false) === rows, 'and is not asked for nothing');
  });

  it('goes by the name a chat has now', () => {
    assert.equal(found('square'), '2');
    const renamed = rowsOf(rows.map((row) => (row.chat.id === '2' ? { ...row.chat, title: 'Wide cut' } : row.chat)));
    assert.deepEqual([ids(rowsFound(renamed, 'square')), ids(rowsFound(renamed, 'wide'))], ['', '2']);
  });
});

describe('the groups', () => {
  const groups = [{ id: 'pinned', label: 'Pinned' }, { id: 'none', label: 'Nothing in it' }, { id: 'a', label: 'Today' }];
  const read = (chats: readonly ChatSummary[], given = groups): string[] => sectionsOf(rowsOf(chats), given).map((s) => `${s.label ?? '?'} from ${s.from}: ${ids(s.rows)}`);

  it('stand in the order given, each with its chats in theirs; one with none is left out', () => {
    assert.deepEqual(read([chat('1'), chat('2', { group: 'pinned' }), chat('3'), chat('4', { group: 'pinned' })]), ['Pinned from 0: 2 4', 'Today from 2: 1 3']);
  });

  it('are followed by the chats whose group nobody named, under no label', () => {
    assert.deepEqual(read([chat('1', { group: 'lost' }), chat('2'), chat('3', { group: '' })]), ['Today from 0: 2', '? from 1: 1 3']);
    assert.deepEqual(read([]), []);
    assert.deepEqual(read([chat('1')], []), ['? from 0: 1']);
  });

  it('are drawn once where two have one id', () => {
    assert.deepEqual(read([chat('1'), chat('2')], [{ id: 'a', label: 'Today' }, { id: 'a', label: 'Again' }]), ['Again from 0: 1 2']);
  });
});

describe('two chats of one id', () => {
  it('are two rows, by keys of their own that stay the same', () => {
    const chats = [chat('1'), chat('1', { title: 'Its double' }), chat('2')];
    const keys = rowsOf(chats).map((row) => row.key);
    assert.equal(new Set(keys).size, 3);
    assert.deepEqual(rowsOf(chats).map((row) => row.key), keys);
    assert.equal(rowsOf([chat('2')])[0]!.key, keys[2], 'and a chat’s is its own wherever it stands');
  });
});

describe('the one in hand after another has gone', () => {
  const was = rowsOf(['1', '2', '3', '4'].map((id) => chat(id)));
  const after = (gone: string, stay: string): string | undefined => rowAfter(gone, was, rowsOf(stay.split(' ').filter(Boolean).map((id) => chat(id))))?.chat.id;

  it('is the next that is still there, else the one before', () => {
    assert.equal(after('2', '1 3 4'), '3');
    assert.equal(after('2', '1 4'), '4');
    assert.equal(after('4', '1 2 3'), '3');
    assert.equal(after('3', '1 2'), '2');
  });

  it('is the one there is now, and none where none is left or it was never there', () => {
    const now = rowsOf([chat('3', { title: 'Changed' })]);
    assert.equal(rowAfter('2', was, now)!.chat.title, 'Changed');
    assert.equal(after('2', ''), undefined);
    assert.equal(after('9', '1 2'), undefined);
  });
});
