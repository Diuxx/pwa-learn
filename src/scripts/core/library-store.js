const VERSION = 1;
let connection;

function migrate(db, previous) {
  if (previous < 1) {
    const books = db.createObjectStore('books', { keyPath: 'id' });
    // Tombstones retain their hash but release the unique slot for a new import.
    books.createIndex('activeHash', 'activeHash', { unique: true });
    db.createObjectStore('files');
    db.createObjectStore('covers');
    const entries = db.createObjectStore('entries', { keyPath: 'id' });
    entries.createIndex('bookId', 'bookId');
  }
}

function database() {
  if (connection) return connection;
  connection = new Promise((resolve, reject) => {
    const request = indexedDB.open('learn', VERSION);
    request.onupgradeneeded = event => migrate(request.result, event.oldVersion);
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
      const request = run(stores);
      tx.oncomplete = () => resolve(request?.result);
    } catch (error) {
      tx.abort();
      reject(error);
    }
  });
}

export async function listBooks() {
  const rows = await transaction(['books'], 'readonly', ({ books }) => books.getAll());
  return rows.filter(book => !book.deletedAt);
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
