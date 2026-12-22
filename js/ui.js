/**
 * @file ui.js
 * Shared UI component factories, formatting utilities, overlays, skeletons, and states.
 */

import { BRAND, CURRENCY_CONFIG } from './config.js';

const priceFormatter = new Intl.NumberFormat(CURRENCY_CONFIG.locale, {
  style: 'currency',
  currency: CURRENCY_CONFIG.currency,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/**
 * Formats a numeric USD amount with Intl.NumberFormat.
 * @param {number} amount
 * @returns {string}
 */
export function formatPrice(amount) {
  const numeric = Number(amount);
  if (!Number.isFinite(numeric)) {
    return priceFormatter.format(0);
  }
  return priceFormatter.format(numeric);
}

/**
 * Calculates the original pre-discount price when discountPercentage >= 1.
 * @param {number} price
 * @param {number} discountPercentage
 * @returns {number | null}
 */
export function getOriginalPrice(price, discountPercentage) {
  const p = Number(price);
  const d = Number(discountPercentage);
  if (!Number.isFinite(p) || !Number.isFinite(d) || d < 1 || d >= 95) {
    return null;
  }
  return p / (1 - d / 100);
}

/**
 * Converts a category slug like "mens-shirts" into "Mens Shirts".
 * @param {string} slug
 * @returns {string}
 */
export function formatReadableCategory(slug) {
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Escapes HTML special characters for safe text representation.
 * @param {unknown} value
 * @returns {string}
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/**
 * Announces a status message via centralized live regions.
 * @param {string} message
 * @param {'polite' | 'assertive'} [politeness]
 */
export function announce(message, politeness = 'polite') {
  const id = politeness === 'assertive' ? 'live-assertive' : 'live-polite';
  const region = document.getElementById(id);
  if (!region) {
    return;
  }

  region.textContent = '';
  window.requestAnimationFrame(() => {
    region.textContent = String(message || '');
  });
}

/**
 * Moves keyboard focus to the primary heading (or main landmark) on route change.
 */
export function focusMainContent() {
  const heading = document.querySelector('#app-view h1');
  if (heading) {
    heading.setAttribute('tabindex', '-1');
    heading.focus();
    return;
  }
  const mainEl = document.getElementById('main-content');
  mainEl?.focus();
}

/**
 * Attaches Vendra's official Warm Stone + icon fallback when an image fails to load.
 * @param {HTMLImageElement} img
 * @param {string} fallbackClass
 */
export function applyProductImageFallback(img, fallbackClass) {
  const applyFallback = () => {
    if (img.dataset.fallbackApplied === 'true') {
      return;
    }
    img.dataset.fallbackApplied = 'true';
    img.src = BRAND.logos.iconPrimary;
    if (fallbackClass) {
      img.classList.add(fallbackClass);
    }
  };

  if (!img.getAttribute('src')) {
    applyFallback();
    return;
  }

  img.addEventListener('error', applyFallback, { once: true });
}

/**
 * Creates a standardized Vendra button or link-button.
 * @param {{
 *   label?: string,
 *   variant?: 'filled' | 'tonal' | 'outlined' | 'text' | 'dark-outlined',
 *   size?: 'sm' | 'md' | 'lg',
 *   iconStart?: string,
 *   iconEnd?: string,
 *   iconNudge?: boolean,
 *   href?: string,
 *   type?: 'button' | 'submit' | 'reset',
 *   disabled?: boolean,
 *   loading?: boolean,
 *   ariaLabel?: string,
 *   className?: string,
 *   onClick?: (event: MouseEvent) => void
 * }} [options]
 * @returns {HTMLButtonElement | HTMLAnchorElement}
 */
export function createButton(options = {}) {
  const {
    label = '',
    variant = 'filled',
    size = 'md',
    iconStart = '',
    iconEnd = '',
    iconNudge = false,
    href = '',
    type = 'button',
    disabled = false,
    loading = false,
    ariaLabel = '',
    className = '',
    onClick,
  } = options;

  const isLink = Boolean(href);
  const el = document.createElement(isLink ? 'a' : 'button');

  const classes = ['v-btn', `v-btn--${variant}`];
  if (size === 'sm') classes.push('v-btn--sm');
  if (size === 'lg') classes.push('v-btn--lg');
  if (iconNudge) classes.push('v-btn--icon-nudge');
  if (loading) classes.push('is-loading');
  if (className) classes.push(className);
  el.className = classes.join(' ');

  if (isLink) {
    el.href = href;
    if (disabled) {
      el.setAttribute('aria-disabled', 'true');
      el.addEventListener('click', (event) => event.preventDefault());
    }
  } else {
    el.type = type;
    el.disabled = Boolean(disabled || loading);
  }

  if (loading) {
    el.setAttribute('aria-busy', 'true');
  }

  if (ariaLabel) {
    el.setAttribute('aria-label', ariaLabel);
  }

  const children = [];

  if (loading) {
    const spinner = document.createElement('span');
    spinner.className = 'v-btn__spinner';
    spinner.setAttribute('aria-hidden', 'true');
    children.push(spinner);
  } else if (iconStart) {
    const icon = document.createElement('i');
    icon.className = `bi ${iconStart}`;
    icon.setAttribute('aria-hidden', 'true');
    children.push(icon);
  }

  if (label) {
    const text = document.createElement('span');
    text.textContent = label;
    children.push(text);
  }

  if (iconEnd && !loading) {
    const icon = document.createElement('i');
    icon.className = `bi ${iconEnd}${iconNudge ? ' v-btn__arrow' : ''}`;
    icon.setAttribute('aria-hidden', 'true');
    children.push(icon);
  }

  el.replaceChildren(...children);

  if (typeof onClick === 'function' && !(isLink && disabled)) {
    el.addEventListener('click', onClick);
  }

  return el;
}

/**
 * Displays a transient toast notification in #toast-region.
 * @param {string} message
 * @param {{
 *   type?: 'info' | 'success' | 'error',
 *   durationMs?: number,
 *   actionLabel?: string,
 *   actionHref?: string,
 *   onAction?: () => void
 * }} [options]
 */
export function showToast(message, options = {}) {
  const {
    type = 'info',
    durationMs = 3600,
    actionLabel = '',
    actionHref = '',
    onAction,
  } = options;

  const container = document.getElementById('toast-region');
  if (!container || !message) {
    return;
  }

  const iconMap = {
    success: 'bi-check-circle-fill',
    error: 'bi-exclamation-circle-fill',
    info: 'bi-bag-check',
  };

  const toast = document.createElement('div');
  toast.className = `vendra-toast vendra-toast--${type}`;
  toast.setAttribute('role', type === 'error' ? 'alert' : 'status');

  const icon = document.createElement('i');
  icon.className = `bi ${iconMap[type] || iconMap.info} vendra-toast__icon`;
  icon.setAttribute('aria-hidden', 'true');

  const body = document.createElement('span');
  body.className = 'vendra-toast__body';
  body.textContent = message;

  const parts = [icon, body];

  if (actionLabel) {
    const actionEl = document.createElement(actionHref ? 'a' : 'button');
    actionEl.className = 'vendra-toast__action';
    actionEl.textContent = actionLabel;
    if (actionHref) {
      actionEl.href = actionHref;
    } else {
      actionEl.type = 'button';
      actionEl.style.border = '0';
      actionEl.style.background = 'transparent';
    }
    actionEl.addEventListener('click', () => {
      if (typeof onAction === 'function') {
        onAction();
      }
      toast.remove();
    });
    parts.push(actionEl);
  }

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'vendra-toast__close';
  closeBtn.setAttribute('aria-label', 'Dismiss notification');
  const closeIcon = document.createElement('i');
  closeIcon.className = 'bi bi-x-lg';
  closeIcon.setAttribute('aria-hidden', 'true');
  closeBtn.replaceChildren(closeIcon);

  let timerId = null;
  const dismiss = () => {
    if (timerId) {
      window.clearTimeout(timerId);
    }
    toast.remove();
  };

  closeBtn.addEventListener('click', dismiss);
  parts.push(closeBtn);

  toast.replaceChildren(...parts);
  container.appendChild(toast);
  announce(message, type === 'error' ? 'assertive' : 'polite');

  const startTimer = () => {
    timerId = window.setTimeout(dismiss, durationMs);
  };
  const pauseTimer = () => {
    if (timerId) {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  toast.addEventListener('mouseenter', pauseTimer);
  toast.addEventListener('focusin', pauseTimer);
  toast.addEventListener('mouseleave', startTimer);
  toast.addEventListener('focusout', startTimer);
  startTimer();
}

/**
 * Creates a star rating display using Bootstrap Icons and accessible summary text.
 * @param {number} rating
 * @param {{ count?: number, showValue?: boolean, max?: number }} [options]
 * @returns {HTMLDivElement}
 */
export function createRatingStars(rating, options = {}) {
  const { count, showValue = true, max = 5 } = options;
  const clamped = Math.max(0, Math.min(max, Number(rating) || 0));

  const wrapper = document.createElement('div');
  wrapper.className = 'v-rating';

  const srText = document.createElement('span');
  srText.className = 'visually-hidden';
  srText.textContent = `Rated ${clamped.toFixed(1)} out of ${max}`;
  wrapper.appendChild(srText);

  const starsWrap = document.createElement('span');
  starsWrap.className = 'v-rating__stars';
  starsWrap.setAttribute('aria-hidden', 'true');

  for (let i = 1; i <= max; i += 1) {
    const star = document.createElement('i');
    if (clamped >= i - 0.25) {
      star.className = 'bi bi-star-fill';
    } else if (clamped >= i - 0.75) {
      star.className = 'bi bi-star-half';
    } else {
      star.className = 'bi bi-star';
    }
    starsWrap.appendChild(star);
  }
  wrapper.appendChild(starsWrap);

  if (showValue) {
    const val = document.createElement('span');
    val.className = 'v-rating__value';
    val.textContent = clamped.toFixed(1);
    wrapper.appendChild(val);
  }

  if (Number.isInteger(count) && count >= 0) {
    const countSpan = document.createElement('span');
    countSpan.className = 'v-rating__count';
    countSpan.textContent = `(${count})`;
    wrapper.appendChild(countSpan);
  }

  return wrapper;
}

/**
 * Creates a section header with optional eyebrow, subtitle, and "View all" link.
 * @param {{
 *   eyebrow?: string,
 *   title: string,
 *   subtitle?: string,
 *   ctaLabel?: string,
 *   ctaHref?: string,
 *   display?: boolean,
 *   headingTag?: 'h1' | 'h2' | 'h3'
 * }} options
 * @returns {HTMLDivElement}
 */
export function createSectionHeader(options) {
  const {
    eyebrow = '',
    title = '',
    subtitle = '',
    ctaLabel = '',
    ctaHref = '',
    ctaAriaLabel = '',
    display = false,
    headingTag = 'h2',
  } = options;

  const header = document.createElement('div');
  header.className = 'v-section-header';

  const copy = document.createElement('div');
  copy.className = 'v-section-header__copy';

  if (eyebrow) {
    const eyebrowEl = document.createElement('p');
    eyebrowEl.className = 't-label-s t-muted';
    eyebrowEl.textContent = eyebrow;
    copy.appendChild(eyebrowEl);
  }

  const heading = document.createElement(headingTag);
  heading.className = display ? 't-display-s' : 't-h2';
  heading.textContent = title;
  copy.appendChild(heading);

  if (subtitle) {
    const subEl = document.createElement('p');
    subEl.className = 't-body-m t-muted';
    subEl.textContent = subtitle;
    copy.appendChild(subEl);
  }

  header.appendChild(copy);

  if (ctaLabel && ctaHref) {
    const link = document.createElement('a');
    link.className = 'v-section-header__link';
    link.href = ctaHref;
    if (ctaAriaLabel) {
      link.setAttribute('aria-label', ctaAriaLabel);
    }

    const text = document.createElement('span');
    text.textContent = ctaLabel;

    const arrow = document.createElement('i');
    arrow.className = 'bi bi-arrow-right v-btn__arrow';
    arrow.setAttribute('aria-hidden', 'true');

    link.replaceChildren(text, arrow);
    header.appendChild(link);
  }

  return header;
}

/**
 * Creates a circular category thumbnail linking to #/shop?category=<slug>.
 * @param {{ slug: string, name: string, image?: string }} category
 * @param {{ eagerImage?: boolean }} [options]
 * @returns {HTMLAnchorElement}
 */
export function createCategoryThumb(category, options = {}) {
  const { eagerImage = false } = options;
  const slug = String(category?.slug || '');
  const label = String(category?.name || formatReadableCategory(slug));

  const link = document.createElement('a');
  link.className = 'v-category-thumb';
  link.href = `#/shop?category=${encodeURIComponent(slug)}`;

  const ring = document.createElement('span');
  ring.className = 'v-category-thumb__ring';

  const img = document.createElement('img');
  img.className = 'v-category-thumb__img';
  img.alt = '';
  img.width = 96;
  img.height = 96;
  img.loading = eagerImage ? 'eager' : 'lazy';
  img.src = category?.image || '';
  applyProductImageFallback(img, 'v-category-thumb__img--fallback');

  ring.appendChild(img);

  const labelEl = document.createElement('span');
  labelEl.className = 'v-category-thumb__label';
  labelEl.textContent = label;

  link.replaceChildren(ring, labelEl);
  return link;
}

/**
 * Creates an image-first Luxury-Minimal product card.
 * @param {Record<string, any>} product
 * @param {{
 *   wishlisted?: boolean,
 *   eagerImage?: boolean,
 *   onAddToBag?: (product: Record<string, any>) => void,
 *   onToggleWishlist?: (productId: number, button: HTMLButtonElement) => void
 * }} [options]
 * @returns {HTMLElement}
 */
export function createProductCard(product, options = {}) {
  const {
    wishlisted = false,
    eagerImage = false,
    onAddToBag,
    onToggleWishlist,
  } = options;

  const card = document.createElement('article');
  card.className = 'v-product-card';

  const stage = document.createElement('div');
  stage.className = 'v-product-card__stage';

  const media = document.createElement('div');
  media.className = 'v-product-card__media';

  const img = document.createElement('img');
  img.className = 'v-product-card__img';
  img.src = product.thumbnail || (Array.isArray(product.images) ? product.images[0] : '') || '';
  img.alt = product.title || 'Product image';
  img.width = 400;
  img.height = 500;
  img.loading = eagerImage ? 'eager' : 'lazy';
  applyProductImageFallback(img, 'v-product-card__img--fallback');
  media.appendChild(img);

  const discountPct = Math.round(Number(product.discountPercentage) || 0);
  if (discountPct >= 1) {
    const discountPill = document.createElement('span');
    discountPill.className = 'v-product-card__discount';
    discountPill.textContent = `-${discountPct}%`;
    media.appendChild(discountPill);
  }

  const wishBtn = document.createElement('button');
  wishBtn.type = 'button';
  wishBtn.className = 'v-icon-btn v-icon-btn--surface v-product-card__wishlist';
  wishBtn.setAttribute('aria-pressed', String(Boolean(wishlisted)));
  wishBtn.setAttribute(
    'aria-label',
    wishlisted ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`,
  );

  const wishIcon = document.createElement('i');
  wishIcon.className = wishlisted ? 'bi bi-heart-fill' : 'bi bi-heart';
  wishIcon.setAttribute('aria-hidden', 'true');
  wishBtn.replaceChildren(wishIcon);

  wishBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (typeof onToggleWishlist === 'function') {
      onToggleWishlist(product.id, wishBtn);
    }
  });
  media.appendChild(wishBtn);

  stage.appendChild(media);

  const outOfStock = Number(product.stock) <= 0;
  const quickWrap = document.createElement('div');
  quickWrap.className = 'v-product-card__quick-wrap';

  const quickBtn = createButton({
    label: outOfStock ? 'Out of stock' : 'Add to bag',
    variant: 'filled',
    size: 'sm',
    iconStart: outOfStock ? '' : 'bi-bag-plus',
    disabled: outOfStock,
    className: 'v-product-card__quick-btn',
    ariaLabel: outOfStock ? `Out of stock: ${product.title}` : `Add to bag: ${product.title}`,
    onClick: (event) => {
      event.preventDefault();
      event.stopPropagation();
      if (typeof onAddToBag === 'function') {
        onAddToBag(product);
      }
    },
  });
  quickWrap.appendChild(quickBtn);
  stage.appendChild(quickWrap);

  const body = document.createElement('div');
  body.className = 'v-product-card__body';

  const categoryEl = document.createElement('span');
  categoryEl.className = 'v-product-card__category';
  categoryEl.textContent = formatReadableCategory(product.category || '');

  const titleEl = document.createElement('h3');
  titleEl.className = 'v-product-card__title';

  const titleLink = document.createElement('a');
  titleLink.className = 'v-product-card__title-link';
  titleLink.href = `#/product/${encodeURIComponent(String(product.id))}`;
  titleLink.textContent = product.title || 'Untitled product';
  titleEl.appendChild(titleLink);

  const meta = document.createElement('div');
  meta.className = 'v-product-card__meta';

  const prices = document.createElement('div');
  prices.className = 'v-product-card__prices';

  const currentPrice = document.createElement('span');
  currentPrice.className = 'v-product-card__price';
  currentPrice.textContent = formatPrice(product.price);
  prices.appendChild(currentPrice);

  const original = getOriginalPrice(product.price, product.discountPercentage);
  if (original !== null) {
    const oldPrice = document.createElement('span');
    oldPrice.className = 'v-product-card__old-price';
    oldPrice.textContent = formatPrice(original);
    prices.appendChild(oldPrice);
  }

  meta.appendChild(prices);

  if (Number.isFinite(Number(product.rating))) {
    const ratingEl = createRatingStars(product.rating, { showValue: true });
    meta.appendChild(ratingEl);
  }

  body.replaceChildren(categoryEl, titleEl, meta);
  card.replaceChildren(stage, body);
  return card;
}

/**
 * Creates a split Promo Banner Tile (Soft Peach, Warm Stone, or Charcoal).
 * @param {{
 *   eyebrow?: string,
 *   title: string,
 *   description?: string,
 *   ctaLabel: string,
 *   ctaHref: string,
 *   variant?: 'peach' | 'stone' | 'charcoal',
 *   imageSrc?: string,
 *   imageAlt?: string
 * }} options
 * @returns {HTMLElement}
 */
export function createPromoBanner(options) {
  const {
    eyebrow = '',
    title,
    description = '',
    ctaLabel,
    ctaHref,
    variant = 'peach',
    imageSrc = '',
    imageAlt = '',
  } = options;

  const tile = document.createElement('article');
  tile.className = `v-promo-tile v-promo-tile--${variant}${imageSrc ? ' v-promo-tile--has-media' : ''}`;

  const content = document.createElement('div');
  content.className = 'v-promo-tile__content';

  if (eyebrow) {
    const eyebrowEl = document.createElement('p');
    eyebrowEl.className = 't-label-s';
    eyebrowEl.style.color = variant === 'charcoal' ? 'var(--text-accent-on-dark)' : 'var(--text-accent-strong)';
    eyebrowEl.textContent = eyebrow;
    content.appendChild(eyebrowEl);
  }

  const heading = document.createElement('h3');
  heading.className = 't-display-s';
  heading.textContent = title;
  content.appendChild(heading);

  if (description) {
    const desc = document.createElement('p');
    desc.className = 't-body-m v-promo-tile__desc';
    desc.textContent = description;
    content.appendChild(desc);
  }

  const cta = createButton({
    label: ctaLabel,
    variant: variant === 'charcoal' ? 'filled' : variant === 'peach' ? 'filled' : 'outlined',
    iconEnd: 'bi-arrow-right',
    iconNudge: true,
    href: ctaHref,
  });
  content.appendChild(cta);
  tile.appendChild(content);

  if (imageSrc) {
    const media = document.createElement('div');
    media.className = 'v-promo-tile__media';
    const img = document.createElement('img');
    img.className = 'v-promo-tile__img';
    img.src = imageSrc;
    img.alt = imageAlt || '';
    img.loading = 'lazy';
    img.width = 240;
    img.height = 180;
    applyProductImageFallback(img, 'v-product-card__img--fallback');
    media.appendChild(img);
    tile.appendChild(media);
  }

  return tile;
}

/**
 * Creates a full-bleed lifestyle editorial promotional banner card (Sage or Cream).
 * Designed for equal-height 2-up desktop grids and stacked mobile layouts.
 * @param {{
 *   eyebrow: string,
 *   title: string,
 *   description: string,
 *   ctaLabel: string,
 *   ctaHref: string,
 *   variant?: 'sage' | 'cream',
 *   imageSrc: string,
 *   imageAlt?: string
 * }} options
 * @returns {HTMLElement}
 */
export function createEditorialBanner(options) {
  const {
    eyebrow,
    title,
    description,
    ctaLabel,
    ctaHref,
    variant = 'sage',
    imageSrc,
    imageAlt = '',
  } = options;

  const card = document.createElement('article');
  card.className = `v-promo-banner v-promo-banner--${variant}`;

  const img = document.createElement('img');
  img.className = 'v-promo-banner__bg';
  img.src = imageSrc;
  img.alt = imageAlt;
  img.width = 640;
  img.height = 426;
  img.loading = 'lazy';
  applyProductImageFallback(img, '');

  const content = document.createElement('div');
  content.className = 'v-promo-banner__content';

  const eyebrowEl = document.createElement('p');
  eyebrowEl.className = 'v-promo-banner__eyebrow';
  eyebrowEl.textContent = eyebrow;

  const heading = document.createElement('h2');
  heading.className = 'v-promo-banner__title';
  heading.textContent = title;

  const desc = document.createElement('p');
  desc.className = 'v-promo-banner__desc';
  desc.textContent = description;

  const ctaWrap = document.createElement('div');
  ctaWrap.className = 'v-promo-banner__cta';
  const cta = createButton({
    label: ctaLabel,
    variant: variant === 'sage' ? 'light' : 'charcoal',
    iconEnd: 'bi-arrow-right',
    iconNudge: true,
    href: ctaHref,
  });
  ctaWrap.appendChild(cta);

  content.replaceChildren(eyebrowEl, heading, desc, ctaWrap);
  card.replaceChildren(img, content);
  return card;
}

/**
 * Builds shared filter controls used by both the desktop Filter Sidebar and mobile Filter Drawer.
 * @param {{
 *   categories?: Array<{ slug: string, name: string }>,
 *   filters?: { category?: string, minPrice?: string, maxPrice?: string, minRating?: string },
 *   onChange?: (nextFilters: { category: string, minPrice: string, maxPrice: string, minRating: string }) => void,
 *   onReset?: () => void,
 *   idPrefix?: string
 * }} options
 * @returns {HTMLDivElement}
 */
export function createFilterControls(options = {}) {
  const {
    categories = [],
    filters = {},
    onChange,
    onReset,
    idPrefix = 'shop-filter',
  } = options;

  let current = {
    category: String(filters.category || ''),
    minPrice: String(filters.minPrice || ''),
    maxPrice: String(filters.maxPrice || ''),
    minRating: String(filters.minRating || ''),
  };

  const emitChange = (patch) => {
    current = { ...current, ...patch };
    if (typeof onChange === 'function') {
      onChange({ ...current });
    }
  };

  const container = document.createElement('div');
  container.className = 'v-filter-sidebar';

  // 1. Categories Group
  const catGroup = document.createElement('div');
  catGroup.className = 'v-filter-group';

  const catTitle = document.createElement('h3');
  catTitle.className = 'v-filter-group__title';
  catTitle.textContent = 'Categories';
  catGroup.appendChild(catTitle);

  const catList = document.createElement('div');
  catList.className = 'v-filter-category-list';

  const makeCatButton = (slug, label) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    const isActive = current.category === slug;
    btn.className = `v-filter-cat-btn${isActive ? ' is-active' : ''}`;
    btn.setAttribute('aria-pressed', String(isActive));

    const nameSpan = document.createElement('span');
    nameSpan.textContent = label;
    btn.appendChild(nameSpan);

    if (isActive) {
      const check = document.createElement('i');
      check.className = 'bi bi-check2';
      check.setAttribute('aria-hidden', 'true');
      btn.appendChild(check);
    }

    btn.addEventListener('click', () => {
      emitChange({ category: slug });
    });

    return btn;
  };

  catList.appendChild(makeCatButton('', 'All Products'));
  for (const cat of categories) {
    catList.appendChild(makeCatButton(cat.slug, cat.name || formatReadableCategory(cat.slug)));
  }
  catGroup.appendChild(catList);
  container.appendChild(catGroup);

  // 2. Price Range Group
  const priceGroup = document.createElement('form');
  priceGroup.className = 'v-filter-group';

  const priceTitle = document.createElement('h3');
  priceTitle.className = 'v-filter-group__title';
  priceTitle.textContent = 'Price Range (USD)';

  const priceInputs = document.createElement('div');
  priceInputs.className = 'v-price-inputs';

  const minWrap = document.createElement('div');
  minWrap.className = 'v-field';
  const minLabel = document.createElement('label');
  minLabel.className = 'v-label t-body-s';
  minLabel.htmlFor = `${idPrefix}-min-price`;
  minLabel.textContent = 'Min ($)';
  const minInput = document.createElement('input');
  minInput.id = `${idPrefix}-min-price`;
  minInput.name = 'minPrice';
  minInput.type = 'number';
  minInput.min = '0';
  minInput.step = '1';
  minInput.placeholder = '0';
  minInput.value = current.minPrice;
  minInput.className = 'v-input';
  minWrap.replaceChildren(minLabel, minInput);

  const maxWrap = document.createElement('div');
  maxWrap.className = 'v-field';
  const maxLabel = document.createElement('label');
  maxLabel.className = 'v-label t-body-s';
  maxLabel.htmlFor = `${idPrefix}-max-price`;
  maxLabel.textContent = 'Max ($)';
  const maxInput = document.createElement('input');
  maxInput.id = `${idPrefix}-max-price`;
  maxInput.name = 'maxPrice';
  maxInput.type = 'number';
  maxInput.min = '0';
  maxInput.step = '1';
  maxInput.placeholder = 'Any';
  maxInput.value = current.maxPrice;
  maxInput.className = 'v-input';
  maxWrap.replaceChildren(maxLabel, maxInput);

  priceInputs.replaceChildren(minWrap, maxWrap);

  const applyPriceBtn = createButton({
    label: 'Apply Price',
    variant: 'filled',
    size: 'sm',
    type: 'submit',
  });

  priceGroup.addEventListener('submit', (event) => {
    event.preventDefault();
    emitChange({
      minPrice: minInput.value.trim(),
      maxPrice: maxInput.value.trim(),
    });
  });

  priceGroup.replaceChildren(priceTitle, priceInputs, applyPriceBtn);
  container.appendChild(priceGroup);

  // 3. Minimum Rating Group
  const ratingFieldset = document.createElement('fieldset');
  ratingFieldset.className = 'v-filter-group v-check-group';

  const ratingLegend = document.createElement('legend');
  ratingLegend.className = 'v-filter-group__title mb-2';
  ratingLegend.textContent = 'Minimum Rating';
  ratingFieldset.appendChild(ratingLegend);

  const ratingChoices = [
    { value: '', label: 'All ratings' },
    { value: '4', label: '4.0 stars & up' },
    { value: '3', label: '3.0 stars & up' },
  ];

  for (const choice of ratingChoices) {
    const optLabel = document.createElement('label');
    optLabel.className = 'v-check-option';

    const radio = document.createElement('input');
    radio.type = 'radio';
    radio.name = `${idPrefix}-min-rating`;
    radio.value = choice.value;
    radio.checked = current.minRating === choice.value;
    radio.addEventListener('change', () => {
      if (radio.checked) {
        emitChange({ minRating: choice.value });
      }
    });

    const text = document.createElement('span');
    text.className = 'v-check-option__label';
    text.textContent = choice.label;

    optLabel.replaceChildren(radio, text);
    ratingFieldset.appendChild(optLabel);
  }
  container.appendChild(ratingFieldset);

  // 4. Reset action
  const resetBtn = createButton({
    label: 'Clear all filters',
    variant: 'outlined',
    size: 'sm',
    onClick: () => {
      if (typeof onReset === 'function') {
        onReset();
      }
    },
  });
  container.appendChild(resetBtn);

  return container;
}

/**
 * Renders removable Soft Peach active filter chips above product grids.
 * @param {Array<{ key: string, label: string }>} chips
 * @param {{ onRemove?: (key: string) => void, onClearAll?: () => void }} [options]
 * @returns {HTMLDivElement}
 */
export function createActiveFilterChips(chips = [], options = {}) {
  const { onRemove, onClearAll } = options;
  const wrap = document.createElement('div');
  wrap.className = 'v-active-filters';

  if (!chips.length) {
    return wrap;
  }

  for (const chip of chips) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'v-chip v-chip--active';
    btn.setAttribute('aria-label', `Remove ${chip.label} filter`);

    const labelSpan = document.createElement('span');
    labelSpan.textContent = chip.label;

    const removeCircle = document.createElement('span');
    removeCircle.className = 'v-chip__remove';
    removeCircle.setAttribute('aria-hidden', 'true');
    const icon = document.createElement('i');
    icon.className = 'bi bi-x';
    removeCircle.appendChild(icon);

    btn.replaceChildren(labelSpan, removeCircle);
    btn.addEventListener('click', () => {
      if (typeof onRemove === 'function') {
        onRemove(chip.key);
      }
    });
    wrap.appendChild(btn);
  }

  if (chips.length > 1 && typeof onClearAll === 'function') {
    const clearBtn = createButton({
      label: 'Clear all',
      variant: 'text',
      size: 'sm',
      onClick: onClearAll,
    });
    wrap.appendChild(clearBtn);
  }

  return wrap;
}

/**
 * Opens an accessible native <dialog> slide-in drawer with focus trapping and return-focus.
 * @param {{
 *   id?: string,
 *   title: string,
 *   content: HTMLElement | DocumentFragment,
 *   footer?: HTMLElement,
 *   side?: 'start' | 'end',
 *   triggerEl?: HTMLElement | null,
 *   onClose?: () => void
 * }} options
 * @returns {{ close: () => void, dialog: HTMLDialogElement }}
 */
export function openDialogDrawer(options) {
  const {
    id = 'vendra-drawer',
    title,
    content,
    footer,
    side = 'end',
    triggerEl = document.activeElement,
    onClose,
  } = options;

  const overlayRoot = document.getElementById('overlay-root') || document.body;
  document.getElementById(id)?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = `v-drawer v-drawer--${side}`;
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-labelledby', `${id}-title`);

  const header = document.createElement('div');
  header.className = 'v-drawer__header';

  const heading = document.createElement('h2');
  heading.id = `${id}-title`;
  heading.className = 't-title';
  heading.textContent = title;

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'v-icon-btn';
  closeBtn.setAttribute('aria-label', `Close ${title}`);
  const closeIcon = document.createElement('i');
  closeIcon.className = 'bi bi-x-lg';
  closeIcon.setAttribute('aria-hidden', 'true');
  closeBtn.replaceChildren(closeIcon);
  closeBtn.addEventListener('click', () => dialog.close());

  header.replaceChildren(heading, closeBtn);

  const body = document.createElement('div');
  body.className = 'v-drawer__body';
  body.appendChild(content);

  const parts = [header, body];
  if (footer) {
    const footerWrap = document.createElement('div');
    footerWrap.className = 'v-drawer__footer';
    footerWrap.appendChild(footer);
    parts.push(footerWrap);
  }

  dialog.replaceChildren(...parts);

  // Light-dismiss backdrop click fallback for browsers without closedby="any"
  dialog.addEventListener('click', (event) => {
    if (event.detail === 0) {
      return;
    }
    const rect = dialog.getBoundingClientRect();
    const clickedBackdrop =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (clickedBackdrop) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
    if (triggerEl && typeof triggerEl.focus === 'function' && triggerEl.isConnected) {
      triggerEl.focus();
    }
    if (typeof onClose === 'function') {
      onClose();
    }
  });

  overlayRoot.appendChild(dialog);
  dialog.showModal();
  closeBtn.focus();

  return {
    dialog,
    close: () => dialog.close(),
  };
}

/**
 * Opens an accessible top-panel Search Overlay using native <dialog>.
 * @param {{ initialQuery?: string, onSearch: (query: string) => void, triggerEl?: HTMLElement | null }} options
 */
export function openSearchDialog(options) {
  const { initialQuery = '', onSearch, triggerEl = document.activeElement } = options;
  const overlayRoot = document.getElementById('overlay-root') || document.body;
  const dialogId = 'vendra-search-dialog';
  document.getElementById(dialogId)?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = dialogId;
  dialog.className = 'v-dialog v-search-dialog';
  dialog.setAttribute('closedby', 'any');
  dialog.setAttribute('aria-label', 'Search products');

  const container = document.createElement('div');
  container.className = 'vendra-container';

  const searchLandmark = document.createElement('search');
  const form = document.createElement('form');
  form.className = 'v-search-dialog__form';

  const label = document.createElement('label');
  label.className = 'visually-hidden';
  label.htmlFor = 'vendra-global-search-input';
  label.textContent = 'Search Vendra products';

  const inputWrap = document.createElement('div');
  inputWrap.className = 'v-search-dialog__input-wrap';

  const searchIcon = document.createElement('i');
  searchIcon.className = 'bi bi-search v-search-dialog__icon';
  searchIcon.setAttribute('aria-hidden', 'true');

  const input = document.createElement('input');
  input.id = 'vendra-global-search-input';
  input.type = 'search';
  input.name = 'q';
  input.className = 'v-input v-search-dialog__input';
  input.placeholder = 'Search skincare, audio, bags, watches...';
  input.value = initialQuery;
  input.setAttribute('autocorrect', 'off');
  input.setAttribute('autocapitalize', 'none');
  input.setAttribute('spellcheck', 'false');
  input.setAttribute('enterkeyhint', 'search');

  inputWrap.replaceChildren(searchIcon, input);

  const submitBtn = createButton({
    label: 'Search',
    variant: 'filled',
    type: 'submit',
  });

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'v-icon-btn';
  closeBtn.setAttribute('aria-label', 'Close search');
  const closeIcon = document.createElement('i');
  closeIcon.className = 'bi bi-x-lg';
  closeIcon.setAttribute('aria-hidden', 'true');
  closeBtn.replaceChildren(closeIcon);
  closeBtn.addEventListener('click', () => dialog.close());

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const query = input.value.trim();
    dialog.close();
    if (typeof onSearch === 'function') {
      onSearch(query);
    }
  });

  form.replaceChildren(label, inputWrap, submitBtn, closeBtn);
  searchLandmark.appendChild(form);
  container.appendChild(searchLandmark);
  dialog.appendChild(container);

  dialog.addEventListener('click', (event) => {
    if (event.detail === 0) {
      return;
    }
    const rect = dialog.getBoundingClientRect();
    const clickedBackdrop =
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom;
    if (clickedBackdrop) {
      dialog.close();
    }
  });

  dialog.addEventListener('close', () => {
    dialog.remove();
    if (triggerEl && typeof triggerEl.focus === 'function' && triggerEl.isConnected) {
      triggerEl.focus();
    }
  });

  overlayRoot.appendChild(dialog);
  dialog.showModal();
  input.focus();
}

/**
 * Builds an accessible breadcrumb navigation landmark.
 * @param {Array<{ label: string, href?: string }>} items
 * @returns {HTMLElement}
 */
export function createBreadcrumb(items) {
  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Breadcrumb');

  const list = document.createElement('ol');
  list.className = 'v-breadcrumb-list';

  for (let i = 0; i < items.length; i += 1) {
    const entry = items[i];
    const li = document.createElement('li');
    li.className = 'v-breadcrumb-item';

    const isLast = i === items.length - 1;
    if (!isLast && entry.href) {
      const link = document.createElement('a');
      link.className = 'v-breadcrumb-link';
      link.href = entry.href;
      link.textContent = entry.label;
      li.appendChild(link);
    } else {
      const span = document.createElement('span');
      span.className = 'v-breadcrumb-current';
      if (isLast) {
        span.setAttribute('aria-current', 'page');
      }
      span.textContent = entry.label;
      li.appendChild(span);
    }

    list.appendChild(li);
  }

  nav.appendChild(list);
  return nav;
}

/**
 * Builds a reusable quantity stepper (- / input / +) clamped between min and max.
 * @param {{
 *   id: string,
 *   name: string,
 *   label: string,
 *   value?: number,
 *   min?: number,
 *   max?: number,
 *   disabled?: boolean,
 *   onChange?: (nextQty: number) => void,
 * }} options
 */
export function createQuantityStepper(options) {
  const {
    id,
    name,
    label,
    value = 1,
    min = 1,
    max = 99,
    disabled = false,
    onChange,
  } = options;

  const clampQty = (raw) => {
    const parsed = Math.floor(Number(raw) || min);
    return Math.max(min, Math.min(max, parsed));
  };

  let currentQty = clampQty(value);

  const stepper = document.createElement('div');
  stepper.className = 'v-qty-stepper';

  const decBtn = document.createElement('button');
  decBtn.type = 'button';
  decBtn.className = 'v-qty-stepper__btn';
  decBtn.setAttribute('aria-label', `Decrease ${label}`);
  const decIcon = document.createElement('i');
  decIcon.className = 'bi bi-dash';
  decIcon.setAttribute('aria-hidden', 'true');
  decBtn.appendChild(decIcon);

  const qtyInput = document.createElement('input');
  qtyInput.id = id;
  qtyInput.name = name;
  qtyInput.type = 'number';
  qtyInput.className = 'v-qty-stepper__input';
  qtyInput.min = String(min);
  qtyInput.max = String(max);
  qtyInput.value = String(currentQty);
  qtyInput.disabled = disabled;
  qtyInput.setAttribute('aria-label', label);

  const incBtn = document.createElement('button');
  incBtn.type = 'button';
  incBtn.className = 'v-qty-stepper__btn';
  incBtn.setAttribute('aria-label', `Increase ${label}`);
  const incIcon = document.createElement('i');
  incIcon.className = 'bi bi-plus';
  incIcon.setAttribute('aria-hidden', 'true');
  incBtn.appendChild(incIcon);

  const sync = (nextVal, emit = false) => {
    currentQty = clampQty(nextVal);
    qtyInput.value = String(currentQty);
    decBtn.disabled = disabled || currentQty <= min;
    incBtn.disabled = disabled || currentQty >= max;
    if (emit && typeof onChange === 'function') {
      onChange(currentQty);
    }
  };

  decBtn.addEventListener('click', () => sync(currentQty - 1, true));
  incBtn.addEventListener('click', () => sync(currentQty + 1, true));
  qtyInput.addEventListener('change', () => sync(qtyInput.value, true));

  sync(currentQty, false);
  stepper.replaceChildren(decBtn, qtyInput, incBtn);

  return {
    element: stepper,
    input: qtyInput,
    decBtn,
    incBtn,
    setValue: (nextVal) => sync(nextVal, false),
    getValue: () => currentQty,
  };
}

/**
 * Opens an accessible native <dialog> confirmation modal.
 * Focuses the safe cancel action by default and resets returnValue on close.
 * @param {{
 *   id?: string,
 *   title: string,
 *   message: string,
 *   confirmLabel?: string,
 *   cancelLabel?: string,
 *   onConfirm: () => void,
 *   triggerEl?: HTMLElement | null,
 * }} options
 */
export function openConfirmDialog(options) {
  const {
    id = 'vendra-confirm-dialog',
    title,
    message,
    confirmLabel = 'Confirm',
    cancelLabel = 'Cancel',
    onConfirm,
    triggerEl = document.activeElement,
  } = options;

  const overlayRoot = document.getElementById('overlay-root') || document.body;
  document.getElementById(id)?.remove();

  const dialog = document.createElement('dialog');
  dialog.id = id;
  dialog.className = 'v-dialog v-confirm-dialog';
  dialog.setAttribute('aria-labelledby', `${id}-title`);
  dialog.setAttribute('aria-describedby', `${id}-desc`);

  const heading = document.createElement('h1');
  heading.id = `${id}-title`;
  heading.className = 't-h3 mb-2';
  heading.textContent = title;

  const copy = document.createElement('p');
  copy.id = `${id}-desc`;
  copy.className = 't-body-m t-muted';
  copy.textContent = message;

  const form = document.createElement('form');
  form.method = 'dialog';

  const actions = document.createElement('div');
  actions.className = 'v-confirm-dialog__actions';

  const cancelBtn = createButton({
    label: cancelLabel,
    variant: 'outlined',
    type: 'submit',
  });
  cancelBtn.value = 'cancel';
  cancelBtn.autofocus = true;

  const confirmBtn = createButton({
    label: confirmLabel,
    variant: 'filled',
    type: 'submit',
  });
  confirmBtn.value = 'confirm';

  actions.replaceChildren(cancelBtn, confirmBtn);
  form.appendChild(actions);
  dialog.replaceChildren(heading, copy, form);

  dialog.addEventListener('close', () => {
    const decision = dialog.returnValue;
    dialog.returnValue = '';
    dialog.remove();
    if (triggerEl && typeof triggerEl.focus === 'function' && triggerEl.isConnected) {
      triggerEl.focus();
    }
    if (decision === 'confirm' && typeof onConfirm === 'function') {
      onConfirm();
    }
  });

  overlayRoot.appendChild(dialog);
  dialog.showModal();
  cancelBtn.focus();

  return {
    dialog,
    close: (val = 'cancel') => dialog.close(val),
  };
}

/**
 * Generates skeleton placeholder product cards matching exact 4:5 geometry.
 * @param {number} [count]
 * @returns {HTMLDivElement[]}
 */
export function createProductCardSkeleton(count = 4) {
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const card = document.createElement('div');
    card.className = 'v-skeleton-card';
    card.setAttribute('aria-hidden', 'true');

    const media = document.createElement('div');
    media.className = 'v-skeleton v-skeleton-card__media';

    const cat = document.createElement('div');
    cat.className = 'v-skeleton v-skeleton-line v-skeleton-line--short';

    const title = document.createElement('div');
    title.className = 'v-skeleton v-skeleton-line';

    const price = document.createElement('div');
    price.className = 'v-skeleton v-skeleton-line v-skeleton-line--mid';

    card.replaceChildren(media, cat, title, price);
    items.push(card);
  }
  return items;
}

/**
 * Generates circular category thumbnail skeletons.
 * @param {number} [count]
 * @returns {HTMLDivElement[]}
 */
export function createCategorySkeleton(count = 6) {
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const item = document.createElement('div');
    item.className = 'v-skeleton-category';
    item.setAttribute('aria-hidden', 'true');

    const circle = document.createElement('div');
    circle.className = 'v-skeleton v-skeleton-category__circle';

    const label = document.createElement('div');
    label.className = 'v-skeleton v-skeleton-line v-skeleton-line--mid';

    item.replaceChildren(circle, label);
    items.push(item);
  }
  return items;
}

/**
 * Generates skeleton placeholder collection cards matching 4:3 collection geometry.
 * @param {number} [count]
 * @returns {HTMLDivElement[]}
 */
export function createCollectionSkeleton(count = 4) {
  const items = [];
  for (let i = 0; i < count; i += 1) {
    const card = document.createElement('div');
    card.className = 'v-skeleton-collection';
    card.setAttribute('aria-hidden', 'true');

    const media = document.createElement('div');
    media.className = 'v-skeleton v-skeleton-collection__media';

    const title = document.createElement('div');
    title.className = 'v-skeleton v-skeleton-line v-skeleton-line--mid';

    const sub = document.createElement('div');
    sub.className = 'v-skeleton v-skeleton-line v-skeleton-line--short';

    card.replaceChildren(media, title, sub);
    items.push(card);
  }
  return items;
}

/**
 * Generates a skeleton loader matching the Product Details 2-column layout.
 * @returns {HTMLDivElement}
 */
export function createProductDetailsSkeleton() {
  const wrapper = document.createElement('div');
  wrapper.className = 'v-pdp-grid';
  wrapper.setAttribute('aria-hidden', 'true');

  const galleryCol = document.createElement('div');
  galleryCol.className = 'v-pdp-gallery';

  const stageSkel = document.createElement('div');
  stageSkel.className = 'v-skeleton v-pdp-stage';

  const thumbsSkel = document.createElement('div');
  thumbsSkel.className = 'v-pdp-thumbs';
  for (let i = 0; i < 4; i += 1) {
    const thumb = document.createElement('div');
    thumb.className = 'v-skeleton v-pdp-thumb-btn';
    thumbsSkel.appendChild(thumb);
  }
  galleryCol.replaceChildren(stageSkel, thumbsSkel);

  const infoCol = document.createElement('div');
  infoCol.className = 'v-pdp-info';
  const line1 = document.createElement('div');
  line1.className = 'v-skeleton v-skeleton-line v-skeleton-line--short';
  const titleSkel = document.createElement('div');
  titleSkel.className = 'v-skeleton';
  titleSkel.style.blockSize = '40px';
  const priceSkel = document.createElement('div');
  priceSkel.className = 'v-skeleton v-skeleton-line v-skeleton-line--mid';
  priceSkel.style.blockSize = '28px';
  const desc1 = document.createElement('div');
  desc1.className = 'v-skeleton v-skeleton-line';
  const desc2 = document.createElement('div');
  desc2.className = 'v-skeleton v-skeleton-line v-skeleton-line--mid';
  const btnSkel = document.createElement('div');
  btnSkel.className = 'v-skeleton mt-3';
  btnSkel.style.blockSize = '48px';

  infoCol.replaceChildren(line1, titleSkel, priceSkel, desc1, desc2, btnSkel);
  wrapper.replaceChildren(galleryCol, infoCol);
  return wrapper;
}

/**
 * Creates a calm empty state card with icon, heading, explanation, and CTA.
 * @param {{
 *   icon?: string,
 *   title: string,
 *   message: string,
 *   actionLabel?: string,
 *   actionHref?: string,
 *   onAction?: () => void
 * }} options
 * @returns {HTMLDivElement}
 */
export function createEmptyState(options) {
  const {
    icon = 'bi-bag',
    title,
    message,
    actionLabel = '',
    actionHref = '',
    onAction,
  } = options;

  const card = document.createElement('div');
  card.className = 'v-state-card';

  const iconWrap = document.createElement('div');
  iconWrap.className = 'v-state-card__icon';
  iconWrap.setAttribute('aria-hidden', 'true');
  const iconEl = document.createElement('i');
  iconEl.className = `bi ${icon}`;
  iconWrap.appendChild(iconEl);

  const heading = document.createElement('h3');
  heading.className = 't-h3';
  heading.textContent = title;

  const copy = document.createElement('p');
  copy.className = 't-body-m v-state-card__copy';
  copy.textContent = message;

  const parts = [iconWrap, heading, copy];

  if (actionLabel && (actionHref || typeof onAction === 'function')) {
    const actionBtn = createButton({
      label: actionLabel,
      variant: 'filled',
      href: actionHref,
      onClick: onAction,
    });
    parts.push(actionBtn);
  }

  card.replaceChildren(...parts);
  return card;
}

/**
 * Creates an error state card with Retry button.
 * @param {{
 *   title?: string,
 *   message?: string,
 *   retryLabel?: string,
 *   onRetry?: () => void
 * }} [options]
 * @returns {HTMLDivElement}
 */
export function createErrorState(options = {}) {
  const {
    title = 'Something went wrong while loading products.',
    message = 'Please check your connection and try again.',
    retryLabel = 'Try Again',
    onRetry,
  } = options;

  const card = document.createElement('div');
  card.className = 'v-state-card v-state-card--error';
  card.setAttribute('role', 'alert');

  const iconWrap = document.createElement('div');
  iconWrap.className = 'v-state-card__icon';
  iconWrap.setAttribute('aria-hidden', 'true');
  const iconEl = document.createElement('i');
  iconEl.className = 'bi bi-exclamation-triangle';
  iconWrap.appendChild(iconEl);

  const heading = document.createElement('h3');
  heading.className = 't-h3';
  heading.textContent = title;

  const copy = document.createElement('p');
  copy.className = 't-body-m v-state-card__copy';
  copy.textContent = message;

  const parts = [iconWrap, heading, copy];

  if (typeof onRetry === 'function') {
    const retryBtn = createButton({
      label: retryLabel,
      variant: 'filled',
      iconStart: 'bi-arrow-clockwise',
      onClick: onRetry,
    });
    parts.push(retryBtn);
  }

  card.replaceChildren(...parts);
  return card;
}

/**
 * Renders the friendly 404 fallback view for unknown hash routes.
 * @param {HTMLElement} container
 * @param {string} [attemptedPath]
 */
export function renderNotFoundState(container, attemptedPath = '') {
  if (!container) {
    return;
  }

  const section = document.createElement('section');
  section.className = 'section-band section-band--ivory';

  const wrapper = document.createElement('div');
  wrapper.className = 'vendra-container';

  const stateCard = createEmptyState({
    icon: 'bi-compass',
    title: 'We could not find that view.',
    message: attemptedPath
      ? `The route "${attemptedPath}" is not part of the Vendra store.`
      : 'The requested view does not exist.',
    actionLabel: 'Return Home',
    actionHref: '#/home',
  });

  const heading = stateCard.querySelector('h3');
  if (heading) {
    const h1 = document.createElement('h1');
    h1.className = 't-display-s';
    h1.textContent = heading.textContent;
    heading.replaceWith(h1);
  }

  wrapper.replaceChildren(stateCard);
  section.replaceChildren(wrapper);
  container.replaceChildren(section);
}
