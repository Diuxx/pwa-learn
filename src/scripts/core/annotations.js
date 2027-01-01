export function annotationChange(page, entries, action) {
  const active = entries.filter(entry => !entry.deletedAt);
  const mark = action.type === 'bookmark';
  const previous = active.find(entry => mark ? entry.kind === 'bookmark' : entry.id === action.id);
  if (!mark && action.id && (!previous || previous.updatedAt !== action.updatedAt)) {
    throw new DOMException('Entry changed', 'InvalidStateError');
  }
  const now = Math.max(Date.now(), (previous?.updatedAt ?? 0) + 1);
  const entry = previous ? { ...previous, updatedAt: now } : {
    bookId: page.bookId, pageId: page.pageId, id: crypto.randomUUID(), createdAt: now, updatedAt: now,
  };

  if (mark) {
    if (previous) entry.deletedAt = now;
    else entry.kind = 'bookmark';
    return entry;
  }
  if (previous?.kind === 'bookmark') throw new TypeError('Use the bookmark control');
  if (action.type === 'remove' && previous) return { ...entry, deletedAt: now };
  if (action.type === 'check' && previous?.kind === 'todo') return { ...entry, done: !previous.done };
  if (action.type !== 'save' || !['note', 'todo'].includes(action.kind)) throw new TypeError('Invalid action');

  const text = action.text.trim();
  if (!text || text.length > 2000) throw new RangeError('Invalid text');
  entry.kind = action.kind;
  entry.text = text;
  if (entry.kind === 'todo') entry.done = previous?.done ?? false;
  else delete entry.done;
  return entry;
}
