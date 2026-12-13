import { createStore, type Store } from "./store.ts";

/**
 * A store mirrored to one localStorage entry, read once, written on each
 * update of its own, and updated when another tab writes it. `parse` turns
 * the stored value, or undefined when there is none, into the state.
 */
export function createLocalStorageStore<State>({
  key,
  parse,
}: {
  key: string;
  parse: (stored: unknown) => State;
}): Store<State> {
  let json: string | null = null;
  try {
    json = localStorage.getItem(key);
  } catch {}
  const store = createStore(parse(parseJson(json)));
  // Without this, each tab would write back its own copy over the other's.
  // `globalThis` rather than `window`, because a service worker without
  // localStorage loads stores too.
  let receiving = false;
  globalThis.addEventListener("storage", (event) => {
    if (event.key === key) {
      receiving = true;
      try {
        store.update(parse(parseJson(event.newValue)));
      } finally {
        receiving = false;
      }
    }
  });
  store.subscribe(() => {
    // The other tab already stored this value. Writing it back would only
    // echo it, and tabs that order the same keys differently would answer
    // each other's echo without end.
    if (receiving) {
      return;
    }
    try {
      localStorage.setItem(key, JSON.stringify(store.get()));
    } catch {
      // Storage can be disabled, and the state still works in memory.
    }
  });
  return store;
}

function parseJson(json: string | null): unknown {
  try {
    return json === null ? undefined : JSON.parse(json);
  } catch {
    return undefined;
  }
}
