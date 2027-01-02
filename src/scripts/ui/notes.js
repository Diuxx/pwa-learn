import { normalize, selectBooks } from '../core/library.js';

const labels = { note: 'Notes', todo: 'Pense-bêtes' };
const groups = document.getElementById('groups');
const filters = document.getElementById('filters');
const collapsed = new Set();

function element(tag, text) {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

function entryRow(book, entry, actions, search = false) {
  const row = element('div');
  row.className = 'note-row ' + entry.kind;
  if (entry.kind === 'todo' && !search) {
    const target = element('label');
    const check = element('input');
    check.type = 'checkbox';
    check.checked = entry.done;
    check.setAttribute('aria-label', 'Terminé · ' + entry.text);
    check.onchange = () => actions.check(entry);
    target.append(check);
    row.append(target);
  }

  const open = element('button');
  open.className = 'open-entry';
  open.dataset.entry = entry.id;
  const caption = search ? book.title + ' · ' : '';
  const text = element('span', entry.text ?? 'Marque-page');
  if (entry.done) text.className = 'done';
  open.append(element('small', caption + 'Page ' + entry.pageId), text);
  open.onclick = () => actions.read(book, entry);
  row.append(open);
  if (!search) {
    const menu = element('button', '•••');
    menu.setAttribute('aria-label', 'Options · ' + (entry.text ?? 'Marque-page') + ' · Page ' + entry.pageId);
    menu.setAttribute('aria-haspopup', 'dialog');
    menu.onclick = () => actions.edit(book, entry);
    row.append(menu);
  }
  return row;
}

export function renderNotes(books, entries, actions) {
  const filter = filters.querySelector('[aria-pressed=true]').dataset.filter;
  const byBook = new Map();
  for (const entry of entries) {
    if (filter !== 'all' && entry.kind !== filter) continue;
    if (!byBook.has(entry.bookId)) byBook.set(entry.bookId, []);
    byBook.get(entry.bookId).push(entry);
  }
  groups.replaceChildren();
  for (const book of selectBooks(books, 'title')) {
    const rows = byBook.get(book.id) ?? [];
    if (!rows.length) continue;
    const group = element('details');
    group.open = !collapsed.has(book.id);
    group.ontoggle = () => {
      if (group.open) collapsed.delete(book.id);
      else collapsed.add(book.id);
    };
    const summary = element('summary');
    const title = element('span');
    const count = rows.length + (rows.length === 1 ? ' annotation' : ' annotations');
    title.append(element('strong', book.title), element('small', count + (book.missing ? ' · PDF à ajouter' : '')));
    summary.append(actions.cover(book), title);
    group.append(summary);
    rows.sort((a, b) => Number(a.pageId) - Number(b.pageId) || a.createdAt - b.createdAt);
    for (const row of rows) group.append(entryRow(book, row, actions));
    groups.append(group);
  }
  if (!groups.childElementCount) {
    groups.append(element('p', filter === 'all'
      ? 'Aucune annotation visible. Ouvrez un livre pour ajouter une note, un pense-bête ou un marque-page.'
      : 'Aucune annotation pour ce filtre.'));
  }
  const missing = books.filter(book => book.missing).length;
  const hint = document.getElementById('missing');
  hint.hidden = !missing;
  hint.textContent = `${missing} PDF à ajouter avec le bouton +. Même renommés, les fichiers d’origine seront reconnus.`;
}

export function filterNotes(refresh) {
  filters.onclick = event => {
    const button = event.target.closest('button');
    if (!button) return;
    for (const item of filters.children) item.setAttribute('aria-pressed', String(item === button));
    button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    refresh();
  };
}

export function renderEntryResults(books, entries, query, read) {
  const results = document.getElementById('entryResults');
  results.replaceChildren();
  const term = normalize(query);
  if (!term) return false;
  const visible = new Map(selectBooks(books, 'title').map(book => [book.id, book]));
  for (const kind of ['note', 'todo']) {
    const rows = entries.filter(row => row.kind === kind && visible.has(row.bookId) && normalize(row.text).includes(term));
    if (!rows.length) continue;
    results.append(element('h2', `${labels[kind]} (${rows.length})`));
    for (const row of rows) results.append(entryRow(visible.get(row.bookId), row, { read }, true));
  }
  return results.childElementCount > 0;
}
