import { fingerprint } from '../core/library.js';
import { addBook, findByHash } from '../core/library-store.js';

export async function importPdf(file) {
  const signature = await file.slice(0, 1024).text();
  if (!signature.includes('%PDF-')) throw new DOMException('Invalid header', 'InvalidPDFException');
  const data = await file.arrayBuffer();
  const hash = await fingerprint(data);
  const existing = await findByHash(hash);
  if (existing) return { book: existing, duplicate: true };

  const { PdfReader } = await import('./pdf-reader.js');
  const reader = new PdfReader();
  try {
    const { pageIds } = await reader.open(data);
    const cover = await reader.thumbnail();
    const now = Date.now();
    const book = {
      id: crypto.randomUUID(), type: 'pdf', hash, size: file.size,
      title: file.name.replace(/\.pdf$/i, '').trim() || 'Sans titre',
      pageCount: pageIds.length, lastPageId: pageIds[0], lastOpenedAt: 0,
      addedAt: now, updatedAt: now, hidden: false,
    };
    await addBook(book, file.slice(0, file.size, 'application/pdf'), cover);
    return { book, duplicate: false };
  } finally {
    await reader.close();
  }
}
