import { forgetDrafts } from './annotations.js';
import { selectBooks, storageMessage } from '../core/library.js';
import { deleteBook, listBooks, readCover, readFile, setHidden } from '../core/library-store.js';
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
let messageTimer;
let busy = false;

function notify(message, persistent = false) {
  clearTimeout(messageTimer);
  byId('error').textContent = message;
  if (!persistent) messageTimer = setTimeout(() => { byId('error').textContent = ''; }, 4500);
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
  return format.format(value / 1048576) + ' Mo';
}

async function storageInfo() {
  const size = books.reduce((total, book) => total + book.size, 0);
  let label = 'PDF sur cet appareil · ' + bytes(size);
  try {
    const estimate = await navigator.storage?.estimate?.();
    if (estimate?.quota) label += ' · Site : ' + bytes(estimate.usage) + ' sur ' + bytes(estimate.quota);
    if (await navigator.storage?.persisted?.()) label += ' · Stockage persistant';
    else if (books.length) label += ' · Gardez une copie de vos PDF.';
  } catch (error) {
    console.warn('Estimation indisponible', error.name);
  }
  byId('storage').textContent = label;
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

function card(book, recent = false) {
  const button = document.createElement('button');
  button.className = 'book';
  button.dataset.id = book.id;
  button.title = 'Appui long ou clic droit pour voir les options';
  button.setAttribute('aria-keyshortcuts', 'Shift+F10');
  const image = new Image();
  image.alt = '';
  image.loading = 'lazy';
  image.src = './assets/brand/learn.svg';
  coverUrl(book.id).then(url => {
    if (url && image.isConnected) image.src = url;
  }).catch(report);
  const caption = document.createElement('span');
  const title = document.createElement('strong');
  title.textContent = book.title;
  const meta = document.createElement('small');
  meta.textContent = book.lastOpenedAt
    ? `${recent ? 'Page ' : ''}${book.lastPageId} sur ${book.pageCount}`
    : 'Pas commencé';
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
  byId('matches').textContent = items.length || !search.value
    ? `Livres (${items.length})` : `Aucun résultat pour “${search.value}”`;
  byId('lookup').querySelector('.grid').replaceChildren(...items.map(book => card(book)));
}

async function reload() {
  books = await listBooks();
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
  byId('hint').textContent = visible.length ? 'Appui long ou clic droit sur un livre pour voir ses options.' : 'Tous vos livres sont cachés.';
  renderRail('recent', selectBooks(books, 'lastOpenedAt').filter(book => book.lastOpenedAt));
  renderRail('added', visible.slice(0, 8));
  renderGrid();
  if (!byId('lookup').hidden) renderSearch();
  storageInfo();
}

function showTab(id) {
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
    const { book, duplicate } = await importPdf(file);
    showTab('library');
    await reload();
    if (duplicate) {
      notify(book.hidden ? 'Ce livre figure déjà dans les livres cachés.' : 'Ce livre est déjà dans votre bibliothèque.');
    } else {
      notify('Livre ajouté sur cet appareil.');
    }
  });
};

function read(book) {
  run(async () => {
    const file = await readFile(book.id);
    if (!file) throw new DOMException('Missing file', 'NotFoundError');
    const top = scrollY;
    const fromSearch = !byId('lookup').hidden;
    notify('');
    await openBook(book, file, async message => {
      if (message) notify(message);
      try {
        await reload();
        if (fromSearch && byId('lookup').hidden) return;
        scrollTo(0, top);
        const button = byId(fromSearch ? 'lookup' : 'all').querySelector(`.grid [data-id="${book.id}"]`);
        button?.focus({ preventScroll: true });
      } catch (error) {
        report(error);
      }
    });
  });
}

function panel(title, details) {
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
}

function change(operation) {
  dialog.close();
  run(async () => {
    await operation();
    await reload();
  });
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
run(reload);
