const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
const hashPattern = /^[0-9a-f]{64}$/;

function requireValid(condition) {
  if (!condition) throw new DOMException('Invalid Learn backup', 'DataError');
}

function timestamp(value) {
  return Number.isSafeInteger(value) && value >= 0 && value <= 8640000000000000;
}

function validPage(id, count) {
  return typeof id === 'string' && /^[1-9]\d*$/.test(id) && Number(id) <= count;
}

function bookData({ id, type, hash, title, size, pageCount, lastPageId, addedAt, updatedAt, lastOpenedAt, hidden }) {
  requireValid(typeof id === 'string' && uuid.test(id) && type === 'pdf');
  requireValid(typeof hash === 'string' && hashPattern.test(hash));
  requireValid(typeof title === 'string' && title.trim() && typeof hidden === 'boolean');
  requireValid(Number.isSafeInteger(size) && size > 0 && Number.isSafeInteger(pageCount) && validPage(lastPageId, pageCount));
  requireValid([addedAt, updatedAt, lastOpenedAt].every(timestamp));
  return { id, type, hash, title, size, pageCount, lastPageId, addedAt, updatedAt, lastOpenedAt, hidden };
}

function entryData({ id, bookId, pageId, kind, createdAt, updatedAt, text, done }, books) {
  requireValid(typeof id === 'string' && uuid.test(id) && validPage(pageId, books.get(bookId)?.pageCount));
  requireValid(timestamp(createdAt) && timestamp(updatedAt) && ['note', 'todo', 'bookmark'].includes(kind));
  const entry = { id, bookId, pageId, kind, createdAt, updatedAt };
  if (kind !== 'bookmark') {
    requireValid(typeof text === 'string' && text.trim() && text.length <= 2000);
    entry.text = text;
  }
  if (kind === 'todo') {
    requireValid(typeof done === 'boolean');
    entry.done = done;
  }
  return entry;
}

export function createBackup({ books, entries }) {
  const active = books.filter(book => !book.deletedAt).map(bookData);
  const index = new Map(active.map(book => [book.id, book]));
  const rows = entries.filter(row => !row.deletedAt && index.has(row.bookId));
  return {
    format: 'learn', version: 1, exportedAt: Date.now(), books: active,
    entries: rows.map(row => entryData(row, index)),
  };
}

export function parseBackup(text) {
  try {
    const data = JSON.parse(text);
    requireValid(data.format === 'learn' && data.version === 1 && timestamp(data.exportedAt));
    requireValid(Array.isArray(data.books) && Array.isArray(data.entries));
    requireValid(![...data.books, ...data.entries].some(row => 'deletedAt' in row));
    const backup = createBackup(data);
    requireValid(backup.entries.length === data.entries.length);
    requireValid(new Set(backup.books.map(book => book.id)).size === backup.books.length);
    requireValid(new Set(backup.books.map(book => book.hash)).size === backup.books.length);
    requireValid(new Set(backup.entries.map(row => row.id)).size === backup.entries.length);
    return backup;
  } catch {
    throw new DOMException('Invalid Learn backup', 'DataError');
  }
}

function bookmarkKey(entry) {
  return entry.bookId + '/' + entry.pageId;
}

// Only add missing data. A backup may predate local edits or deletions.
export function planRestore(local, backup) {
  const hashes = new Map(local.books.filter(book => !book.deletedAt).map(book => [book.hash, book]));
  const ids = new Set(local.books.map(book => book.id));
  const targets = new Map();
  const books = [];
  const entries = [];
  let conflicts = 0;
  for (const book of backup.books) {
    const match = hashes.get(book.hash);
    if (match) {
      requireValid(match.size === book.size && match.pageCount === book.pageCount);
      targets.set(book.id, match.id);
      if (!match.lastOpenedAt && book.lastOpenedAt) {
        books.push({ ...match, lastPageId: book.lastPageId, lastOpenedAt: book.lastOpenedAt,
          updatedAt: Math.max(match.updatedAt, book.updatedAt) });
      }
    } else if (ids.has(book.id)) {
      conflicts++;
    } else {
      targets.set(book.id, book.id);
      books.push({ ...book, activeHash: book.hash, missing: true });
    }
  }

  const existing = new Map(local.entries.map(row => [row.id, row]));
  const marks = new Set(local.entries.filter(row => !row.deletedAt && row.kind === 'bookmark').map(bookmarkKey));
  for (const source of backup.entries) {
    const row = { ...source, bookId: targets.get(source.bookId) };
    const previous = existing.get(row.id);
    if (!row.bookId || previous) {
      if (!previous || previous.deletedAt || Object.keys(row).some(key => previous[key] !== row[key])) conflicts++;
      continue;
    }
    if (row.kind === 'bookmark') {
      const key = bookmarkKey(row);
      if (marks.has(key)) continue;
      marks.add(key);
    }
    entries.push(row);
  }
  return { books, entries, conflicts };
}
