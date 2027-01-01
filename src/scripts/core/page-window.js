// One promise per page lets a turn reuse an unfinished preload.
export class PageWindow {
  #entries = new Map();
  #layout;

  clear() {
    for (const entry of this.#entries.values()) entry.controller.abort();
    this.#entries.clear();
  }

  #load(number, render) {
    const existing = this.#entries.get(number);
    if (existing) return existing.promise;

    const controller = new AbortController();
    const entry = { controller };
    this.#entries.set(number, entry);
    entry.promise = render(number, controller.signal).catch(error => {
      if (this.#entries.get(number) === entry) this.#entries.delete(number);
      throw error;
    });
    return entry.promise;
  }

  async show(number, count, layout, render) {
    if (layout !== this.#layout) {
      this.clear();
      this.#layout = layout;
    }
    for (const [id, entry] of this.#entries) {
      if (Math.abs(id - number) <= 1) continue;
      entry.controller.abort();
      this.#entries.delete(id);
    }

    const current = await this.#load(number, render);
    if (!this.#entries.has(number)) return;
    for (const neighbor of [number + 1, number - 1]) {
      if (neighbor < 1 || neighbor > count || this.#entries.has(neighbor)) continue;
      this.#load(neighbor, render).catch(error => {
        // A failed preload must not close the visible page. Retry on demand.
        if (!['AbortError', 'RenderingCancelledException'].includes(error.name)) {
          console.warn('Préchargement PDF impossible', neighbor, error.name);
        }
      });
    }
    return current;
  }
}
