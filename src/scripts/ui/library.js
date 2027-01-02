import { filterNotes, renderNotes, renderEntryResults } from './notes.js';
import { createBackup, parseBackup } from '../core/backup.js';
import { forgetDrafts } from './annotations.js';
import { selectBooks, storageMessage } from '../core/library.js';
import { changeEntry, deleteBook, libraryData, restoreBackup, readCover, readFile, setHidden } from '../core/library-store.js';
import { importPdf } from '../services/import-pdf.js';
import { openBook } from './reader.js';

const byId = id => document.getElementById(id);
const home = byId('home');
const dialog = byId('options');
const sort = byId('sort');
const search = byId('search');
const tabs = home.querySelector('.tabs');
const covers = new Map();
let books = [];
let entries = [];
let messageTimer;
let busy = false;

function notify(message, persistent = false) {
  clearTimeout(messageTimer);
  byId('error').textContent = message;
  if (!persistent) messageTimer = setTimeout(() => { byId('error').textContent = ''; }, 3000);
}

function report(error) {
  console.error('Learn', error.name);
  notify(storageMessage(error), error.name === 'VersionError' || error.name === 'SecurityError');
}

async function run(action) {
  if (busy) return;
  busy = true;
  home.inert = true;
  try {
    await action();
  } catch (error) {
    report(error);
  } finally {
    home.inert = false;
    busy = false;
  }
}

function bytes(value) {
  const format = new Intl.NumberFormat('fr', { maximumFractionDigits: 1 });
  if (value < 1024) return value + ' o';
  if (value < 1048576) return format.format(value / 1024) + ' Ko';
  if (value < 1073741824) return format.format(value / 1048576) + ' Mo';
  return format.format(value / 1073741824) + ' Go';
}

const settings = byId('settings');
byId('openSettings').onclick = async () => {
  const size = books.reduce((total, book) => total + (book.missing ? 0 : book.size), 0);
  byId('pdfSize').textContent = bytes(size);
  byId('siteSize').textContent = byId('persistence').textContent = 'Indisponible';
  settings.showModal();
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate?.quota && estimate.usage != null) {
      byId('siteSize').textContent = bytes(estimate.usage) + ' sur ' + bytes(estimate.quota);
    }
    const persisted = await navigator.storage?.persisted?.();
    if (persisted != null) byId('persistence').textContent = persisted ? 'Activé' : 'Non activé';
  } catch (error) {
    console.warn('Estimation indisponible', error.name);
  }
};

byId('settingsBackup').onclick = () => {
  settings.close();
  byId('backup').click();
};

function positionSettings() {
  const heading = byId('library').querySelector('section:not([hidden]) > .section-title');
  (heading ?? byId('welcome')).append(byId('openSettings'));
}

function importMessage() {
  const message = 'Livre ajouté sur cet appareil.';
  if (books.length !== 1) return message;
  try {
    if (localStorage.getItem('learn:bookTip')) return message;
    localStorage.setItem('learn:bookTip', '1');
    return message + ' Appui long ou clic droit pour voir les options.';
  } catch {
    return message;
  }
}

function requestPersistence() {
  navigator.storage?.persist?.().catch(error => console.warn('Persistance indisponible', error.name));
}

function coverUrl(id) {
  if (!covers.has(id)) {
    covers.set(id, readCover(id).then(blob => blob ? URL.createObjectURL(blob) : null));
  }
  return covers.get(id);
}

function cover(book) {
  const image = new Image();
  image.alt = '';
  image.loading = 'lazy';
  image.src = './assets/brand/learn.svg';
  if (book.missing) return image;
  coverUrl(book.id).then(url => {
    if (url && image.isConnected) image.src = url;
  }).catch(report);
  return image;
}

function card(book, recent = false) {
  const button = document.createElement('button');
  button.className = 'book';
  button.dataset.id = book.id;
  button.title = 'Appui long ou clic droit pour voir les options';
  button.setAttribute('aria-keyshortcuts', 'Shift+F10');
  const image = cover(book);
  const caption = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = book.title;
  const meta = document.createElement('small');
  meta.textContent = book.lastOpenedAt
    ? `${recent ? 'Page ' : ''}${book.lastPageId} sur ${book.pageCount}`
    : 'Pas commencé';
  if (book.missing) meta.textContent = 'PDF à ajouter';
  caption.append(title, meta);
  if (recent) {
    const progress = document.createElement('progress');
    progress.max = book.pageCount;
    progress.value = Number(book.lastPageId);
    progress.setAttribute('aria-label', 'Progression');
    caption.append(progress);
  }
  button.append(image, caption);
  return button;
}

function renderRail(id, selection) {
  const section = byId(id);
  const rail = section.querySelector('.rail');
  section.hidden = !selection.length;
  rail.replaceChildren(...selection.map(book => card(book, id === 'recent')));
  rail.scrollLeft = 0;
  updateArrows(rail);
}

function updateArrows(rail) {
  const arrows = rail.parentElement.querySelector('.arrows');
  const [previous, next] = arrows.children;
  const limit = rail.scrollWidth - rail.clientWidth;
  arrows.hidden = limit <= 1;
  previous.disabled = rail.scrollLeft <= 1;
  next.disabled = rail.scrollLeft >= limit - 1;
}

for (const rail of home.querySelectorAll('.rail')) {
  const [previous, next] = rail.parentElement.querySelector('.arrows').children;
  const update = () => updateArrows(rail);
  function slide(direction) {
    rail.scrollBy({ left: direction * rail.clientWidth * .85, behavior: 'smooth' });
  }
  previous.onclick = () => slide(-1);
  next.onclick = () => slide(1);
  rail.onscroll = update;
  new ResizeObserver(update).observe(rail);
}

function renderGrid() {
  byId('sorting').querySelector('span').textContent = sort.value === 'title' ? 'A – Z' : sort.selectedOptions[0].textContent;
  const items = selectBooks(books, sort.value);
  byId('all').querySelector('.grid').replaceChildren(...items.map(book => card(book)));
}

function renderSearch() {
  const items = selectBooks(books, 'title', search.value);
  const hasEntries = renderEntryResults(books, entries, search.value, read);
  byId('matches').hidden = !items.length && hasEntries;
  byId('matches').textContent = items.length || !search.value
    ? `Livres (${items.length})` : `Aucun résultat pour “${search.value}”`;
  byId('lookup').querySelector('.grid').replaceChildren(...items.map(book => card(book)));
}

async function reload() {
  ({ books, entries } = await libraryData());
  for (const [id, url] of covers) {
    if (books.some(book => book.id === id)) continue;
    covers.delete(id);
    url.then(value => { if (value) URL.revokeObjectURL(value); }).catch(report);
  }
  const visible = selectBooks(books, 'addedAt');
  const hidden = books.length - visible.length;
  byId('welcome').hidden = books.length > 0;
  byId('all').hidden = !books.length;
  byId('hiddenBooks').hidden = !hidden;
  byId('hiddenBooks').textContent = `Cachés (${hidden})`;
  byId('sorting').hidden = !visible.length;
  byId('allHidden').hidden = !!visible.length;
  renderRail('recent', selectBooks(books, 'lastOpenedAt').filter(book => book.lastOpenedAt));
  renderRail('added', visible.slice(0, 8));
  renderGrid();
  if (!byId('notes').hidden || origin?.tab === 'notes') refreshNotes();
  if (!byId('lookup').hidden) renderSearch();
  positionSettings();
}

function refreshNotes() {
  renderNotes(books, entries, {
    cover, read, edit: editEntry,
    check: entry => change(() => changeEntry(entry, { ...entry, type: 'check' })),
  });
}
filterNotes(refreshNotes);

function showTab(id) {
  if (id === 'notes') refreshNotes();
  byId('library').hidden = id !== 'library';
  byId('notes').hidden = id !== 'notes';
  for (const button of tabs.querySelectorAll('[aria-current]')) button.removeAttribute('aria-current');
  byId(id === 'library' ? 'booksTab' : 'notesTab').setAttribute('aria-current', 'page');
  scrollTo(0, 0);
}

byId('booksTab').onclick = () => showTab('library');
byId('notesTab').onclick = () => showTab('notes');
let origin;
function showSearch() {
  origin = { tab: byId('library').hidden ? 'notes' : 'library', top: scrollY };
  byId(origin.tab).hidden = tabs.hidden = true;
  byId('lookup').hidden = false;
  search.value = '';
  renderSearch();
  scrollTo(0, 0);
  search.focus();
}

history.scrollRestoration = 'manual';
byId('find').onclick = () => {
  history.pushState({ search: true }, '');
  showSearch();
};
byId('back').onclick = () => history.back();
search.oninput = renderSearch;
window.onpopstate = event => {
  if (event.state?.search) return showSearch();
  if (!origin) return;
  if (dialog.open) dialog.close();
  if (home.hidden) byId('close').click();
  byId('lookup').hidden = true;
  tabs.hidden = byId(origin.tab).hidden = false;
  scrollTo(0, origin.top);
  byId('find').focus({ preventScroll: true });
  origin = null;
};
if (history.state?.search) showSearch();

byId('add').onclick = byId('firstBook').onclick = () => byId('file').click();
byId('file').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  requestPersistence();
  run(async () => {
    notify('Import en cours…', true);
    const { book, duplicate, attached } = await importPdf(file);
    if (attached) covers.delete(book.id);
    showTab('library');
    await reload();
    if (attached) {
      notify('PDF rattaché à sa progression et à ses annotations.');
    } else if (duplicate) {
      notify(book.hidden ? 'Ce livre figure déjà dans les livres cachés.' : 'Ce livre est déjà dans votre bibliothèque.');
    } else {
      notify(importMessage());
    }
  });
};

function read(book, entry) {
  if (book.missing) {
    notify('Ajoutez le PDF d’origine avec le bouton + pour lire cette page.');
    return;
  }
  run(async () => {
    const file = await readFile(book.id);
    if (!file) throw new DOMException('Missing file', 'NotFoundError');
    const top = scrollY;
    const fromSearch = !byId('lookup').hidden;
    notify('');
    const target = entry ? { ...book, lastPageId: entry.pageId } : book;
    await openBook(target, file, async message => {
      if (message) notify(message);
      try {
        await reload();
        if (fromSearch && byId('lookup').hidden) return;
        scrollTo(0, top);
        if (entry) {
          byId(fromSearch ? 'entryResults' : 'groups').querySelector(`[data-entry="${entry.id}"]`)?.focus({ preventScroll: true });
          return;
        }
        const button = byId(fromSearch ? 'lookup' : 'all').querySelector(`.grid [data-id="${book.id}"]`);
        button?.focus({ preventScroll: true });
      } catch (error) {
        report(error);
      }
    });
  });
}

function panel(title, details) {
  dialog.querySelector('form button').textContent = 'Annuler';
  byId('bookName').textContent = title;
  byId('details').textContent = details;
  byId('actions').replaceChildren();
}

function action(label, handler, danger = false) {
  const button = document.createElement('button');
  button.textContent = label;
  button.classList.toggle('danger', danger);
  button.onclick = handler;
  byId('actions').append(button);
  return button;
}

function change(operation) {
  dialog.close();
  run(async () => {
    await operation();
    await reload();
  });
}

function editEntry(book, entry) {
  const title = book.title + ' · Page ' + entry.pageId;
  panel(title, entry.kind === 'bookmark' ? 'Marque-page' : 'Modifier le texte');
  if (entry.kind !== 'bookmark') {
    const field = document.createElement('textarea');
    field.setAttribute('aria-label', 'Modifier le texte');
    field.rows = 4;
    field.maxLength = 2000;
    field.value = entry.text;
    byId('actions').append(field);
    const save = action('Enregistrer', () => change(() => changeEntry(entry, {
      ...entry, text: field.value, type: 'save',
    })));
    save.className = 'primary';
    field.oninput = () => { save.disabled = !field.value.trim(); };
  }
  action('Supprimer', () => {
    panel('Supprimer cette annotation ?', title);
    action('Confirmer la suppression', () => change(() => changeEntry(entry, {
      ...entry, type: 'remove',
    })), true);
    dialog.querySelector('form button').focus();
  }, true);
  dialog.showModal();
}

function options(book) {
  panel(book.title, `${book.pageCount} pages · ${bytes(book.size)}`);
  action('Cacher', () => change(() => setHidden(book.id, true)));
  action('Supprimer', () => {
    panel('Supprimer ce livre ?', `« ${book.title} », sa progression et ses annotations seront retirés de Learn. Le PDF d’origine restera sur votre appareil.`);
    action('Confirmer la suppression', () => change(async () => {
      await deleteBook(book.id);
      forgetDrafts(book.id);
    }), true);
    dialog.querySelector('form button').focus();
  }, true);
  dialog.showModal();
}

byId('hiddenBooks').onclick = () => {
  panel('Livres cachés', 'Choisissez un livre pour le réafficher.');
  for (const book of books.filter(item => item.hidden)) {
    action(book.title, () => change(() => setHidden(book.id, false)));
  }
  dialog.showModal();
};

function targetBook(event) {
  const button = event.target.closest('.book');
  return button && books.find(book => book.id === button.dataset.id);
}

let press;
function cancelPress() {
  clearTimeout(press?.timer);
  press = null;
}
home.addEventListener('pointerdown', event => {
  cancelPress();
  const book = targetBook(event);
  if (!book || !event.isPrimary || event.button !== 0) return;
  press = { x: event.clientX, y: event.clientY, timer: setTimeout(() => {
    cancelPress();
    options(book);
  }, 550) };
});
home.addEventListener('pointermove', event => {
  if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > 10) cancelPress();
});
for (const name of ['pointerup', 'pointercancel', 'scroll']) window.addEventListener(name, cancelPress, true);
home.addEventListener('click', event => {
  const book = targetBook(event);
  if (book && !dialog.open) read(book);
});
home.addEventListener('contextmenu', event => {
  const book = targetBook(event);
  if (!book) return;
  event.preventDefault();
  cancelPress();
  if (!dialog.open) options(book);
});
home.addEventListener('keydown', event => {
  if (dialog.open) return;
  if (event.key === 'Escape' && origin) {
    event.preventDefault();
    history.back();
  }
  const book = targetBook(event);
  if (book && event.shiftKey && event.key === 'F10') {
    event.preventDefault();
    options(book);
  }
});
sort.onchange = () => {
  renderGrid();
  try { localStorage.setItem('learn:sort', sort.value); } catch { notify('Tri appliqué pour cette session.'); }
};
try {
  sort.value = localStorage.getItem('learn:sort') || 'title';
  if (!sort.value) sort.value = 'title';
} catch { notify('Préférences indisponibles.'); }
byId('backup').onclick = () => {
  panel('Sauvegarde', 'Le JSON contient les titres, la progression et les annotations, y compris les livres cachés. Conservez vos PDF séparément.');
  action('Exporter en JSON', () => {
    dialog.close();
    run(async () => {
      const data = createBackup(await libraryData());
      const file = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = 'Learn-' + new Date().toISOString().slice(0, 10) + '.json';
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 60000);
    });
  });
  action('Importer un JSON', () => {
    dialog.close();
    byId('backupFile').click();
  });
  dialog.showModal();
};

byId('backupFile').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  run(async () => {
    const backup = parseBackup(await file.text());
    const booksLabel = quantity(backup.books.length, 'livre');
    const entriesLabel = quantity(backup.entries.length, 'annotation');
    panel('Restaurer la sauvegarde ?', `${booksLabel} et ${entriesLabel}. En cas de conflit, la version locale sera conservée. Ajoutez ensuite les PDF manquants avec le bouton +.`);
    action('Restaurer', () => confirmRestore(backup)).className = 'primary';
    dialog.showModal();
  });
};

function quantity(count, label) {
  return count + ' ' + label + (count > 1 ? 's' : '');
}

function confirmRestore(backup) {
  dialog.close();
  requestPersistence();
  run(async () => {
    const result = await restoreBackup(backup);
    await reload();
    const missing = books.filter(book => book.missing).length;
    const summary = [
      'Nouvelles annotations : ' + result.entries.length,
      'PDF à ajouter : ' + missing,
      'Conflits ignorés : ' + result.conflicts,
    ];
    panel('Restauration terminée', summary.join(' · '));
    dialog.querySelector('form button').textContent = 'Fermer';
    dialog.showModal();
  });
}

run(reload);
