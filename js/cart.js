/**
 * @file cart.js
 * Shopping bag state, totals calculation, localStorage persistence, and Bag view controller.
 */

import { ROUTES, STORAGE_KEYS } from './config.js';
import { getState, setState, subscribe } from './state.js';
import {
  announce,
  applyProductImageFallback,
  createBreadcrumb,
  createEmptyState,
  createQuantityStepper,
  formatPrice,
  formatReadableCategory,
  openConfirmDialog,
  showToast,
} from './ui.js';

let activeCartUnsubscribe = null;

/**
 * Validates and normalizes persisted cart items to safely handle corrupted storage
 * and deduplicate repeated item IDs.
 * @param {unknown} raw
 * @returns {Array<{ id: number, title: string, price: number, quantity: number, thumbnail: string, category: string, stock: number }>}
 */
function sanitizeCartItems(raw) {
  if (!Array.isArray(raw)) {
    return [];
  }

  const byId = new Map();

  for (const item of raw) {
    if (!item || typeof item !== 'object') {
      continue;
    }

    const id = Number(item.id);
    const price = Number(item.price);
    const rawQty = Math.floor(Number(item.quantity));
    const stock = Number.isFinite(Number(item.stock)) && Number(item.stock) > 0
      ? Math.floor(Number(item.stock))
      : 99;

    if (!Number.isInteger(id) || id <= 0 || !Number.isFinite(price) || price < 0) {
      continue;
    }

    const quantity = Number.isInteger(rawQty) && rawQty >= 1
      ? Math.min(rawQty, stock)
      : 1;

    if (byId.has(id)) {
      const existing = byId.get(id);
      const mergedStock = Math.max(existing.stock, stock);
      existing.stock = mergedStock;
      existing.quantity = Math.min(existing.quantity + quantity, mergedStock);
    } else {
      byId.set(id, {
        id,
        title: String(item.title || 'Product').trim() || 'Product',
        price,
        quantity,
        thumbnail: String(item.thumbnail || ''),
        category: String(item.category || ''),
        stock,
      });
    }
  }

  return [...byId.values()];
}

/**
 * Reads cart data safely from localStorage.
 */
function readCartFromStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.cart);
    if (!raw) {
      return [];
    }
    return sanitizeCartItems(JSON.parse(raw));
  } catch {
    return [];
  }
}

/**
 * Writes cart items to localStorage.
 * @param {ReturnType<typeof sanitizeCartItems>} items
 */
function saveCartToStorage(items) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.cart, JSON.stringify(items));
  } catch (err) {
    console.warn('[Vendra cart] Unable to persist cart:', err);
  }
}

/**
 * Hydrates cart state from localStorage on application boot.
 */
export function initCart() {
  const cart = readCartFromStorage();
  saveCartToStorage(cart);
  setState({ cart });
}

export function getLineSubtotal(item) {
  const price = Number(item?.price) || 0;
  const qty = Math.max(1, Math.floor(Number(item?.quantity) || 1));
  return price * qty;
}

export function getCartSubtotal(cart = getState().cart) {
  return cart.reduce((sum, item) => sum + getLineSubtotal(item), 0);
}

export function getCartCount(cart = getState().cart) {
  return cart.reduce((count, item) => count + Math.max(0, Math.floor(Number(item?.quantity) || 0)), 0);
}

export function getCartTotal(cart = getState().cart) {
  // Delivery is free and simulated ($0).
  return getCartSubtotal(cart);
}

export function addToCart(product, quantity = 1) {
  if (!product || !product.id) {
    return;
  }

  const productId = Number(product.id);
  const price = Number(product.price);
  if (!Number.isInteger(productId) || productId <= 0 || !Number.isFinite(price) || price < 0) {
    return;
  }

  const addQty = Math.max(1, Math.floor(Number(quantity) || 1));
  const stock = Number.isFinite(Number(product.stock)) && Number(product.stock) > 0
    ? Math.floor(Number(product.stock))
    : 99;

  const current = getState().cart;
  const existingIdx = current.findIndex((item) => item.id === productId);

  let next;
  let reachedLimit = false;
  if (existingIdx >= 0) {
    const existing = current[existingIdx];
    const desiredQty = existing.quantity + addQty;
    const updatedQty = Math.min(desiredQty, stock);
    reachedLimit = desiredQty > stock && existing.quantity >= stock;
    next = current.with(existingIdx, {
      ...existing,
      quantity: updatedQty,
      stock,
      price,
      title: String(product.title || existing.title),
      thumbnail: String(product.thumbnail || existing.thumbnail || ''),
      category: String(product.category || existing.category || ''),
    });
  } else {
    next = [
      ...current,
      {
        id: productId,
        title: String(product.title || 'Product'),
        price,
        quantity: Math.min(addQty, stock),
        thumbnail: String(product.thumbnail || ''),
        category: String(product.category || ''),
        stock,
      },
    ];
  }

  saveCartToStorage(next);
  setState({ cart: next });
  if (reachedLimit) {
    showToast(`Maximum available stock (${stock}) for "${product.title}" is already in your bag.`, { type: 'info' });
  } else {
    showToast(`Added "${product.title}" to your bag.`);
  }
}

export function updateQuantity(productId, quantity) {
  const targetId = Number(productId);
  const current = getState().cart;
  const idx = current.findIndex((item) => item.id === targetId);
  if (idx < 0) {
    return;
  }

  const item = current[idx];
  const nextQty = Math.max(1, Math.min(Math.floor(Number(quantity) || 1), item.stock || 99));
  if (nextQty === item.quantity) {
    return;
  }

  const next = current.with(idx, { ...item, quantity: nextQty });
  saveCartToStorage(next);
  setState({ cart: next });
}

export function removeFromCart(productId) {
  const targetId = Number(productId);
  const current = getState().cart;
  const removed = current.find((item) => item.id === targetId);
  if (!removed) {
    return;
  }

  const next = current.filter((item) => item.id !== targetId);
  saveCartToStorage(next);
  setState({ cart: next });
  showToast(`Removed "${removed.title}" from your bag.`);
}

export function clearCart(options = {}) {
  const { silent = false } = options;
  saveCartToStorage([]);
  setState({ cart: [] });
  if (!silent) {
    showToast('Your shopping bag has been cleared.', { type: 'info' });
  }
}

/**
 * Builds consistent monetary summary rows (Subtotal, Simulated Delivery, Total).
 * Shared cleanly across Shopping Bag, Checkout, and Order Confirmation.
 * @param {{ subtotal: number, total: number, itemCount?: number }} summaryData
 * @returns {DocumentFragment}
 */
export function buildSummaryBreakdownNodes({ subtotal, total, itemCount }) {
  const frag = document.createDocumentFragment();

  const dl = document.createElement('dl');
  dl.className = 'v-summary-rows';

  const subRow = document.createElement('div');
  subRow.className = 'v-summary-row';
  const subDt = document.createElement('dt');
  subDt.textContent = itemCount !== undefined
    ? `Subtotal (${itemCount} ${itemCount === 1 ? 'item' : 'items'})`
    : 'Subtotal';
  const subDd = document.createElement('dd');
  subDd.textContent = formatPrice(subtotal);
  subRow.replaceChildren(subDt, subDd);

  const delRow = document.createElement('div');
  delRow.className = 'v-summary-row';
  const delDt = document.createElement('dt');
  delDt.textContent = 'Delivery';
  const delDd = document.createElement('dd');
  delDd.className = 't-muted';
  delDd.textContent = 'Free (Simulated)';
  delRow.replaceChildren(delDt, delDd);

  dl.replaceChildren(subRow, delRow);

  const divider = document.createElement('div');
  divider.className = 'v-summary-divider';

  const totalRow = document.createElement('div');
  totalRow.className = 'v-summary-total';
  const totalLabel = document.createElement('span');
  totalLabel.textContent = 'Total';
  const totalVal = document.createElement('span');
  totalVal.textContent = formatPrice(total);
  totalRow.replaceChildren(totalLabel, totalVal);

  frag.append(dl, divider, totalRow);
  return frag;
}

/**
 * Builds an accessible empty shopping bag card with exact spec copy.
 * Adjusts the card heading to <h2> to preserve strict page heading hierarchy.
 * @returns {HTMLElement}
 */
function buildEmptyBagState() {
  const emptyCard = createEmptyState({
    icon: 'bi-bag',
    title: 'Your bag is waiting for something special.',
    message: "Discover something you'll love.",
    actionLabel: 'Explore Collection',
    actionHref: `#/${ROUTES.SHOP}`,
  });

  const h3 = emptyCard.querySelector('h3');
  if (h3) {
    const h2 = document.createElement('h2');
    h2.className = h3.className || 't-h3';
    h2.textContent = h3.textContent;
    h3.replaceWith(h2);
  }

  return emptyCard;
}

/**
 * Renders the full Shopping Bag view (#/cart) with live item controls,
 * native <dialog> clear-bag confirmation, localStorage sync, and empty state.
 * @param {HTMLElement} container
 */
export function renderCartView(container) {
  activeCartUnsubscribe?.();
  activeCartUnsubscribe = null;

  const cartRoot = document.createElement('div');
  cartRoot.dataset.view = 'cart';

  // 1. Page Banner Header
  const banner = document.createElement('section');
  banner.className = 'v-page-banner';
  const bannerInner = document.createElement('div');
  bannerInner.className = 'vendra-container';

  const breadcrumb = createBreadcrumb([
    { label: 'Home', href: `#/${ROUTES.HOME}` },
    { label: 'Shopping Bag' },
  ]);

  const heading = document.createElement('h1');
  heading.className = 't-display-m mb-2';
  heading.textContent = 'Shopping Bag';

  const subtitle = document.createElement('p');
  subtitle.className = 't-body-l t-muted';

  bannerInner.replaceChildren(breadcrumb, heading, subtitle);
  banner.appendChild(bannerInner);

  // 2. Main Commerce Band
  const band = document.createElement('section');
  band.className = 'section-band--ivory v-commerce-band';
  const bandInner = document.createElement('div');
  bandInner.className = 'vendra-container';
  band.appendChild(bandInner);

  cartRoot.replaceChildren(banner, band);
  container.replaceChildren(cartRoot);

  // Track active row references by product ID for flicker-free quantity updates
  const rowMap = new Map();
  let listEl = null;
  let countHeading = null;
  let summaryWrap = null;
  let clearBtn = null;
  let isPopulatedMode = false;

  const updateSummaryPanel = (items) => {
    const count = getCartCount(items);
    const subtotal = getCartSubtotal(items);
    const total = getCartTotal(items);

    subtitle.textContent = count === 0
      ? 'Your bag is currently empty.'
      : `${count} ${count === 1 ? 'item' : 'items'} in your bag · Subtotal ${formatPrice(subtotal)}`;

    if (countHeading) {
      countHeading.textContent = `Bag Items (${count})`;
    }

    if (summaryWrap) {
      summaryWrap.replaceChildren(buildSummaryBreakdownNodes({ subtotal, total, itemCount: count }));
    }
  };

  const buildCartRow = (item) => {
    const li = document.createElement('li');
    li.className = 'v-cart-item';
    li.dataset.productId = String(item.id);

    const mediaLink = document.createElement('a');
    mediaLink.className = 'v-cart-item__media';
    mediaLink.href = `#/product/${encodeURIComponent(String(item.id))}`;
    mediaLink.setAttribute('aria-label', `View ${item.title}`);

    const img = document.createElement('img');
    img.className = 'v-cart-item__img';
    img.src = item.thumbnail || '';
    img.alt = '';
    img.width = 96;
    img.height = 96;
    img.loading = 'lazy';
    applyProductImageFallback(img, 'v-product-card__img--fallback');
    mediaLink.appendChild(img);

    const content = document.createElement('div');
    content.className = 'v-cart-item__content';

    const topRow = document.createElement('div');
    topRow.className = 'v-cart-item__top';

    const infoWrap = document.createElement('div');
    if (item.category) {
      const cat = document.createElement('p');
      cat.className = 't-label-s t-muted mb-1';
      cat.textContent = formatReadableCategory(item.category);
      infoWrap.appendChild(cat);
    }

    const titleLink = document.createElement('a');
    titleLink.className = 'v-cart-item__title';
    titleLink.href = `#/product/${encodeURIComponent(String(item.id))}`;
    titleLink.textContent = item.title;
    infoWrap.appendChild(titleLink);

    const unitPrice = document.createElement('p');
    unitPrice.className = 't-body-s t-muted mt-1 tabular-nums';
    unitPrice.textContent = `${formatPrice(item.price)} each`;
    infoWrap.appendChild(unitPrice);

    topRow.appendChild(infoWrap);

    const controlsRow = document.createElement('div');
    controlsRow.className = 'v-cart-item__controls';

    const stockLimitNote = document.createElement('span');
    stockLimitNote.className = 't-body-s t-muted';

    const lineSubtotalEl = document.createElement('span');
    lineSubtotalEl.className = 'v-cart-item__subtotal';

    const stepper = createQuantityStepper({
      id: `cart-qty-${item.id}`,
      name: `qty-${item.id}`,
      label: `quantity for ${item.title}`,
      value: item.quantity,
      min: 1,
      max: item.stock || 99,
      onChange: (nextQty) => {
        updateQuantity(item.id, nextQty);
        announce(`Updated quantity for ${item.title} to ${nextQty}.`, 'polite');
      },
    });

    const syncRow = (latestItem) => {
      stepper.setValue(latestItem.quantity);
      lineSubtotalEl.textContent = formatPrice(getLineSubtotal(latestItem));
      const maxStock = latestItem.stock || 99;
      stockLimitNote.textContent = latestItem.quantity >= maxStock ? `Max stock (${maxStock})` : '';
      stockLimitNote.hidden = !stockLimitNote.textContent;
    };

    const removeBtn = document.createElement('button');
    removeBtn.type = 'button';
    removeBtn.className = 'v-cart-remove-btn';
    removeBtn.setAttribute('aria-label', `Remove ${item.title} from bag`);

    const removeIcon = document.createElement('i');
    removeIcon.className = 'bi bi-trash3';
    removeIcon.setAttribute('aria-hidden', 'true');
    const removeTxt = document.createElement('span');
    removeTxt.textContent = 'Remove';
    removeBtn.replaceChildren(removeIcon, removeTxt);

    removeBtn.addEventListener('click', () => {
      const remainingCount = getState().cart.length - 1;
      removeFromCart(item.id);
      if (remainingCount <= 0) {
        heading.setAttribute('tabindex', '-1');
        heading.focus();
      } else {
        announce(`Removed ${item.title} from bag.`, 'polite');
      }
    });

    const qtyGroup = document.createElement('div');
    qtyGroup.className = 'd-flex align-items-center flex-wrap gap-2';
    qtyGroup.replaceChildren(stepper.element, stockLimitNote);

    const endGroup = document.createElement('div');
    endGroup.className = 'v-cart-item__actions-end';
    endGroup.replaceChildren(lineSubtotalEl, removeBtn);

    controlsRow.replaceChildren(qtyGroup, endGroup);
    content.replaceChildren(topRow, controlsRow);
    li.replaceChildren(mediaLink, content);

    syncRow(item);

    return { element: li, sync: syncRow };
  };

  const renderEmptyLayout = () => {
    isPopulatedMode = false;
    rowMap.clear();
    listEl = null;
    countHeading = null;
    summaryWrap = null;
    clearBtn = null;
    updateSummaryPanel([]);
    bandInner.replaceChildren(buildEmptyBagState());
  };

  const renderPopulatedLayout = (items) => {
    isPopulatedMode = true;
    rowMap.clear();

    const layout = document.createElement('div');
    layout.className = 'v-commerce-layout';

    // Left: Toolbar + Cart Items List
    const mainCol = document.createElement('div');
    mainCol.className = 'v-commerce-main';

    const toolbar = document.createElement('div');
    toolbar.className = 'v-cart-toolbar';

    countHeading = document.createElement('h2');
    countHeading.className = 't-h3 mb-0';

    clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'v-btn v-btn--outlined';
    const clearIcon = document.createElement('i');
    clearIcon.className = 'bi bi-trash3';
    clearIcon.setAttribute('aria-hidden', 'true');
    const clearTxt = document.createElement('span');
    clearTxt.textContent = 'Clear bag';
    clearBtn.replaceChildren(clearIcon, clearTxt);

    clearBtn.addEventListener('click', () => {
      const totalItems = getCartCount(getState().cart);
      openConfirmDialog({
        id: 'vendra-clear-bag-dialog',
        title: 'Clear shopping bag?',
        message: `Remove all ${totalItems} ${totalItems === 1 ? 'item' : 'items'} from your bag? This updates only your local browser storage.`,
        cancelLabel: 'Keep items',
        confirmLabel: 'Clear bag',
        triggerEl: clearBtn,
        onConfirm: () => {
          clearCart();
          heading.setAttribute('tabindex', '-1');
          heading.focus();
        },
      });
    });

    toolbar.replaceChildren(countHeading, clearBtn);

    listEl = document.createElement('ul');
    listEl.className = 'v-cart-list';

    for (const item of items) {
      const row = buildCartRow(item);
      rowMap.set(item.id, row);
      listEl.appendChild(row.element);
    }

    mainCol.replaceChildren(toolbar, listEl);

    // Right: Summary Card
    const summaryAside = document.createElement('aside');
    summaryAside.className = 'v-commerce-summary';
    summaryAside.setAttribute('aria-label', 'Order summary');

    const summaryCard = document.createElement('div');
    summaryCard.className = 'v-summary-card';

    const sumTitle = document.createElement('h2');
    sumTitle.className = 't-h3 mb-0';
    sumTitle.textContent = 'Order Summary';

    summaryWrap = document.createElement('div');
    summaryWrap.className = 'd-grid gap-3';

    const demoNote = document.createElement('p');
    demoNote.className = 't-body-s t-muted';
    demoNote.textContent = 'Demo storefront — delivery is complimentary and no real payment is processed.';

    const actions = document.createElement('div');
    actions.className = 'v-summary-actions';

    const checkoutCta = document.createElement('a');
    checkoutCta.className = 'v-btn v-btn--filled v-btn--lg';
    checkoutCta.href = `#/${ROUTES.CHECKOUT}`;
    const checkoutLabel = document.createElement('span');
    checkoutLabel.textContent = 'Proceed to Checkout';
    const checkoutArrow = document.createElement('i');
    checkoutArrow.className = 'bi bi-arrow-right';
    checkoutArrow.setAttribute('aria-hidden', 'true');
    checkoutCta.replaceChildren(checkoutLabel, checkoutArrow);

    const continueCta = document.createElement('a');
    continueCta.className = 'v-btn v-btn--outlined';
    continueCta.href = `#/${ROUTES.SHOP}`;
    continueCta.textContent = 'Continue Shopping';

    actions.replaceChildren(checkoutCta, continueCta);
    summaryCard.replaceChildren(sumTitle, summaryWrap, demoNote, actions);
    summaryAside.appendChild(summaryCard);

    layout.replaceChildren(mainCol, summaryAside);
    bandInner.replaceChildren(layout);
    updateSummaryPanel(items);
  };

  const syncCartDom = (items) => {
    if (!cartRoot.isConnected) {
      activeCartUnsubscribe?.();
      activeCartUnsubscribe = null;
      return;
    }

    if (!items || items.length === 0) {
      renderEmptyLayout();
      return;
    }

    if (!isPopulatedMode || !listEl) {
      renderPopulatedLayout(items);
      return;
    }

    const nextIds = new Set(items.map((i) => i.id));
    for (const [id, row] of rowMap.entries()) {
      if (!nextIds.has(id)) {
        row.element.remove();
        rowMap.delete(id);
      }
    }

    for (const item of items) {
      const existingRow = rowMap.get(item.id);
      if (existingRow) {
        existingRow.sync(item);
      } else {
        const newRow = buildCartRow(item);
        rowMap.set(item.id, newRow);
        listEl.appendChild(newRow.element);
      }
    }

    updateSummaryPanel(items);
  };

  syncCartDom(getState().cart);

  activeCartUnsubscribe = subscribe((nextState, prevState) => {
    if (nextState.cart !== prevState.cart) {
      syncCartDom(nextState.cart);
    }
  });
}
