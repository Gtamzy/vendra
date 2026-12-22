/**
 * @file router.js
 * Hash-based SPA router supporting query parameters and browser history.
 */

import { ROUTES } from './config.js';

const STATIC_ROUTES = new Set([
  ROUTES.HOME,
  ROUTES.SHOP,
  ROUTES.CART,
  ROUTES.CHECKOUT,
  ROUTES.CONFIRMATION,
  ROUTES.COMPONENTS,
]);

/**
 * Parses a location hash string into a normalized route object.
 * @param {string} [hashString]
 * @returns {{ name: string, path: string, params: Record<string, string>, query: Record<string, string>, rawHash: string }}
 */
export function parseHash(hashString = window.location.hash) {
  const fallback = {
    name: ROUTES.HOME,
    path: '/home',
    params: {},
    query: {},
    rawHash: '#/home',
  };

  if (!hashString || hashString === '#' || hashString === '#/') {
    return fallback;
  }

  const trimmed = hashString.startsWith('#') ? hashString.slice(1) : hashString;
  const queryIndex = trimmed.indexOf('?');
  const rawPath = queryIndex >= 0 ? trimmed.slice(0, queryIndex) : trimmed;
  const queryString = queryIndex >= 0 ? trimmed.slice(queryIndex + 1) : '';

  const normalizedPath = rawPath.startsWith('/') ? rawPath : `/${rawPath}`;
  const segments = normalizedPath.split('/').filter(Boolean);
  const query = Object.fromEntries(new URLSearchParams(queryString));

  if (segments.length === 0) {
    return fallback;
  }

  const [first, second] = segments;

  if (segments.length === 1 && STATIC_ROUTES.has(first)) {
    return {
      name: first,
      path: `/${first}`,
      params: {},
      query,
      rawHash: hashString,
    };
  }

  if (first === ROUTES.PRODUCT && segments.length === 2 && second) {
    return {
      name: ROUTES.PRODUCT,
      path: `/product/${encodeURIComponent(second)}`,
      params: { id: decodeURIComponent(second) },
      query,
      rawHash: hashString,
    };
  }

  return {
    name: ROUTES.NOT_FOUND,
    path: normalizedPath,
    params: {},
    query,
    rawHash: hashString,
  };
}

/**
 * Builds a canonical hash URL for a given route and query parameters.
 * @param {string} routeName
 * @param {{ id?: string | number, query?: Record<string, string | number | undefined> }} [options]
 * @returns {string}
 */
export function buildHash(routeName, options = {}) {
  const { id, query = {} } = options;
  let base = `#/${routeName}`;

  if (routeName === ROUTES.PRODUCT && id !== undefined && id !== null) {
    base = `#/product/${encodeURIComponent(String(id))}`;
  }

  const searchParams = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') {
      searchParams.set(key, String(value));
    }
  }

  const qs = searchParams.toString();
  return qs ? `${base}?${qs}` : base;
}

/**
 * Navigates to a hash URL programmatically.
 * @param {string} targetHash
 */
export function navigate(targetHash) {
  const normalized = targetHash.startsWith('#') ? targetHash : `#${targetHash}`;
  if (window.location.hash === normalized) {
    window.dispatchEvent(new HashChangeEvent('hashchange'));
    return;
  }
  window.location.hash = normalized;
}

/**
 * Initializes the hash router and invokes callback on every route change.
 * @param {(route: ReturnType<typeof parseHash>) => void} onRouteChange
 * @returns {() => void} Cleanup callback
 */
export function initRouter(onRouteChange) {
  const handleRoute = () => {
    if (!window.location.hash || window.location.hash === '#' || window.location.hash === '#/') {
      window.history.replaceState(null, '', '#/home');
    }
    const route = parseHash(window.location.hash);
    onRouteChange(route);
  };

  window.addEventListener('hashchange', handleRoute);
  handleRoute();

  return () => {
    window.removeEventListener('hashchange', handleRoute);
  };
}
