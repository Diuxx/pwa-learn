import { planRestore } from './backup.js';
import { annotationChange } from './annotations.js';

const VERSION = 2;
let connection;

function migrate(db, previous, tx) {
  if (previous < 1) {
    const books = db.createObjectStore('books', { keyPath: 'id' });
    // Tombstones retain their hash but release the unique slot for a new import.
    books.createIndex('activeHash', 'activeHash', { unique: true });
    db.createObjectStore('files');
    db.createObjectStore('covers');
    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('bookId', 'bookId');
  }
  if (previous < 2) {
    tx.objectStore('entries').createIndex('page', ['bookId', 'pageId']);
  }
}

function database() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open('learn', VERSION);
    request.onupgradeneeded = event => migrate(request.result, event.oldVersion, request.transaction);
    request.onerror = () => reject(request.error);
    request.onblocked = () => reject(new DOMException('Close other tabs', 'VersionError'));
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        connection = null;
      };
      resolve(db);
    };
  }).catch(error => {
    connection = null;
    throw error;
  });
  return connection;
}

// Resolve only after commit, including quota checks on blob writes.
async function transaction(names, mode, run) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    const stores = Object.fromEntries(names.map(name => [name, tx.objectStore(name)]));
    tx.onabort = () => reject(tx.error ?? new DOMException('Transaction aborted', 'AbortError'));
    try {
      const request = run(stores, error => {
        tx.abort();
        reject(error);
      });
      tx.oncomplete = () => resolve(request?.result);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

function snapshot(stores) {
  const books = stores.books.getAll();
  const entries = stores.entries.getAll();
  return { books, entries };
}

export async function libraryData() {
  let requests;
  await transaction(['books', 'entries'], 'readonly', stores => { requests = snapshot(stores); });
  return {
    books: requests.books.result.filter(book => !book.deletedAt),
    entries: requests.entries.result.filter(row => !row.deletedAt),
  };
}

export async function restoreBackup(backup) {
  let plan;
  await transaction(['books', 'entries'], 'readwrite', (stores, abort) => {
    const { books, entries } = snapshot(stores);
    // IndexedDB processes requests in order. Plan and write in the same transaction.
    entries.onsuccess = () => {
      try {
        plan = planRestore({ books: books.result, entries: entries.result }, backup);
        for (const book of plan.books) stores.books.put(book);
        for (const entry of plan.entries) stores.entries.add(entry);
      } catch (error) {
        abort(error);
      }
    };
  });
  return plan;
}

export function findByHash(hash) {
  return transaction(['books'], 'readonly', ({ books }) => books.index('activeHash').get(hash));
}

export function readFile(id) {
  return transaction(['files'], 'readonly', ({ files }) => files.get(id));
}

export function readCover(id) {
  return transaction(['covers'], 'readonly', ({ covers }) => covers.get(id));
}

export function attachPdf(book, file, cover) {
  return transaction(['books', 'files', 'covers'], 'readwrite', (stores, abort) => {
    const request = stores.books.get(book.id);
    request.onsuccess = () => {
      const current = request.result;
      if (!current?.missing || current.deletedAt || current.hash !== book.hash) {
        return abort(new DOMException('Library changed', 'InvalidStateError'));
      }
      delete current.missing;
      stores.books.put(current);
      stores.files.add(file, current.id);
      stores.covers.add(cover, current.id);
    };
  });
}

export function addBook(book, file, cover) {
  return transaction(['books', 'files', 'covers'], 'readwrite', stores => {
    stores.books.add({ ...book, activeHash: book.hash });
    stores.files.add(file, book.id);
    stores.covers.add(cover, book.id);
  });
}

function updateBook(id, names, change) {
  return transaction(['books', ...names], 'readwrite', stores => {
    const read = stores.books.get(id);
    read.onsuccess = () => {
      const book = read.result;
      if (!book || book.deletedAt) return;
      book.updatedAt = Date.now();
      change(book, stores);
      stores.books.put(book);
    };
  });
}

export function recordPage(id, pageId) {
  return updateBook(id, [], book => {
    book.lastOpenedAt = book.updatedAt;
    book.lastPageId = pageId;
  });
}

export function setHidden(id, hidden) {
  return updateBook(id, [], book => { book.hidden = hidden; });
}

export function deleteBook(id) {
  return updateBook(id, ['files', 'covers', 'entries'], (book, stores) => {
    book.deletedAt = book.updatedAt;
    delete book.activeHash;
    stores.files.delete(id);
    stores.covers.delete(id);
    const entries = stores.entries.index('bookId').openCursor(id);
    entries.onsuccess = () => {
      const cursor = entries.result;
      if (!cursor) return;
      cursor.update({ ...cursor.value, deletedAt: book.deletedAt, updatedAt: book.updatedAt });
      cursor.continue();
    };
  });
}

function pageQuery(entries, page) {
  return entries.index('page').getAll([page.bookId, page.pageId]);
}

export async function pageEntries(page) {
  const rows = await transaction(['entries'], 'readonly', ({ entries }) => pageQuery(entries, page));
  return rows.filter(row => !row.deletedAt).sort((a, b) => a.createdAt - b.createdAt);
}

// Serialize the read and write across tabs, including bookmark toggles and book deletion.
export function changeEntry(page, action) {
  return transaction(['books', 'entries'], 'readwrite', ({ books, entries }, abort) => {
    const book = books.get(page.bookId);
    const rows = pageQuery(entries, page);
    rows.onsuccess = () => {
      if (!book.result || book.result.deletedAt) return abort(new DOMException('Missing book', 'NotFoundError'));
      try {
        entries.put(annotationChange(page, rows.result, action));
      } catch (error) {
        abort(error);
      }
    };
  });
}
