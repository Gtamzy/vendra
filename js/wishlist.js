/**
 * @file wishlist.js
 * Persistent wishlist management backed by localStorage.
 */

import { STORAGE_KEYS } from './config.js';
import { getState, setState } from './state.js';

/**
 * Safely parses wishlist IDs from localStorage.
 * @returns {number[]}
 */
function readWishlistFromStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.wishlist);
    if (!raw) {
      return [];
    }
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      return [];
    }
    return [...new Set(parsed.map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  } catch {
    return [];
  }
}

/**
 * Persists wishlist IDs to localStorage.
 * @param {number[]} ids
 */
function saveWishlistToStorage(ids) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.wishlist, JSON.stringify(ids));
  } catch (err) {
    console.warn('[Vendra wishlist] Unable to persist wishlist:', err);
  }
}

/**
 * Hydrates wishlist state from localStorage on boot.
 */
export function initWishlist() {
  const wishlist = readWishlistFromStorage();
  setState({ wishlist });
}

/**
 * Checks whether a product ID is currently in the wishlist.
 * @param {number | string} productId
 * @returns {boolean}
 */
export function isWishlisted(productId) {
  const numericId = Number(productId);
  return getState().wishlist.includes(numericId);
}

/**
 * Toggles a product ID in the wishlist and persists the change.
 * @param {number | string} productId
 * @returns {boolean} True if now wishlisted, false if removed
 */
export function toggleWishlist(productId) {
  const numericId = Number(productId);
  if (!Number.isInteger(numericId) || numericId <= 0) {
    return false;
  }

  const current = getState().wishlist;
  const exists = current.includes(numericId);
  const next = exists
    ? current.filter((id) => id !== numericId)
    : [...current, numericId];

  saveWishlistToStorage(next);
  setState({ wishlist: next });
  return !exists;
}

/**
 * Returns a copy of saved wishlist product IDs.
 * @returns {number[]}
 */
export function getWishlistIds() {
  return [...getState().wishlist];
}

/**
 * Syncs a wishlist button's visual icon and accessible state after toggling.
 * @param {HTMLButtonElement | null} button
 * @param {string} productTitle
 * @param {boolean} wishlisted
 */
export function syncWishlistButtonState(button, productTitle, wishlisted) {
  if (!button) {
    return;
  }
  button.setAttribute('aria-pressed', String(Boolean(wishlisted)));
  button.setAttribute(
    'aria-label',
    wishlisted ? `Remove ${productTitle} from wishlist` : `Add ${productTitle} to wishlist`,
  );
  const icon = button.querySelector('i');
  if (icon) {
    icon.className = wishlisted ? 'bi bi-heart-fill' : 'bi bi-heart';
  }
}
