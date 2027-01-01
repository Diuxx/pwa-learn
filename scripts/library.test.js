import test from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, selectBooks, storageMessage } from '../src/scripts/core/library.js';
import { importPdf } from '../src/scripts/services/import-pdf.js';

const books = [
  { title: 'Été 10', addedAt: 1, lastOpenedAt: 3 },
  { title: 'Été 2', addedAt: 4, lastOpenedAt: 0 },
  { title: 'Atlas', addedAt: 2, lastOpenedAt: 5 },
  { title: 'Été secret', hidden: true },
  { title: 'Été oublié', deletedAt: 6 },
];

test('title search ignores accents, case, hidden books and deleted records', () => {
  assert.deepEqual(selectBooks(books, 'title', ' ETE '), [books[1], books[0]]);
});

test('each library view sorts independently without changing the source order', () => {
  const original = books.slice();
  assert.deepEqual(selectBooks(books, 'title'), [original[2], original[1], original[0]]);
  assert.deepEqual(selectBooks(books, 'addedAt'), [original[1], original[2], original[0]]);
  assert.deepEqual(selectBooks(books, 'lastOpenedAt'), [original[2], original[0], original[1]]);
  assert.deepEqual(books, original);
});

test('duplicate detection uses the SHA-256 of the bytes', async () => {
  const bytes = new TextEncoder().encode('abc');
  assert.equal(await fingerprint(bytes), 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
});

test('a PDF extension alone cannot start an import', async () => {
  await assert.rejects(importPdf(new File(['hello'], 'book.pdf')), { name: 'InvalidPDFException' });
});

test('import errors provide distinct recovery advice', () => {
  assert.match(storageMessage({ name: 'QuotaExceededError' }), /Espace insuffisant/);
  assert.match(storageMessage({ name: 'PasswordException' }), /mot de passe/);
  assert.match(storageMessage({ name: 'ConstraintError' }), /déjà/);
});
