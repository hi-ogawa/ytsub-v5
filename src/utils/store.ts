export interface Store<State> {
  get(): State;
  set(state: State): void;
  subscribe(listener: () => void): () => void;
  update(update: Partial<State>): void;
}

export function createStore<State>(initialState: State): Store<State> {
  let state = initialState;
  const listeners = new Set<() => void>();

  const get = (): State => state;

  const set = (next: State): void => {
    state = next;
    for (const listener of listeners) {
      listener();
    }
  };

  const subscribe = (listener: () => void): (() => void) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  };

  const update = (update: Partial<State>): void => {
    set({ ...state, ...update });
  };

  return { get, set, subscribe, update };
}
