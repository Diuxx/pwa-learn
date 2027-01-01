const byId = id => document.getElementById(id);
const input = byId('file');
const paper = byId('paper');
const viewer = byId('reader');
const zoomLevels = [1, 1.25, 1.5, 2, 2.5, 3];
let session;

function showControls() {
  const { busy, index, pages, zoom, crop } = session;
  byId('previous').disabled = busy || index === 0;
  byId('next').disabled = busy || index >= pages.length - 1;
  byId('minus').disabled = busy || zoom === 0;
  byId('plus').disabled = busy || zoom === zoomLevels.length - 1;
  byId('fit').disabled = byId('crop').disabled = busy;
  byId('crop').setAttribute('aria-pressed', String(crop));
  byId('fit').textContent = Math.round(100 * zoomLevels[zoom]) + ' %';
  byId('count').textContent = pages.length ? (index + 1) + ' / ' + pages.length : '';
  byId('status').textContent = busy ? 'Chargement…' : '';
}

async function closeDocument(message = '') {
  const previous = session;
  session = null;
  viewer.hidden = true;
  byId('home').hidden = false;
  byId('error').textContent = message;
  byId('title').textContent = '';
  paper.replaceChildren();
  input.focus();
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
  if (!active || active.busy) return;
  const progress = keepPosition ? paper.scrollTop / paper.scrollHeight : 0;
  const center = (paper.scrollLeft + paper.clientWidth / 2) / paper.scrollWidth;
  active.busy = true;
  active.width = paper.clientWidth;
  showControls();
  try {
    await active.reader.renderPage(active.pages[active.index], paper, {
      crop: active.crop, zoom: zoomLevels[active.zoom],
    });
    if (session !== active) return;
    paper.scrollTop = progress * paper.scrollHeight;
    paper.scrollLeft = keepPosition ? center * paper.scrollWidth - paper.clientWidth / 2 : 0;
    active.busy = false;
    showControls();
    if (active.width !== paper.clientWidth) await refresh(true);
  } catch (error) {
    await fail(error, active);
  }
}

input.addEventListener('change', async () => {
  const file = input.files[0];
  if (!file) return;
  input.value = '';
  byId('error').textContent = '';
  input.disabled = true;
  try {
    const { PdfReader } = await import('../services/pdf-reader.js');
    session = { reader: new PdfReader(), pages: [], index: 0, crop: true, zoom: 0, busy: true };
  } catch {
    byId('error').textContent = 'Liseuse indisponible. Rechargez Learn avec une connexion.';
    return;
  } finally {
    input.disabled = false;
  }
  const active = session;
  byId('title').textContent = file.name;
  byId('home').hidden = true;
  viewer.hidden = false;
  byId('close').focus();
  showControls();
  try {
    const { pageIds } = await active.reader.open(file);
    if (session !== active) return;
    active.pages = pageIds;
    active.busy = false;
    await refresh();
  } catch (error) {
    await fail(error, active);
  }
});

function turn(step) {
  if (!session || session.busy || !session.pages[session.index + step]) return;
  session.index += step;
  refresh();
}

function zoomTo(index) {
  if (!session || session.busy || !zoomLevels[index]) return;
  session.zoom = index;
  refresh(true);
}

byId('close').onclick = () => closeDocument();
byId('previous').onclick = () => turn(-1);
byId('next').onclick = () => turn(1);
byId('minus').onclick = () => zoomTo(session.zoom - 1);
byId('plus').onclick = () => zoomTo(session.zoom + 1);
byId('fit').onclick = () => zoomTo(0);
byId('crop').onclick = () => {
  session.crop = !session.crop;
  refresh(true);
};

document.addEventListener('keydown', event => {
  if (!session || event.altKey || event.ctrlKey || event.metaKey) return;
  if (event.key === 'Escape') return closeDocument();
  if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
    event.preventDefault();
    turn(event.key === 'ArrowLeft' ? -1 : 1);
  }
});

// Leave pinch and pan to the browser. A second finger cancels the entire swipe.
let start;
paper.addEventListener('touchstart', event => {
  start = event.touches.length === 1 ? event.touches[0] : null;
}, { passive: true });
paper.addEventListener('touchcancel', () => { start = null; });
paper.addEventListener('touchend', event => {
  const first = start;
  start = null;
  if (!first || !session || session.zoom || window.visualViewport?.scale > 1.01) return;
  const end = event.changedTouches[0];
  const dx = end.clientX - first.clientX;
  if (Math.abs(dx) > 50 && Math.abs(dx) > 1.5 * Math.abs(end.clientY - first.clientY)) {
    turn(dx < 0 ? 1 : -1);
  }
});

let resizeTimer;
new ResizeObserver(() => {
  clearTimeout(resizeTimer);
  if (session && paper.clientWidth !== session.width) {
    resizeTimer = setTimeout(() => refresh(true), 120);
  }
}).observe(paper);
