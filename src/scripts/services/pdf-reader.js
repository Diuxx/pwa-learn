import { getDocument, GlobalWorkerOptions } from '../../vendor/pdfjs/pdf.js';
import { contentBounds, pageLayout } from '../core/page-layout.js';
import { PageWindow } from '../core/page-window.js';

const assets = new URL('../../vendor/pdfjs/', import.meta.url).href;
GlobalWorkerOptions.workerSrc = assets + 'pdf.worker.js';

export class PdfReader {
  #loading;
  #document;
  #closed = false;
  #pages = new PageWindow();
  #displayed;

  async open(file) {
    const data = file instanceof ArrayBuffer ? file : await file.arrayBuffer();
    if (this.#closed) throw new DOMException('Closed', 'AbortError');
    this.#loading = getDocument({
      data,
      cMapUrl: assets + 'cmaps/',
      cMapPacked: true,
      standardFontDataUrl: assets + 'standard_fonts/',
      wasmUrl: assets + 'wasm/',
      iccUrl: assets + 'iccs/',
      disableWorkerRendering: true,
    });
    this.#document = await this.#loading.promise;
    return { pageIds: Array.from({ length: this.#document.numPages }, (_, i) => String(i + 1)) };
  }

  async #draw(page, canvas, viewport, signal) {
    signal?.throwIfAborted();
    if (this.#closed) throw new DOMException('Closed', 'AbortError');
    const task = page.render({ canvas, viewport, background: 'white' });
    const cancel = () => task.cancel();
    signal?.addEventListener('abort', cancel, { once: true });
    try {
      await task.promise;
    } finally {
      signal?.removeEventListener('abort', cancel);
    }
  }

  async #preview(page, size, signal) {
    const preview = document.createElement('canvas');
    const viewport = page.getViewport({ scale: 480 / Math.max(size.width, size.height) });
    preview.width = Math.max(1, Math.ceil(viewport.width));
    preview.height = Math.max(1, Math.ceil(viewport.height));
    await this.#draw(page, preview, viewport, signal);
    return preview;
  }

  async #measure(page, size, signal) {
    const preview = await this.#preview(page, size, signal);
    const pixels = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height);
    preview.width = 0;
    return contentBounds(pixels);
  }

  async thumbnail() {
    const page = await this.#document.getPage(1);
    try {
      const size = page.getViewport({ scale: 1 });
      const canvas = await this.#preview(page, size);
      return await new Promise((resolve, reject) => {
        canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Thumbnail failed')), 'image/jpeg', .85);
      });
    } finally {
      page.cleanup();
    }
  }

  async renderPage(pageId, container, { zoom = 1, crop = true, fill = false } = {}) {
    const width = (fill ? container.clientWidth : Math.min(container.clientWidth, 1100)) * zoom;
    const density = window.devicePixelRatio;
    const key = [width, density, crop].join('/');
    const rendered = await this.#pages.show(Number(pageId), this.#document.numPages, key,
      (number, signal) => this.#renderCanvas(number, width, density, crop, signal));
    if (this.#closed || !rendered || rendered.signal.aborted) return;
    container.replaceChildren(rendered.canvas);
    // Keep the old image visible while resizing, then release its backing store.
    if (this.#displayed?.signal.aborted) this.#displayed.canvas.width = 0;
    this.#displayed = rendered;
  }

  async #renderCanvas(pageId, width, density, crop, signal) {
    const page = await this.#document.getPage(pageId);
    const canvas = document.createElement('canvas');
    try {
      signal.throwIfAborted();
      const size = page.getViewport({ scale: 1 });
      const bounds = crop ? await this.#measure(page, size, signal) : null;
      const layout = pageLayout(size, bounds, width, density);
      canvas.width = layout.width;
      canvas.height = layout.height;
      canvas.style.width = width + 'px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Page ' + pageId);
      const viewport = page.getViewport({ scale: layout.scale, offsetX: layout.offsetX, offsetY: layout.offsetY });
      await this.#draw(page, canvas, viewport, signal);
      signal.throwIfAborted();
      signal.addEventListener('abort', () => {
        if (!canvas.isConnected) canvas.width = 0;
      }, { once: true });
      return { canvas, signal };
    } finally {
      if (signal.aborted) canvas.width = 0;
      page.cleanup();
    }
  }

  async close() {
    this.#closed = true;
    this.#pages.clear();
    this.#displayed = null;
    await this.#loading?.destroy();
    this.#document = null;
  }
}
