import { changeEntry, pageEntries } from '../core/library-store.js';
import { storageMessage } from '../core/library.js';

const byId = id => document.getElementById(id);
const sheet = byId('sheet');
const form = byId('annotation');
const field = byId('draft');
const mark = byId('bookmark');
const notes = byId('pageNotes');
const reminder = byId('reminder');
const list = byId('entryList');
let page;
let editing;
let kind;

function warn(error) {
  const message = error.name === 'InvalidStateError'
    ? 'Cette entrée a changé dans un autre onglet. Copiez votre texte puis rouvrez le livre.'
    : storageMessage(error);
  byId(sheet.open ? 'sheetError' : 'annotationWarning').textContent = message;
}

function renderPage() {
  const entries = page?.entries ?? [];
  const count = entries.filter(entry => entry.kind !== 'bookmark').length;
  const badge = notes.querySelector('span');
  badge.hidden = !count;
  badge.textContent = count > 99 ? '99+' : count;
  notes.setAttribute('aria-label', count ? `Notes de la page (${count})` : 'Notes de la page');
  mark.setAttribute('aria-pressed', String(entries.some(entry => entry.kind === 'bookmark')));
  const todo = entries.find(entry => entry.kind === 'todo' && !entry.done);
  reminder.hidden = !todo;
  reminder.querySelector('span').textContent = todo?.text ?? '';
  mark.disabled = notes.disabled = !page?.entries || page.saving;
}

export function clearAnnotations() {
  if (sheet.open) sheet.close();
  page = editing = null;
  form.inert = list.inert = false;
  byId('dismiss').disabled = false;
  field.value = '';
  list.replaceChildren();
  byId('annotationWarning').textContent = '';
  renderPage();
}

export async function showAnnotations(bookId, pageId) {
  clearAnnotations();
  const current = { bookId, pageId, saving: false };
  page = current;
  try {
    current.entries = await pageEntries(current);
    if (page === current) renderPage();
  } catch (error) {
    if (page === current) warn(error);
  }
}

// Session storage keeps drafts private to this tab, including across reloads.
function draftKey(bookId) {
  return 'learn:drafts:' + bookId;
}

export function forgetDrafts(bookId) {
  try { sessionStorage.removeItem(draftKey(bookId)); } catch (error) { warn(error); }
}

function drafts() {
  return JSON.parse(sessionStorage.getItem(draftKey(page.bookId)) || '{}');
}

function draftId() {
  return page.pageId + '/' + (editing?.id ?? 'new');
}

function storeDraft(discard = false) {
  try {
    const data = drafts();
    const id = draftId();
    if (discard || (!editing && !field.value)) delete data[id];
    else data[id] = { text: field.value, kind, updatedAt: editing?.updatedAt };
    sessionStorage.setItem(draftKey(page.bookId), JSON.stringify(data));
  } catch {
    byId('sheetError').textContent = 'Brouillon indisponible. Enregistrez avant de fermer.';
  }
}

function selectKind(value) {
  kind = value;
  byId('note').setAttribute('aria-pressed', String(kind === 'note'));
  byId('todo').setAttribute('aria-pressed', String(kind === 'todo'));
  byId('draftLabel').textContent = kind === 'note' ? 'Votre note' : 'Votre pense-bête';
  field.placeholder = kind === 'note' ? 'Une idée à retenir…' : 'À faire ou à revoir…';
}

function renderList() {
  list.replaceChildren();
  for (const entry of page.entries) {
    if (entry.kind === 'bookmark') continue;
    const row = document.createElement('div');
    row.className = 'entry ' + entry.kind;
    if (entry.kind === 'todo') {
      const check = document.createElement('input');
      check.type = 'checkbox';
      check.checked = entry.done;
      check.setAttribute('aria-label', 'Terminé · ' + entry.text);
      check.onchange = () => apply('check', entry);
      const target = document.createElement('label');
      target.append(check);
      row.append(target);
    }
    const edit = document.createElement('button');
    edit.type = 'button';
    const text = document.createElement('span');
    text.textContent = entry.text;
    edit.append(text);
    edit.setAttribute('aria-label', 'Modifier · ' + entry.text);
    edit.onclick = () => compose(entry);
    row.append(edit);
    list.append(row);
  }
}

function confirmRemoval(show) {
  form.hidden = show;
  byId('confirmRemoval').hidden = !show;
  if (show) byId('keepEntry').focus();
}

function compose(entry = null) {
  editing = entry;
  confirmRemoval(false);
  byId('sheetError').textContent = '';
  byId('sheetTitle').textContent = (entry ? 'Modifier · Page ' : 'Page ') + page.pageId;
  list.hidden = !!entry;
  byId('remove').hidden = byId('cancelEdit').hidden = !entry;
  let draft;
  try {
    draft = drafts()[draftId()];
    if (draft && draft.updatedAt !== entry?.updatedAt) draft = null;
  } catch {
    byId('sheetError').textContent = 'Stockage des brouillons indisponible.';
  }
  selectKind(draft?.kind ?? entry?.kind ?? 'note');
  field.value = draft?.text ?? entry?.text ?? '';
  byId('saveEntry').disabled = !field.value.trim();
  if (entry) field.focus();
}

async function apply(type, entry) {
  const current = page;
  if (!current || current.saving) return;
  current.saving = true;
  renderPage();
  byId('annotationWarning').textContent = byId('sheetError').textContent = '';
  form.inert = list.inert = true;
  byId('dismiss').disabled = true;
  try {
    await changeEntry(current, {
      type, id: entry?.id, updatedAt: entry?.updatedAt, kind, text: field.value,
    });
    if (page !== current) return;
    if (type === 'save' || type === 'remove') storeDraft(true);
    current.entries = await pageEntries(current);
    if (page !== current || !sheet.open) return;
    renderList();
    if (type !== 'check') {
      compose();
      field.blur();
      sheet.scrollTop = 0;
    }
  } catch (error) {
    if (page !== current) return;
    confirmRemoval(false);
    renderList();
    warn(error);
  } finally {
    current.saving = false;
    if (page === current) {
      form.inert = list.inert = false;
      byId('dismiss').disabled = false;
      renderPage();
    }
  }
}

function fitSheet() {
  if (!sheet.open) return;
  const viewport = window.visualViewport;
  const height = viewport?.height ?? innerHeight;
  const bottom = Math.max(0, innerHeight - height - (viewport?.offsetTop ?? 0));
  sheet.style.bottom = bottom + 8 + 'px';
  sheet.style.maxHeight = Math.max(0, height - 16) + 'px';
  if (document.activeElement === field) field.scrollIntoView({ block: 'nearest' });
}

function openSheet() {
  if (!page?.entries || page.saving) return;
  renderList();
  compose();
  sheet.showModal();
  sheet.scrollTop = 0;
  fitSheet();
  if (!list.childElementCount) field.focus();
}

window.visualViewport?.addEventListener('resize', fitSheet);
window.visualViewport?.addEventListener('scroll', fitSheet);
mark.onclick = () => apply('bookmark');
notes.onclick = reminder.onclick = openSheet;
sheet.oncancel = event => {
  if (page?.saving) event.preventDefault();
};
byId('dismiss').onclick = () => sheet.close();
byId('cancelEdit').onclick = () => { storeDraft(true); compose(); };
byId('remove').onclick = () => confirmRemoval(true);
byId('keepEntry').onclick = () => confirmRemoval(false);
byId('deleteEntry').onclick = () => apply('remove', editing);
for (const value of ['note', 'todo']) {
  byId(value).onclick = () => { selectKind(value); storeDraft(); field.focus(); };
}
field.onfocus = fitSheet;
field.oninput = () => {
  byId('saveEntry').disabled = !field.value.trim();
  storeDraft();
};
form.onsubmit = event => {
  event.preventDefault();
  if (field.value.trim()) apply('save', editing);
};
