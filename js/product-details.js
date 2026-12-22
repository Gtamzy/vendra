/**
 * @file product-details.js
 * Product Details Page (PDP) view controller.
 * Displays gallery (vertical strip desktop / horizontal mobile), live specs,
 * quantity selector, Add to Bag, accessible tabs (Description, Additional Info,
 * Reviews with 5-to-1 breakdown), and related products.
 */

import { BRAND, PAGINATION, ROUTES } from './config.js';
import { setState } from './state.js';
import { fetchProductById, fetchRelatedProducts } from './api.js';
import { addToCart } from './cart.js';
import { isWishlisted, syncWishlistButtonState, toggleWishlist } from './wishlist.js';
import {
  applyProductImageFallback,
  createButton,
  createEmptyState,
  createErrorState,
  createProductCard,
  createProductCardSkeleton,
  createProductDetailsSkeleton,
  createRatingStars,
  createSectionHeader,
  formatPrice,
  formatReadableCategory,
  getOriginalPrice,
  showToast,
} from './ui.js';

let activePdpController = null;
let pdpRequestToken = 0;

const reviewDateFormatter = new Intl.DateTimeFormat('en-US', {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
});

/**
 * Formats an ISO review date safely.
 * @param {string} dateStr
 * @returns {string}
 */
export function formatReviewDate(dateStr) {
  if (!dateStr) {
    return '';
  }
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) {
    return '';
  }
  return reviewDateFormatter.format(date);
}

/**
 * Computes average rating and 5-to-1 star breakdown strictly from the API reviews array.
 * @param {Array<{ rating?: number }>} reviews
 * @returns {{ average: number, total: number, breakdown: Array<{ star: number, count: number, percent: number }> }}
 */
export function calculateRatingBreakdown(reviews) {
  const list = Array.isArray(reviews) ? reviews : [];
  const counts = new Map([
    [5, 0],
    [4, 0],
    [3, 0],
    [2, 0],
    [1, 0],
  ]);

  let sum = 0;
  let validCount = 0;

  for (const rev of list) {
    const r = Number(rev?.rating);
    if (!Number.isFinite(r)) {
      continue;
    }
    const bucket = Math.max(1, Math.min(5, Math.round(r)));
    counts.set(bucket, (counts.get(bucket) || 0) + 1);
    sum += r;
    validCount += 1;
  }

  const breakdown = [5, 4, 3, 2, 1].map((star) => {
    const count = counts.get(star) || 0;
    const percent = validCount > 0 ? Math.round((count / validCount) * 100) : 0;
    return { star, count, percent };
  });

  return {
    average: validCount > 0 ? sum / validCount : 0,
    total: validCount,
    breakdown,
  };
}

/**
 * Extracts unique non-empty gallery URLs from images[] with thumbnail fallback.
 * @param {Record<string, any>} product
 * @returns {string[]}
 */
export function getProductGalleryUrls(product) {
  const raw = Array.isArray(product?.images) ? product.images : [];
  const combined = [...raw, product?.thumbnail].filter((url) => typeof url === 'string' && url.trim() !== '');
  return [...new Set(combined)];
}

/**
 * Builds the interactive PDP Gallery (vertical thumbs desktop, horizontal mobile).
 * @param {Record<string, any>} product
 * @returns {HTMLDivElement}
 */
function buildProductGallery(product) {
  const gallery = document.createElement('div');
  gallery.className = 'v-pdp-gallery';

  const urls = getProductGalleryUrls(product);
  const stage = document.createElement('div');
  stage.className = 'v-pdp-stage';

  const mainImg = document.createElement('img');
  mainImg.className = 'v-pdp-stage__img';
  mainImg.src = urls[0] || '';
  mainImg.alt = product.title || 'Product image';
  mainImg.width = 540;
  mainImg.height = 675;
  mainImg.loading = 'eager';
  mainImg.setAttribute('fetchpriority', 'high');
  applyProductImageFallback(mainImg, 'v-pdp-stage__img--fallback');
  stage.appendChild(mainImg);

  const discountPct = Math.round(Number(product.discountPercentage) || 0);
  if (discountPct >= 1) {
    const pill = document.createElement('span');
    pill.className = 'v-product-card__discount';
    pill.textContent = `-${discountPct}%`;
    stage.appendChild(pill);
  }

  gallery.appendChild(stage);

  if (urls.length > 1) {
    const thumbs = document.createElement('div');
    thumbs.className = 'v-pdp-thumbs';
    thumbs.setAttribute('role', 'group');
    thumbs.setAttribute('aria-label', 'Product image gallery thumbnails');

    const thumbButtons = [];

    urls.forEach((url, index) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'v-pdp-thumb-btn';
      btn.setAttribute('aria-pressed', String(index === 0));
      btn.setAttribute('aria-label', `View image ${index + 1} of ${urls.length}`);

      const img = document.createElement('img');
      img.className = 'v-pdp-thumb-img';
      img.src = url;
      img.alt = '';
      img.width = 72;
      img.height = 72;
      img.loading = index < 4 ? 'eager' : 'lazy';
      applyProductImageFallback(img, 'v-product-card__img--fallback');
      btn.appendChild(img);

      btn.addEventListener('click', () => {
        mainImg.classList.remove('v-pdp-stage__img--fallback');
        delete mainImg.dataset.fallbackApplied;
        mainImg.src = url;
        applyProductImageFallback(mainImg, 'v-pdp-stage__img--fallback');

        for (const other of thumbButtons) {
          other.setAttribute('aria-pressed', String(other === btn));
        }
      });

      thumbButtons.push(btn);
      thumbs.appendChild(btn);
    });

    gallery.appendChild(thumbs);
  }

  return gallery;
}

/**
 * Builds the Additional Information definition list strictly from available API fields.
 * @param {Record<string, any>} product
 * @returns {HTMLElement}
 */
function buildAdditionalInfoContent(product) {
  const specs = [];

  if (product.brand) specs.push(['Brand', product.brand]);
  if (product.category) specs.push(['Category', formatReadableCategory(product.category)]);
  if (product.sku) specs.push(['SKU', product.sku]);
  if (product.availabilityStatus) specs.push(['Availability', product.availabilityStatus]);
  if (Number.isFinite(Number(product.stock))) {
    specs.push(['Stock', `${Math.max(0, Math.floor(Number(product.stock)))} units`]);
  }
  if (Number.isFinite(Number(product.weight))) specs.push(['Weight', `${product.weight} oz`]);
  if (product.dimensions && typeof product.dimensions === 'object') {
    const { width, height, depth } = product.dimensions;
    if ([width, height, depth].every((v) => Number.isFinite(Number(v)))) {
      specs.push(['Dimensions', `${width} × ${height} × ${depth}`]);
    }
  }
  if (product.warrantyInformation) specs.push(['Warranty', product.warrantyInformation]);
  if (product.shippingInformation) specs.push(['Shipping', product.shippingInformation]);
  if (product.returnPolicy) specs.push(['Return Policy', product.returnPolicy]);

  if (specs.length === 0) {
    const emptyNote = document.createElement('p');
    emptyNote.className = 't-body-m t-muted';
    emptyNote.textContent = 'No additional specifications were provided for this product.';
    return emptyNote;
  }

  const dl = document.createElement('dl');
  dl.className = 'v-specs-list';

  for (const [label, value] of specs) {
    const row = document.createElement('div');
    row.className = 'v-specs-row';
    const dt = document.createElement('dt');
    dt.textContent = label;
    const dd = document.createElement('dd');
    dd.textContent = String(value);
    row.replaceChildren(dt, dd);
    dl.appendChild(row);
  }

  return dl;
}

/**
 * Builds the Reviews tab panel from the DummyJSON product.reviews array.
 * @param {Record<string, any>} product
 * @returns {HTMLElement}
 */
function buildReviewsContent(product) {
  const reviews = Array.isArray(product?.reviews) ? product.reviews : [];
  if (reviews.length === 0) {
    return createEmptyState({
      icon: 'bi-chat-square-text',
      title: 'No reviews yet.',
      message: 'There are currently no customer reviews recorded for this product.',
    });
  }

  const stats = calculateRatingBreakdown(reviews);
  const layout = document.createElement('div');
  layout.className = 'v-reviews-layout';

  // Left: Summary & 5-to-1 breakdown
  const summary = document.createElement('div');
  summary.className = 'v-reviews-summary';

  const scoreWrap = document.createElement('div');
  scoreWrap.className = 'v-reviews-score';
  const bigNum = document.createElement('span');
  bigNum.className = 't-display-s';
  bigNum.textContent = stats.average.toFixed(1);
  const outOf = document.createElement('span');
  outOf.className = 't-body-m t-muted';
  outOf.textContent = 'out of 5';
  scoreWrap.replaceChildren(bigNum, outOf);

  const stars = createRatingStars(stats.average, { showValue: false });
  const totalNote = document.createElement('p');
  totalNote.className = 't-body-s t-muted';
  totalNote.textContent = `Calculated from ${stats.total} ${stats.total === 1 ? 'review' : 'reviews'}`;

  const bars = document.createElement('div');
  bars.className = 'v-reviews-bars';

  for (const row of stats.breakdown) {
    const barRow = document.createElement('div');
    barRow.className = 'v-reviews-bar-row';

    const label = document.createElement('span');
    label.textContent = `${row.star} ${row.star === 1 ? 'star' : 'stars'}`;

    const track = document.createElement('div');
    track.className = 'v-reviews-track';
    track.setAttribute('aria-hidden', 'true');
    const fill = document.createElement('div');
    fill.className = 'v-reviews-fill';
    fill.style.inlineSize = `${row.percent}%`;
    track.appendChild(fill);

    const countSpan = document.createElement('span');
    countSpan.className = 'text-end t-muted';
    countSpan.textContent = String(row.count);

    barRow.replaceChildren(label, track, countSpan);
    bars.appendChild(barRow);
  }

  summary.replaceChildren(scoreWrap, stars, totalNote, bars);

  // Right: Individual reviews
  const list = document.createElement('ul');
  list.className = 'v-reviews-list';

  for (const rev of reviews) {
    const li = document.createElement('li');
    li.className = 'v-review-card';

    const header = document.createElement('div');
    header.className = 'v-review-card__header';

    const reviewer = document.createElement('strong');
    reviewer.className = 't-label-l';
    reviewer.textContent = rev.reviewerName || 'Verified Reviewer';

    const dateText = formatReviewDate(rev.date);
    const dateEl = document.createElement('span');
    dateEl.className = 't-body-s t-muted';
    dateEl.textContent = dateText;

    header.replaceChildren(reviewer, dateEl);

    const rating = createRatingStars(Number(rev.rating) || 0, { showValue: true });
    const comment = document.createElement('p');
    comment.className = 't-body-m';
    comment.textContent = rev.comment || '';

    li.replaceChildren(header, rating, comment);
    list.appendChild(li);
  }

  layout.replaceChildren(summary, list);
  return layout;
}

/**
 * Builds the accessible WAI-ARIA tabbed panel section (Description, Additional Info, Reviews).
 * @param {Record<string, any>} product
 * @returns {{ element: HTMLDivElement, activateTab: (key: string) => void }}
 */
function buildProductTabs(product) {
  const reviewsCount = Array.isArray(product?.reviews) ? product.reviews.length : 0;

  const wrapper = document.createElement('div');
  const tablist = document.createElement('div');
  tablist.className = 'v-tabs-list';
  tablist.setAttribute('role', 'tablist');
  tablist.setAttribute('aria-label', 'Product details tabs');

  // Description panel content
  const descInner = document.createElement('div');
  descInner.className = 'd-grid gap-4';
  const descPara = document.createElement('p');
  descPara.className = 't-body-l';
  descPara.style.maxInlineSize = '65ch';
  descPara.textContent = product.description || 'No description available.';
  descInner.appendChild(descPara);

  if (Array.isArray(product.tags) && product.tags.length > 0) {
    const tagsRow = document.createElement('div');
    tagsRow.className = 'd-flex flex-wrap gap-2';
    for (const tag of product.tags) {
      const chip = document.createElement('span');
      chip.className = 'v-pill v-pill--neutral';
      chip.textContent = String(tag);
      tagsRow.appendChild(chip);
    }
    descInner.appendChild(tagsRow);
  }

  const tabsSpec = [
    { key: 'description', label: 'Description', content: descInner },
    { key: 'additional', label: 'Additional Information', content: buildAdditionalInfoContent(product) },
    { key: 'reviews', label: `Reviews (${reviewsCount})`, content: buildReviewsContent(product) },
  ];

  const tabButtons = [];
  const tabPanels = [];

  const activateTab = (targetKey, moveFocus = false) => {
    tabsSpec.forEach((spec, idx) => {
      const selected = spec.key === targetKey;
      const btn = tabButtons[idx];
      const panel = tabPanels[idx];

      btn.setAttribute('aria-selected', String(selected));
      btn.setAttribute('tabindex', selected ? '0' : '-1');

      if (selected) {
        panel.hidden = false;
        panel.setAttribute('tabindex', '0');
        if (moveFocus) {
          btn.focus();
        }
        btn.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });
      } else {
        panel.hidden = 'until-found';
        panel.removeAttribute('tabindex');
      }
    });
  };

  tabsSpec.forEach((spec, idx) => {
    const tabId = `pdp-tab-${spec.key}`;
    const panelId = `pdp-panel-${spec.key}`;
    const isInitial = idx === 0;

    const btn = document.createElement('button');
    btn.id = tabId;
    btn.type = 'button';
    btn.className = 'v-tab-btn';
    btn.setAttribute('role', 'tab');
    btn.setAttribute('aria-selected', String(isInitial));
    btn.setAttribute('tabindex', isInitial ? '0' : '-1');
    btn.textContent = spec.label;

    btn.addEventListener('click', () => activateTab(spec.key, false));
    btn.addEventListener('keydown', (event) => {
      let nextIdx = null;
      if (event.key === 'ArrowRight') nextIdx = (idx + 1) % tabsSpec.length;
      else if (event.key === 'ArrowLeft') nextIdx = (idx - 1 + tabsSpec.length) % tabsSpec.length;
      else if (event.key === 'Home') nextIdx = 0;
      else if (event.key === 'End') nextIdx = tabsSpec.length - 1;

      if (nextIdx !== null) {
        event.preventDefault();
        activateTab(tabsSpec[nextIdx].key, true);
      }
    });

    const panel = document.createElement('div');
    panel.id = panelId;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', tabId);
    if (isInitial) {
      panel.setAttribute('tabindex', '0');
    } else {
      panel.hidden = 'until-found';
    }

    // Keep padding/styles on child wrapper so hidden="until-found" renders no empty strip
    const inner = document.createElement('div');
    inner.className = 'v-pdp-panel-inner';
    inner.appendChild(spec.content);
    panel.appendChild(inner);

    panel.addEventListener('beforematch', () => {
      activateTab(spec.key, false);
    });

    tabButtons.push(btn);
    tabPanels.push(panel);
    tablist.appendChild(btn);
  });

  wrapper.appendChild(tablist);
  for (const panel of tabPanels) {
    wrapper.appendChild(panel);
  }

  return { element: wrapper, activateTab };
}

/**
 * Renders the Product Details Page (#/product/:id).
 * @param {HTMLElement} container
 * @param {string} productId
 */
export function renderProductDetailsView(container, productId) {
  activePdpController?.abort();
  activePdpController = new AbortController();
  const { signal } = activePdpController;
  pdpRequestToken += 1;
  const requestId = pdpRequestToken;

  const pdpRoot = document.createElement('div');
  pdpRoot.dataset.view = 'product-details';

  const mainBand = document.createElement('section');
  mainBand.className = 'section-band--white v-pdp-main';
  const mainContainer = document.createElement('div');
  mainContainer.className = 'vendra-container';
  mainContainer.replaceChildren(createProductDetailsSkeleton());
  mainBand.appendChild(mainContainer);

  const tabsBand = document.createElement('section');
  tabsBand.className = 'section-band section-band--white';
  tabsBand.hidden = true;
  const tabsContainer = document.createElement('div');
  tabsContainer.className = 'vendra-container';
  tabsBand.appendChild(tabsContainer);

  const relatedBand = document.createElement('section');
  relatedBand.className = 'section-band section-band--ivory';
  relatedBand.hidden = true;
  const relatedContainer = document.createElement('div');
  relatedContainer.className = 'vendra-container';
  relatedBand.appendChild(relatedContainer);

  pdpRoot.replaceChildren(mainBand, tabsBand, relatedBand);
  container.replaceChildren(pdpRoot);

  const loadProduct = async (forceRefresh = false) => {
    const cleanId = String(productId || '').trim();
    if (!/^\d+$/.test(cleanId)) {
      setState({ currentProduct: null, ui: { loading: false, error: null } });
      document.title = `Product Unavailable | ${BRAND.title}`;
      const unavailable = createEmptyState({
        icon: 'bi-box-seam',
        title: 'Product unavailable.',
        message: 'We could not find that product in the Vendra catalogue.',
        actionLabel: 'Browse Shop',
        actionHref: `#/${ROUTES.SHOP}`,
      });
      const h3 = unavailable.querySelector('h3');
      if (h3) {
        const h1 = document.createElement('h1');
        h1.className = 't-display-s';
        h1.textContent = h3.textContent;
        h3.replaceWith(h1);
      }
      mainContainer.replaceChildren(unavailable);
      return;
    }

    setState({ ui: { loading: true, error: null } });
    mainContainer.replaceChildren(createProductDetailsSkeleton());

    try {
      const product = await fetchProductById(cleanId, signal, { forceRefresh });
      if (signal.aborted || requestId !== pdpRequestToken || !pdpRoot.isConnected) {
        return;
      }

      if (!product || !product.id) {
        throw Object.assign(new Error('Product not found'), { status: 404 });
      }

      setState({ currentProduct: product, ui: { loading: false, error: null } });
      document.title = `${product.title} | ${BRAND.title}`;

      const categorySlug = String(product.category || '');
      const categoryLabel = formatReadableCategory(categorySlug);

      // Breadcrumb
      const breadcrumbNav = document.createElement('nav');
      breadcrumbNav.setAttribute('aria-label', 'Breadcrumb');
      const bcList = document.createElement('ol');
      bcList.className = 'v-breadcrumb-list';

      const makeBc = (label, href) => {
        const li = document.createElement('li');
        li.className = 'v-breadcrumb-item';
        if (href) {
          const a = document.createElement('a');
          a.className = 'v-breadcrumb-link';
          a.href = href;
          a.textContent = label;
          li.appendChild(a);
        } else {
          const span = document.createElement('span');
          span.className = 'v-breadcrumb-current';
          span.setAttribute('aria-current', 'page');
          span.textContent = label;
          li.appendChild(span);
        }
        return li;
      };

      const bcItems = [makeBc('Home', '#/home'), makeBc('Shop', '#/shop')];
      if (categorySlug) {
        bcItems.push(makeBc(categoryLabel, `#/shop?category=${encodeURIComponent(categorySlug)}`));
      }
      bcItems.push(makeBc(product.title, ''));
      bcList.replaceChildren(...bcItems);
      breadcrumbNav.appendChild(bcList);

      // 2-Column Main Grid
      const pdpGrid = document.createElement('div');
      pdpGrid.className = 'v-pdp-grid';

      const galleryEl = buildProductGallery(product);

      const infoCol = document.createElement('div');
      infoCol.className = 'v-pdp-info';

      // Eyebrow & Brand
      const eyebrowRow = document.createElement('div');
      eyebrowRow.className = 'v-pdp-eyebrow-row';
      if (categorySlug) {
        const catLink = document.createElement('a');
        catLink.className = 't-label-s';
        catLink.href = `#/shop?category=${encodeURIComponent(categorySlug)}`;
        catLink.textContent = categoryLabel;
        eyebrowRow.appendChild(catLink);
      }
      if (product.brand) {
        const brandPill = document.createElement('span');
        brandPill.className = 'v-pill v-pill--neutral';
        brandPill.textContent = product.brand;
        eyebrowRow.appendChild(brandPill);
      }

      const heading = document.createElement('h1');
      heading.className = 't-display-m';
      heading.textContent = product.title;

      // Rating + jump to Reviews tab
      const reviewsCount = Array.isArray(product.reviews) ? product.reviews.length : 0;
      const ratingRow = document.createElement('div');
      ratingRow.className = 'v-pdp-rating-row';
      if (Number.isFinite(Number(product.rating))) {
        ratingRow.appendChild(createRatingStars(product.rating, { count: reviewsCount }));
      }
      const tabsBundle = buildProductTabs(product);
      const jumpBtn = document.createElement('button');
      jumpBtn.type = 'button';
      jumpBtn.className = 'v-pdp-reviews-jump';
      jumpBtn.textContent = reviewsCount > 0
        ? `Read ${reviewsCount} ${reviewsCount === 1 ? 'review' : 'reviews'}`
        : 'Reviews';
      jumpBtn.addEventListener('click', () => {
        tabsBundle.activateTab('reviews', false);
        const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        tabsBand.scrollIntoView({ behavior: prefersReducedMotion ? 'auto' : 'smooth', block: 'start' });
      });
      ratingRow.appendChild(jumpBtn);

      // Price row
      const priceRow = document.createElement('div');
      priceRow.className = 'v-pdp-price-row';
      const currentPrice = document.createElement('span');
      currentPrice.className = 't-h2';
      currentPrice.textContent = formatPrice(product.price);
      priceRow.appendChild(currentPrice);

      const original = getOriginalPrice(product.price, product.discountPercentage);
      if (original !== null) {
        const oldPrice = document.createElement('span');
        oldPrice.className = 'v-pdp-price-old';
        oldPrice.textContent = formatPrice(original);
        const savePill = document.createElement('span');
        savePill.className = 'v-pill';
        savePill.textContent = `Save ${Math.round(Number(product.discountPercentage))}%`;
        priceRow.append(oldPrice, savePill);
      }

      // Description
      const shortDesc = document.createElement('p');
      shortDesc.className = 't-body-l t-muted';
      shortDesc.textContent = product.description || '';

      // Availability & Stock
      const stockNum = Number.isFinite(Number(product.stock)) ? Math.max(0, Math.floor(Number(product.stock))) : 0;
      const outOfStock = stockNum <= 0;
      const statusRow = document.createElement('div');
      statusRow.className = 'd-flex flex-wrap align-items-center gap-2';
      const availPill = document.createElement('span');
      if (outOfStock) {
        availPill.className = 'v-pill v-pill--error';
        availPill.textContent = product.availabilityStatus || 'Out of stock';
      } else if (stockNum <= 5) {
        availPill.className = 'v-pill v-pill--warning';
        availPill.textContent = `${product.availabilityStatus || 'Low stock'} · ${stockNum} left`;
      } else {
        availPill.className = 'v-pill v-pill--success';
        availPill.textContent = `${product.availabilityStatus || 'In stock'} · ${stockNum} available`;
      }
      statusRow.appendChild(availPill);

      // Quantity Selector + Add to Bag + Wishlist
      const actionsRow = document.createElement('div');
      actionsRow.className = 'v-pdp-actions';

      let quantity = 1;
      const maxQty = Math.max(1, stockNum);

      const stepper = document.createElement('div');
      stepper.className = 'v-qty-stepper';

      const decBtn = document.createElement('button');
      decBtn.type = 'button';
      decBtn.className = 'v-qty-stepper__btn';
      decBtn.setAttribute('aria-label', 'Decrease quantity');
      const decIcon = document.createElement('i');
      decIcon.className = 'bi bi-dash';
      decIcon.setAttribute('aria-hidden', 'true');
      decBtn.appendChild(decIcon);

      const qtyInput = document.createElement('input');
      qtyInput.id = 'pdp-quantity';
      qtyInput.name = 'quantity';
      qtyInput.type = 'number';
      qtyInput.className = 'v-qty-stepper__input';
      qtyInput.min = '1';
      qtyInput.max = String(maxQty);
      qtyInput.value = '1';
      qtyInput.disabled = outOfStock;
      qtyInput.setAttribute('aria-label', 'Quantity');

      const incBtn = document.createElement('button');
      incBtn.type = 'button';
      incBtn.className = 'v-qty-stepper__btn';
      incBtn.setAttribute('aria-label', 'Increase quantity');
      const incIcon = document.createElement('i');
      incIcon.className = 'bi bi-plus';
      incIcon.setAttribute('aria-hidden', 'true');
      incBtn.appendChild(incIcon);

      const syncQtyControls = () => {
        quantity = Math.max(1, Math.min(maxQty, Math.floor(Number(quantity) || 1)));
        qtyInput.value = String(quantity);
        decBtn.disabled = outOfStock || quantity <= 1;
        incBtn.disabled = outOfStock || quantity >= maxQty;
      };

      decBtn.addEventListener('click', () => {
        quantity -= 1;
        syncQtyControls();
      });

      incBtn.addEventListener('click', () => {
        quantity += 1;
        syncQtyControls();
      });

      qtyInput.addEventListener('change', () => {
        quantity = qtyInput.value;
        syncQtyControls();
      });

      syncQtyControls();
      stepper.replaceChildren(decBtn, qtyInput, incBtn);

      const addToBagBtn = createButton({
        label: outOfStock ? 'Out of stock' : 'Add to bag',
        variant: 'filled',
        size: 'lg',
        iconStart: outOfStock ? '' : 'bi-bag-plus',
        disabled: outOfStock,
        className: 'v-pdp-add-btn',
        onClick: () => {
          addToCart(product, quantity);
        },
      });

      const wishBtn = document.createElement('button');
      wishBtn.type = 'button';
      wishBtn.className = 'v-icon-btn v-icon-btn--surface';
      wishBtn.style.minInlineSize = '48px';
      wishBtn.style.minBlockSize = '48px';
      const wishIcon = document.createElement('i');
      wishIcon.setAttribute('aria-hidden', 'true');
      wishBtn.appendChild(wishIcon);
      syncWishlistButtonState(wishBtn, product.title, isWishlisted(product.id));

      wishBtn.addEventListener('click', () => {
        const added = toggleWishlist(product.id);
        syncWishlistButtonState(wishBtn, product.title, added);
        showToast(
          added ? `Saved "${product.title}" to wishlist.` : `Removed "${product.title}" from wishlist.`,
          { type: 'info' },
        );
      });

      actionsRow.replaceChildren(stepper, addToBagBtn, wishBtn);

      // Compact highlights (strictly from API fields)
      const highlights = document.createElement('div');
      highlights.className = 'v-pdp-highlights';
      const metaPairs = [
        ['SKU', product.sku],
        ['Shipping', product.shippingInformation],
        ['Return Policy', product.returnPolicy],
        ['Warranty', product.warrantyInformation],
      ].filter(([, val]) => Boolean(val));

      for (const [k, v] of metaPairs) {
        const row = document.createElement('div');
        row.className = 'v-pdp-highlight-row';
        const strong = document.createElement('strong');
        strong.textContent = `${k}:`;
        const span = document.createElement('span');
        span.textContent = String(v);
        row.replaceChildren(strong, span);
        highlights.appendChild(row);
      }

      const infoChildren = [
        eyebrowRow,
        heading,
        ratingRow,
        priceRow,
        shortDesc,
        statusRow,
        actionsRow,
      ];
      if (metaPairs.length > 0) {
        infoChildren.push(highlights);
      }
      infoCol.replaceChildren(...infoChildren);

      pdpGrid.replaceChildren(galleryEl, infoCol);
      mainContainer.replaceChildren(breadcrumbNav, pdpGrid);

      // Populate Tabs Band
      tabsBand.hidden = false;
      const tabsHeading = document.createElement('h2');
      tabsHeading.className = 'visually-hidden';
      tabsHeading.textContent = 'Product overview and reviews';
      tabsContainer.replaceChildren(tabsHeading, tabsBundle.element);

      // Populate Related Products Band
      if (categorySlug) {
        relatedBand.hidden = false;
        relatedContainer.replaceChildren(
          createSectionHeader({
            eyebrow: categoryLabel,
            title: 'Related Products',
            ctaLabel: 'View all',
            ctaHref: `#/shop?category=${encodeURIComponent(categorySlug)}`,
            ctaAriaLabel: `View all ${categoryLabel} products`,
          }),
          (() => {
            const skelGrid = document.createElement('div');
            skelGrid.className = 'v-product-grid';
            skelGrid.replaceChildren(...createProductCardSkeleton(PAGINATION.relatedLimit));
            return skelGrid;
          })(),
        );

        try {
          const related = await fetchRelatedProducts(categorySlug, product.id, PAGINATION.relatedLimit, signal);
          if (signal.aborted || requestId !== pdpRequestToken || !pdpRoot.isConnected) {
            return;
          }

          if (related.length === 0) {
            relatedBand.hidden = true;
            return;
          }

          const relatedGrid = document.createElement('div');
          relatedGrid.className = 'v-product-grid';
          relatedGrid.replaceChildren(
            ...related.map((item) => createProductCard(item, {
              wishlisted: isWishlisted(item.id),
              onAddToBag: (p) => addToCart(p, 1),
              onToggleWishlist: (id, btn) => {
                const added = toggleWishlist(id);
                syncWishlistButtonState(btn, item.title, added);
                showToast(
                  added ? `Saved "${item.title}" to wishlist.` : `Removed "${item.title}" from wishlist.`,
                  { type: 'info' },
                );
              },
            })),
          );

          relatedContainer.replaceChildren(
            createSectionHeader({
              eyebrow: categoryLabel,
              title: 'Related Products',
              ctaLabel: 'View all',
              ctaHref: `#/shop?category=${encodeURIComponent(categorySlug)}`,
              ctaAriaLabel: `View all ${categoryLabel} products`,
            }),
            relatedGrid,
          );
        } catch {
          if (pdpRoot.isConnected) {
            relatedBand.hidden = true;
          }
        }
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal.aborted || requestId !== pdpRequestToken || !pdpRoot.isConnected) {
        return;
      }

      setState({ currentProduct: null, ui: { loading: false, error: err?.message || 'Unable to load product' } });
      tabsBand.hidden = true;
      relatedBand.hidden = true;

      if (err?.status === 404) {
        document.title = `Product Unavailable | ${BRAND.title}`;
        const unavailable = createEmptyState({
          icon: 'bi-box-seam',
          title: 'Product unavailable.',
          message: 'This product could not be found or is no longer in the catalogue.',
          actionLabel: 'Back to Shop',
          actionHref: `#/${ROUTES.SHOP}`,
        });
        const h3 = unavailable.querySelector('h3');
        if (h3) {
          const h1 = document.createElement('h1');
          h1.className = 't-display-s';
          h1.textContent = h3.textContent;
          h3.replaceWith(h1);
        }
        mainContainer.replaceChildren(unavailable);
        return;
      }

      const errorCard = createErrorState({
        title: 'Something went wrong while loading this product.',
        message: 'Please check your connection and try again, or return to the shop.',
        onRetry: () => loadProduct(true),
      });
      const h3 = errorCard.querySelector('h3');
      if (h3) {
        const h1 = document.createElement('h1');
        h1.className = 't-display-s';
        h1.textContent = h3.textContent;
        h3.replaceWith(h1);
      }
      mainContainer.replaceChildren(errorCard);
    }
  };

  loadProduct();
}
