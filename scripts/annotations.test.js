import test from 'node:test';
import assert from 'node:assert/strict';
import { annotationChange } from '../src/scripts/core/annotations.js';

const page = { bookId: 'book', pageId: '3' };
const todo = annotationChange(page, [], { type: 'save', kind: 'todo', text: '  Read again  ' });

test('a bookmark toggle leaves at most one active record and preserves deletions', () => {
  const toggle = { type: 'bookmark' };
  const first = annotationChange(page, [todo], toggle);
  const removed = annotationChange(page, [todo, first], toggle);
  const next = annotationChange(page, [todo, removed], toggle);
  assert.equal(first.id, removed.id);
  assert.ok(removed.deletedAt > first.createdAt);
  assert.notEqual(next.id, first.id);
  assert.equal(next.kind, 'bookmark');
  assert.equal(next.deletedAt, undefined);
});

test('editing a completed reminder preserves its page, identity and completion', () => {
  assert.equal(todo.text, 'Read again');
  const done = annotationChange(page, [todo], { ...todo, type: 'check' });
  assert.equal(todo.done, false);
  const edit = annotationChange(page, [done], { ...done, type: 'save', text: 'Review' });
  assert.equal(edit.done, true);
  assert.equal(edit.id, todo.id);
  assert.equal(edit.createdAt, todo.createdAt);
  assert.equal(edit.pageId, '3');
  assert.equal(edit.bookId, 'book');
  const note = annotationChange(page, [edit], { ...edit, type: 'save', kind: 'note' });
  assert.equal(note.done, undefined);
});

test('a stale edit cannot overwrite a change or restore a deleted entry', () => {
  const action = { ...todo, type: 'save', text: 'New' };
  const updated = annotationChange(page, [todo], action);
  const deleted = annotationChange(page, [updated], { ...updated, type: 'remove' });
  assert.ok(deleted.deletedAt);
  for (const entries of [[updated], [deleted], []]) {
    assert.throws(() => annotationChange(page, entries, action), { name: 'InvalidStateError' });
  }
});

test('empty or oversized text and invalid kinds are rejected', () => {
  const save = { type: 'save', kind: 'note' };
  for (const text of ['   ', 'x'.repeat(2001)]) {
    assert.throws(() => annotationChange(page, [], { ...save, text }), RangeError);
  }
  assert.throws(() => annotationChange(page, [], { ...save, kind: 'bookmark', text: 'x' }), TypeError);
});
