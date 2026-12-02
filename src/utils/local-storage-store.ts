import { createStore, type Store } from "./store.ts";

/**
 * A store mirrored to one localStorage entry, read once, written on each
 * update, and updated when another tab writes it. `parse` turns the stored
 * value, or undefined when there is none, into the state.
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
  globalThis.addEventListener("storage", (event) => {
    if (event.key === key) {
      store.update(parse(parseJson(event.newValue)));
    }
  });
  store.subscribe(() => {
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
