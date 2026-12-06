// Per i test: IndexedDB simulato in memoria e ResizeObserver (jsdom non li fornisce).
import 'fake-indexeddb/auto';

if (typeof globalThis.ResizeObserver === 'undefined') {
  globalThis.ResizeObserver = class ResizeObserver {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
