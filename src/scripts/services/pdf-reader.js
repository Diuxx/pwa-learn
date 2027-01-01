import { getDocument, GlobalWorkerOptions } from '../../vendor/pdfjs/pdf.js';
import { contentBounds, pageLayout } from '../core/page-layout.js';

const assets = new URL('../../vendor/pdfjs/', import.meta.url).href;
GlobalWorkerOptions.workerSrc = assets + 'pdf.worker.js';

export class PdfReader {
  #loading;
  #document;
  #closed = false;
  #render;
  #bounds = new Map();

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

  async #draw(page, canvas, viewport, transform) {
    if (this.#closed) throw new DOMException('Closed', 'AbortError');
    this.#render = page.render({ canvas, viewport, transform, background: 'white' });
    await this.#render.promise;
  }

  async #preview(page, size) {
    const preview = document.createElement('canvas');
    const viewport = page.getViewport({ scale: 480 / Math.max(size.width, size.height) });
    preview.width = Math.max(1, Math.ceil(viewport.width));
    preview.height = Math.max(1, Math.ceil(viewport.height));
    await this.#draw(page, preview, viewport);
    return preview;
  }

  async #measure(page, size) {
    const preview = await this.#preview(page, size);
    const pixels = preview.getContext('2d').getImageData(0, 0, preview.width, preview.height);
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

  async renderPage(pageId, container, { zoom = 1, crop = true } = {}) {
    const page = await this.#document.getPage(Number(pageId));
    try {
      const size = page.getViewport({ scale: 1 });
      if (crop && !this.#bounds.has(pageId)) this.#bounds.set(pageId, await this.#measure(page, size));
      const width = Math.min(container.clientWidth, 1100) * zoom;
      const layout = pageLayout(size, crop ? this.#bounds.get(pageId) : null, width, window.devicePixelRatio);
      const canvas = document.createElement('canvas');
      canvas.width = layout.width;
      canvas.height = layout.height;
      canvas.style.width = width + 'px';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Page ' + pageId);
      const viewport = page.getViewport({ scale: layout.scale, offsetX: layout.offsetX, offsetY: layout.offsetY });
      await this.#draw(page, canvas, viewport);
      if (!this.#closed) container.replaceChildren(canvas);
    } finally {
      this.#render = null;
      page.cleanup();
    }
  }

  async close() {
    this.#closed = true;
    this.#render?.cancel();
    await this.#loading?.destroy();
    this.#bounds.clear();
    this.#document = null;
  }
}
