import { clearAnnotations, showAnnotations } from './annotations.js';
import { anchoredOffset, maxZoom, minZoom, pinchZoom, stepZoom } from '../core/page-zoom.js';
import { recordPage } from '../core/library-store.js';

const byId = id => document.getElementById(id);
const paper = byId('paper');
const viewer = byId('reader');
const count = byId('count');
const jump = byId('jump');
const pageNumber = byId('pageNumber');
let session;

function showZoom() {
  const { busy, zoom } = session;
  byId('minus').disabled = busy || zoom <= minZoom;
  byId('plus').disabled = busy || zoom >= maxZoom;
  byId('fit').textContent = Math.round(100 * zoom) + ' %';
}

function showControls() {
  const { busy, index, pages, crop } = session;
  byId('reader').classList.toggle('loading', busy);
  showZoom();
  byId('previous').disabled = busy || index === 0;
  byId('next').disabled = busy || index >= pages.length - 1;
  byId('fit').disabled = byId('crop').disabled = byId('fill').disabled = busy;
  byId('fill').setAttribute('aria-pressed', String(session.fill));
  byId('crop').setAttribute('aria-pressed', String(crop));
  count.disabled = busy || !pages.length;
  count.textContent = pages.length ? `${index + 1} / ${pages.length}` : '';
  count.setAttribute('aria-label', `Page ${index + 1} sur ${pages.length}. Aller à la page`);
  byId('status').textContent = busy ? 'Chargement…' : '';
}

async function closeDocument(message = '') {
  const previous = session;
  jump.close();
  session = null;
  clearAnnotations();
  viewer.hidden = true;
  viewer.classList.remove('immersive');
  byId('home').hidden = false;

  byId('title').textContent = '';
  paper.replaceChildren();
  if (previous) previous.onClose(message || previous.warning);
  await previous?.reader.close();
}

function fail(error, active) {
  if (active !== session) return;
  const message = error.name === 'PasswordException'
    ? 'Ce PDF est protégé par un mot de passe. Choisissez un fichier non protégé.'
    : 'Impossible de lire ce PDF. Vérifiez le fichier ou essayez un autre document.';
  if (!['PasswordException', 'InvalidPDFException'].includes(error.name)) console.error('PDF', error.name);
  return closeDocument(message);
}

async function refresh(keepPosition = false) {
  const active = session;
  if (!active || active.busy || active.pinch) return;
  const progress = keepPosition ? paper.scrollTop / paper.scrollHeight : 0;
  const center = (paper.scrollLeft + paper.clientWidth / 2) / paper.scrollWidth;
  active.busy = true;
  active.width = paper.clientWidth;
  showControls();
  try {
    await active.reader.renderPage(active.pages[active.index], paper, {
      crop: active.crop, zoom: active.zoom, fill: active.fill,
    });
    if (session !== active) return;
    paper.classList.toggle('fill', active.fill);
    paper.style.setProperty('--page-height', active.zoom * 100 + '%');
    paper.scrollTop = progress * paper.scrollHeight;
    paper.scrollLeft = keepPosition ? center * paper.scrollWidth - paper.clientWidth / 2 : 0;
    const pageId = active.pages[active.index];
    if (active.savedPage !== pageId) {
      active.savedPage = pageId;
      showAnnotations(active.book.id, pageId);
      recordPage(active.book.id, pageId).catch(() => {
        active.warning = 'Impossible d’enregistrer la progression.';
      });
    }
    active.busy = false;
    showControls();
    if (active.width !== paper.clientWidth) await refresh(true);
  } catch (error) {
    await fail(error, active);
  }
}

export async function openBook(book, file, onClose) {
  const { PdfReader } = await import('../services/pdf-reader.js');
  session = { reader: new PdfReader(), pages: [], index: 0, crop: true, fill: false, zoom: minZoom, busy: true, book, onClose };
  const active = session;
  byId('title').textContent = book.title;
  byId('home').hidden = true;
  viewer.hidden = false;
  byId('close').focus();
  showControls();
  try {
    const { pageIds } = await active.reader.open(file);
    if (session !== active) return;
    active.pages = pageIds;
    active.index = Math.max(0, pageIds.indexOf(book.lastPageId));
    active.busy = false;
    await refresh();
  } catch (error) {
    await fail(error, active);
  }
}

function turn(step) {
  if (!session || session.busy || session.pinch || !session.pages[session.index + step]) return;
  session.index += step;
  refresh();
}

function clearJumpError() {
  pageNumber.removeAttribute('aria-invalid');
  byId('jumpError').textContent = '';
}

count.onclick = () => {
  if (session.pinch) return;
  clearJumpError();
  pageNumber.value = String(session.index + 1);
  byId('pageLimit').textContent = 'sur ' + session.pages.length;
  jump.showModal();
  pageNumber.select();
};
pageNumber.oninput = clearJumpError;
byId('cancelJump').onclick = () => jump.close();
byId('jumpForm').onsubmit = event => {
  event.preventDefault();
  const value = pageNumber.value.trim();
  const number = Number(value);
  if (!/^\d+$/.test(value) || number < 1 || number > session.pages.length) {
    pageNumber.setAttribute('aria-invalid', 'true');
    byId('jumpError').textContent = `Saisissez un numéro entre 1 et ${session.pages.length}.`;
    pageNumber.focus();
    pageNumber.select();
    return;
  }
  if (session.busy) return;
  jump.close();
  const step = number - 1 - session.index;
  if (step) turn(step);
};

function zoomTo(zoom) {
  if (!session || session.busy || session.pinch || zoom === session.zoom) return;
  session.zoom = zoom;
  refresh(true);
}

byId('close').onclick = () => closeDocument();
byId('previous').onclick = () => turn(-1);
byId('next').onclick = () => turn(1);
byId('minus').onclick = () => zoomTo(stepZoom(session.zoom, -1));
byId('plus').onclick = () => zoomTo(stepZoom(session.zoom, 1));
byId('fit').onclick = () => zoomTo(minZoom);
byId('fill').onclick = () => {
  if (session.pinch) return;
  session.fill = !session.fill;
  session.zoom = minZoom;
  refresh();
};
byId('crop').onclick = () => {
  if (session.pinch) return;
  session.crop = !session.crop;
  refresh(true);
};

function toggleControls() {
  if (!session || session.busy || session.pinch) return;
  viewer.classList.toggle('immersive');
  paper.focus({ preventScroll: true });
}

paper.addEventListener('click', toggleControls);
paper.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.repeat) toggleControls();
});

document.addEventListener('keydown', event => {
  if (!session || jump.open || byId('sheet').open || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Escape') return closeDocument();
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  }
});

// One finger keeps native scrolling. Two fingers resize the existing canvas
// immediately, then PDF.js redraws it once at the final resolution.
let start;
function touchGeometry([a, b]) {
  const box = paper.getBoundingClientRect();
  return {
    x: (a.clientX + b.clientX) / 2 - box.left,
    y: (a.clientY + b.clientY) / 2 - box.top,
    distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
  };
}

paper.addEventListener('touchstart', event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
  if (event.touches.length !== 2 || !session || session.busy) return;
  if (event.cancelable) event.preventDefault();
  // The page can start below the top edge when it is vertically centered.
  const canvas = paper.firstElementChild.getBoundingClientRect();
  const box = paper.getBoundingClientRect();
  session.pinch = {
    ...touchGeometry(event.touches),
    zoom: session.zoom,
    width: canvas.width,
    left: box.left - canvas.left,
    top: box.top - canvas.top,
  };
}, { passive: false });

paper.addEventListener('touchmove', event => {
  const pinch = session?.pinch;
  if (!pinch || event.touches.length !== 2) return;
  if (event.cancelable) event.preventDefault();
  const center = touchGeometry(event.touches);
  session.zoom = pinchZoom(pinch.zoom, center.distance, pinch.distance);
  const ratio = session.zoom / pinch.zoom;
  paper.firstElementChild.style.width = pinch.width * ratio + 'px';
  paper.style.setProperty('--page-height', session.zoom * 100 + '%');
  paper.scrollLeft = anchoredOffset(pinch.left, pinch.x, center.x, ratio);
  paper.scrollTop = anchoredOffset(pinch.top, pinch.y, center.y, ratio);
  showZoom();
}, { passive: false });

function endGesture(event) {
  const first = start;
  start = null;
  if (!session) return;
  if (session.pinch) {
    if (event.touches.length >= 2 && event.type !== 'touchcancel') return;
    const { zoom } = session.pinch;
    session.pinch = null;
    if (session.zoom !== zoom || session.width !== paper.clientWidth) refresh(true);
    return;
  }
  if (!first || event.type === 'touchcancel' || session.zoom > minZoom || window.visualViewport?.scale > 1.01) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - first.clientX;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(end.clientY - first.clientY)) {
    turn(dx < 0 ? 1 : -1);
  }
}
paper.addEventListener('touchcancel', endGesture);
paper.addEventListener('touchend', endGesture);

let resizeTimer;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  if (session && paper.clientWidth !== session.width) {
    resizeTimer = setTimeout(() => refresh(true), 120);
  }
}).observe(paper);
