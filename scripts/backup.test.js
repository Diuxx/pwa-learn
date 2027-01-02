import test from 'node:test';
import assert from 'node:assert/strict';
import { createBackup, parseBackup, planRestore } from '../src/scripts/core/backup.js';

const book = {
  id: crypto.randomUUID(), hash: 'a'.repeat(64), title: 'Été', type: 'pdf', pageCount: 30,
  lastPageId: '23', size: 4000, hidden: true, addedAt: 1, updatedAt: 3, lastOpenedAt: 3,
};
const note = {
  id: crypto.randomUUID(), bookId: book.id, pageId: '15', kind: 'note', text: 'Marées',
  createdAt: 1, updatedAt: 2,
};
const todo = { ...note, id: crypto.randomUUID(), kind: 'todo', done: true };
const mark = { id: crypto.randomUUID(), bookId: book.id, pageId: '30', kind: 'bookmark', createdAt: 3, updatedAt: 3 };
const data = { books: [book], entries: [note, todo, mark] };
const empty = { books: [], entries: [] };
const backup = createBackup(data);

test('export includes hidden books and saved entries without internal data or tombstones', () => {
  const snapshot = createBackup({
    books: [{ ...book, activeHash: book.hash, missing: true, file: 'private' }, { ...book, deletedAt: 3 }],
    entries: [...data.entries, { ...note, deletedAt: 3 }],
  });
  assert.deepEqual(snapshot.books, data.books);
  assert.deepEqual(snapshot.entries, data.entries);
});

test('restore before PDF import retains page IDs, progress and completed reminders', () => {
  const result = planRestore(empty, parseBackup(JSON.stringify(backup)));
  assert.deepEqual(result.books, [{ ...book, activeHash: book.hash, missing: true }]);
  assert.deepEqual(result.entries, data.entries);
  assert.deepEqual(planRestore(result, backup), { ...empty, conflicts: 0 });
});

test('matching a renamed PDF uses its local ID and only restores unread progress', () => {
  const local = { ...book, id: crypto.randomUUID(), title: 'Autre', lastOpenedAt: 0, lastPageId: '1' };
  const result = planRestore({ books: [local], entries: [] }, backup);
  assert.equal(result.books[0].lastPageId, '23');
  assert.equal(result.books[0].title, 'Autre');
  assert.ok(result.entries.every(row => row.bookId === local.id));
  const read = planRestore({ books: [{ ...local, lastOpenedAt: 4 }], entries: result.entries }, backup);
  assert.deepEqual(read, { ...empty, conflicts: 0 });
});

test('local edits, deletions and existing bookmarks survive a conflicting import', () => {
  const local = { books: [book], entries: [
    { ...note, text: 'Local' }, { ...todo, deletedAt: 8 }, { ...mark, id: crypto.randomUUID() },
  ] };
  assert.deepEqual(planRestore(local, backup), { ...empty, conflicts: 2 });
  const deleted = planRestore({ books: [{ ...book, deletedAt: 9 }], entries: [] }, backup);
  assert.equal(deleted.books.length + deleted.entries.length, 0);
});

test('rejects invalid versions, hashes, duplicate IDs, orphan entries and out-of-range pages', () => {
  const invalid = [
    { version: 5 }, { books: [{ ...book, hash: 'bad' }] }, { books: [book, book] },
    { entries: [note, note] }, { entries: [{ ...note, bookId: crypto.randomUUID() }] },
    { entries: [{ ...note, pageId: '31' }] }, { entries: [{ ...todo, done: 'true' }] },
    { entries: [{ ...note, text: ' ' }] }, { entries: [{ ...note, kind: 'invalid' }] },
  ];
  for (const change of invalid) {
    assert.throws(() => parseBackup(JSON.stringify({ ...backup, ...change })), { name: 'DataError' });
  }
  assert.throws(() => parseBackup('{'), { name: 'DataError' });
  assert.throws(() => planRestore({ books: [{ ...book, size: 5 }], entries: [] }, backup), { name: 'DataError' });
});
