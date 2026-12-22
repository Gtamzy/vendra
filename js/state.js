/**
 * @file state.js
 * Shared reactive store using predictable immutable updates and subscriptions.
 * Leaf module: no internal imports.
 */

const initialState = {
  products: [],
  categories: [],
  cart: [],
  wishlist: [],
  searchQuery: '',
  selectedCategory: '',
  sortBy: 'featured',
  currentPage: 1,
  total: 0,
  currentRoute: {
    name: 'home',
    path: '/home',
    params: {},
    query: {},
    rawHash: '#/home',
  },
  currentProduct: null,
  order: null,
  user: null,
  ui: {
    loading: false,
    error: null,
  },
};

let state = structuredClone(initialState);
const listeners = new Set();

/**
 * Returns the current application state snapshot.
 * @returns {typeof initialState}
 */
export function getState() {
  return state;
}

/**
 * Updates state immutably and notifies subscribers.
 * @param {Partial<typeof initialState> | ((prev: typeof initialState) => Partial<typeof initialState>)} updater
 * @returns {typeof initialState}
 */
export function setState(updater) {
  const prevState = state;
  const patch = typeof updater === 'function' ? updater(prevState) : updater;

  if (!patch || typeof patch !== 'object') {
    return state;
  }

  state = {
    ...prevState,
    ...patch,
    ui: patch.ui ? { ...prevState.ui, ...patch.ui } : prevState.ui,
  };

  for (const listener of listeners) {
    try {
      listener(state, prevState);
    } catch (err) {
      console.error('[Vendra state] Subscriber error:', err);
    }
  }

  return state;
}

/**
 * Subscribes to state changes.
 * @param {(next: typeof initialState, prev: typeof initialState) => void} listener
 * @returns {() => void} Unsubscribe callback
 */
export function subscribe(listener) {
  if (typeof listener !== 'function') {
    return () => {};
  }
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/**
 * Resets transient UI state while preserving persistent cart/wishlist/categories.
 */
export function resetTransientUiState() {
  setState({
    ui: { loading: false, error: null },
  });
}
