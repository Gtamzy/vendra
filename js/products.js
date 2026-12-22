/**
 * @file products.js
 * Home, Shop Catalog, and Phase 2 Internal Component Showcase views.
 * Phase 3 implements the complete API-powered Homepage.
 * Phase 4 builds out the full Shop Catalog with search, filters, sorting, and pagination.
 */

import { PAGINATION, ROUTES, SORT_OPTIONS } from './config.js';
import { getState, setState } from './state.js';
import { fetchCategories, fetchHomepageData, fetchProducts, fetchShopCatalog } from './api.js';
import { buildHash, navigate } from './router.js';
import { addToCart } from './cart.js';
import { isWishlisted, toggleWishlist } from './wishlist.js';
import {
  announce,
  applyProductImageFallback,
  createActiveFilterChips,
  createButton,
  createCategorySkeleton,
  createCategoryThumb,
  createCollectionSkeleton,
  createEditorialBanner,
  createEmptyState,
  createErrorState,
  createFilterControls,
  createProductCard,
  createProductCardSkeleton,
  createPromoBanner,
  createRatingStars,
  createSectionHeader,
  formatPrice,
  formatReadableCategory,
  openDialogDrawer,
  showToast,
} from './ui.js';

let activeHomeController = null;
let activeShopController = null;
let shopRequestToken = 0;

export const HERO_SLIDES = Object.freeze([
  {
    id: 'home-essentials',
    theme: 'sage',
    eyebrow: 'Premium Home Essentials',
    headlineStart: 'Refresh your ',
    headlineAccent: 'space.',
    copy: 'Discover thoughtful pieces that make everyday living feel a little better.',
    ctaLabel: 'Explore Collection',
    ctaHref: '#/shop',
    preferredCategories: ['home-decoration', 'furniture'],
    imageSrc: './assets/images/hero/hero-slide-home.jpg',
    imageAlt: '',
  },
  {
    id: 'season-styles',
    theme: 'cream',
    eyebrow: 'New Season Styles',
    headlineStart: 'Dress Better. ',
    headlineAccent: 'Live Bolder.',
    copy: 'Explore stylish pieces that fit your lifestyle, from work to weekend.',
    ctaLabel: 'Shop Fashion',
    ctaHref: '#/shop?category=womens-bags',
    preferredCategories: ['womens-bags', 'womens-dresses', 'tops', 'sunglasses'],
    imageSrc: './assets/images/hero/hero-slide-fashion.jpg',
    imageAlt: '',
  },
  {
    id: 'smarter-tech',
    theme: 'charcoal',
    eyebrow: 'Smarter Tech For You',
    headlineStart: 'Work. Play. ',
    headlineAccent: 'More.',
    copy: 'Upgrade your everyday with modern tech, wireless audio, and refined accessories.',
    ctaLabel: 'Shop Tech',
    ctaHref: '#/shop?category=laptops',
    preferredCategories: ['laptops', 'mobile-accessories', 'smartphones'],
    imageSrc: './assets/images/hero/hero-slide-tech.jpg',
    imageAlt: '',
  },
]);

/**
 * Shared factory creating a product card wired to cart and wishlist actions.
 * @param {Record<string, any>} product
 * @param {boolean} [eagerImage]
 * @returns {HTMLElement}
 */
function buildInteractiveProductCard(product, eagerImage = false) {
  return createProductCard(product, {
    wishlisted: isWishlisted(product.id),
    eagerImage,
    onAddToBag: (item) => {
      addToCart(item, 1);
    },
    onToggleWishlist: (id, btn) => {
      const added = toggleWishlist(id);
      btn.setAttribute('aria-pressed', String(added));
      btn.setAttribute(
        'aria-label',
        added ? `Remove ${product.title} from wishlist` : `Add ${product.title} to wishlist`,
      );
      const icon = btn.querySelector('i');
      if (icon) {
        icon.className = added ? 'bi bi-heart-fill' : 'bi bi-heart';
      }
      showToast(
        added ? `Saved "${product.title}" to wishlist.` : `Removed "${product.title}" from wishlist.`,
        { type: 'info' },
      );
    },
  });
}

/**
 * Gently reveals below-the-fold sections on scroll when reduced motion is not active.
 * Sections default to visible if IntersectionObserver is missing or motion is reduced.
 * @param {HTMLElement} root
 */
function observeScrollReveals(root) {
  const targets = root.querySelectorAll?.('.v-reveal');
  if (!targets || targets.length === 0) {
    return;
  }

  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  if (reducedMotion || typeof IntersectionObserver === 'undefined') {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.remove('is-pending');
          entry.target.classList.add('is-revealed');
          observer.unobserve(entry.target);
        }
      }
    },
    { threshold: 0.06, rootMargin: '0px 0px -24px 0px' },
  );

  for (const el of targets) {
    el.classList.add('is-pending');
    observer.observe(el);
  }
}

/**
 * Builds the horizontally snapping Hero promotional carousel with arrow/dot navigation,
 * reduced-motion safe autoplay, and live polite screen-reader slide status updates.
 * @param {AbortSignal} signal
 * @returns {{ element: HTMLElement, syncCategoryLinks: (categories: Array<{ slug: string }>) => void }}
 */
export function buildHeroCarousel(signal) {
  const carousel = document.createElement('section');
  carousel.className = 'v-hero-carousel';
  carousel.setAttribute('aria-roledescription', 'carousel');
  carousel.setAttribute('aria-label', 'Featured collections and campaigns');

  // Controls before track in DOM order per accessibility guidelines
  const controls = document.createElement('div');
  controls.className = 'v-hero-carousel__controls';

  const prevBtn = document.createElement('button');
  prevBtn.type = 'button';
  prevBtn.className = 'v-hero-carousel__arrow v-hero-carousel__arrow--prev';
  prevBtn.setAttribute('aria-label', 'Previous slide');
  const prevIcon = document.createElement('i');
  prevIcon.className = 'bi bi-chevron-left';
  prevIcon.setAttribute('aria-hidden', 'true');
  prevBtn.appendChild(prevIcon);

  const nextBtn = document.createElement('button');
  nextBtn.type = 'button';
  nextBtn.className = 'v-hero-carousel__arrow v-hero-carousel__arrow--next';
  nextBtn.setAttribute('aria-label', 'Next slide');
  const nextIcon = document.createElement('i');
  nextIcon.className = 'bi bi-chevron-right';
  nextIcon.setAttribute('aria-hidden', 'true');
  nextBtn.appendChild(nextIcon);

  controls.replaceChildren(prevBtn, nextBtn);

  const track = document.createElement('div');
  track.className = 'v-hero-carousel__track';
  track.setAttribute('tabindex', '0');
  track.setAttribute('role', 'group');
  track.setAttribute('aria-label', 'Promotional slides');

  const markersNav = document.createElement('nav');
  markersNav.className = 'v-hero-carousel__markers';
  markersNav.setAttribute('aria-label', 'Choose a slide');

  const statusRegion = document.createElement('p');
  statusRegion.className = 'visually-hidden';
  statusRegion.setAttribute('role', 'status');
  statusRegion.setAttribute('aria-live', 'polite');

  const slideEls = [];
  const markerBtns = [];
  const ctaAnchors = [];

  HERO_SLIDES.forEach((slide, idx) => {
    const slideEl = document.createElement('div');
    slideEl.className = `v-hero-carousel__slide v-hero-carousel__slide--${slide.theme || 'sage'}`;
    slideEl.setAttribute('role', 'group');
    slideEl.setAttribute('aria-roledescription', 'slide');
    slideEl.setAttribute('aria-label', `${idx + 1} of ${HERO_SLIDES.length}`);
    slideEl.dataset.markerName = `${slide.eyebrow}`;

    const bgImg = document.createElement('img');
    bgImg.className = 'v-hero-carousel__bg';
    bgImg.src = slide.imageSrc;
    bgImg.alt = slide.imageAlt;
    bgImg.width = 1440;
    bgImg.height = 580;
    if (idx === 0) {
      bgImg.loading = 'eager';
      bgImg.setAttribute('fetchpriority', 'high');
    } else {
      bgImg.loading = 'lazy';
      bgImg.setAttribute('fetchpriority', 'low');
    }

    const scrim = document.createElement('div');
    scrim.className = 'v-hero-carousel__scrim';
    scrim.setAttribute('aria-hidden', 'true');

    const container = document.createElement('div');
    container.className = 'vendra-container v-hero-carousel__container';

    const content = document.createElement('div');
    content.className = 'v-hero-carousel__content';

    const eyebrow = document.createElement('span');
    eyebrow.className = 'v-hero-carousel__eyebrow';
    eyebrow.textContent = slide.eyebrow;

    // Single H1 on Slide 1; H2 styled as Display L on subsequent slides
    const titleEl = document.createElement(idx === 0 ? 'h1' : 'h2');
    titleEl.className = 't-display-l v-hero-carousel__title';
    if (slide.headlineAccent) {
      const accent = document.createElement('span');
      accent.className = 'v-hero-carousel__accent';
      accent.textContent = slide.headlineAccent;
      titleEl.append(slide.headlineStart, accent);
    } else if (slide.headlineEm) {
      const em = document.createElement('em');
      em.textContent = slide.headlineEm;
      titleEl.append(slide.headlineStart, em);
    } else {
      titleEl.textContent = slide.headlineStart;
    }

    const copy = document.createElement('p');
    copy.className = 't-body-l v-hero-carousel__copy';
    copy.textContent = slide.copy;

    const actions = document.createElement('div');
    actions.className = 'v-hero-carousel__actions';

    const primaryCta = createButton({
      label: slide.ctaLabel,
      variant: 'filled',
      size: 'lg',
      iconEnd: 'bi-arrow-right',
      iconNudge: true,
      href: slide.ctaHref,
    });
    ctaAnchors.push({ slide, anchor: primaryCta });
    actions.appendChild(primaryCta);

    content.replaceChildren(eyebrow, titleEl, copy, actions);
    container.appendChild(content);
    slideEl.replaceChildren(bgImg, scrim, container);
    slideEls.push(slideEl);
    track.appendChild(slideEl);

    const marker = document.createElement('button');
    marker.type = 'button';
    marker.className = 'v-hero-carousel__dot';
    marker.setAttribute('aria-label', `Slide ${idx + 1}: ${slide.eyebrow}`);
    if (idx === 0) {
      marker.setAttribute('aria-current', 'true');
    }
    markerBtns.push(marker);
    markersNav.appendChild(marker);
  });

  carousel.replaceChildren(controls, track, statusRegion, markersNav);

  // Interactive Scroll & State Synchronization
  let settledIndex = 0;
  let pendingTarget = null;
  let manualChangePending = false;
  let rafId = 0;
  let settleTimer = null;
  let safetyTimer = null;
  let autoTimer = null;
  let isPaused = false;

  const isReducedMotion = () => typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const updateMarkerSelection = (activeIdx) => {
    markerBtns.forEach((btn, idx) => {
      if (idx === activeIdx) {
        btn.setAttribute('aria-current', 'true');
      } else {
        btn.removeAttribute('aria-current');
      }
    });
  };

  const getNearestSlideIndex = () => {
    const trackWidth = track.clientWidth || slideEls[0]?.offsetWidth || 1;
    const scrollPos = Number(track.scrollLeft) || 0;
    let bestIdx = 0;
    let bestDist = Infinity;
    for (let i = 0; i < slideEls.length; i += 1) {
      const slideLeft = slideEls[i].offsetLeft || (i * trackWidth);
      const dist = Math.abs(slideLeft - scrollPos);
      if (dist < bestDist) {
        bestDist = dist;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const handleSettle = (explicitIndex) => {
    const nextIdx = explicitIndex !== undefined ? explicitIndex : getNearestSlideIndex();
    const changed = nextIdx !== settledIndex;
    settledIndex = nextIdx;
    pendingTarget = null;
    updateMarkerSelection(settledIndex);

    if (changed && manualChangePending) {
      statusRegion.textContent = `Slide ${settledIndex + 1} of ${HERO_SLIDES.length}: ${HERO_SLIDES[settledIndex].eyebrow}`;
    }
    manualChangePending = false;
  };

  const goToSlide = (targetIdx, { manual = false } = {}) => {
    const total = slideEls.length;
    if (total === 0) return;

    const normalized = ((targetIdx % total) + total) % total;
    pendingTarget = normalized;
    if (manual) {
      manualChangePending = true;
    }
    updateMarkerSelection(normalized);

    const trackWidth = track.clientWidth || 1;
    const targetLeft = slideEls[normalized].offsetLeft || (normalized * trackWidth);
    const reduced = isReducedMotion();

    if (typeof track.scrollTo === 'function') {
      track.scrollTo({ left: targetLeft, behavior: reduced ? 'auto' : 'smooth' });
    } else {
      track.scrollLeft = targetLeft;
    }

    if (safetyTimer) {
      window.clearTimeout(safetyTimer);
    }
    safetyTimer = window.setTimeout(() => {
      if (pendingTarget === normalized) {
        handleSettle(normalized);
      }
    }, reduced ? 20 : 650);
  };

  prevBtn.addEventListener('click', () => {
    const base = pendingTarget !== null ? pendingTarget : settledIndex;
    goToSlide(base - 1, { manual: true });
  });

  nextBtn.addEventListener('click', () => {
    const base = pendingTarget !== null ? pendingTarget : settledIndex;
    goToSlide(base + 1, { manual: true });
  });

  markerBtns.forEach((marker, idx) => {
    marker.addEventListener('click', () => {
      goToSlide(idx, { manual: true });
    });
  });

  track.addEventListener('scroll', () => {
    if (pendingTarget === null && !rafId) {
      rafId = window.requestAnimationFrame(() => {
        rafId = 0;
        updateMarkerSelection(getNearestSlideIndex());
      });
    }

    if (!('onscrollend' in window)) {
      if (settleTimer) {
        window.clearTimeout(settleTimer);
      }
      settleTimer = window.setTimeout(() => handleSettle(), 140);
    }
  }, { passive: true });

  if ('onscrollend' in window) {
    track.addEventListener('scrollend', () => handleSettle());
  }

  // Respectful Auto-Advance (Pauses on Hover, Focus, Hidden Tab, or Reduced Motion)
  const startAutoplay = () => {
    if (
      autoTimer
      || isReducedMotion()
      || HERO_SLIDES.length <= 1
      || typeof window.setInterval !== 'function'
    ) {
      return;
    }
    autoTimer = window.setInterval(() => {
      if (isPaused || document.hidden || !carousel.isConnected) {
        return;
      }
      const base = pendingTarget !== null ? pendingTarget : settledIndex;
      goToSlide(base + 1, { manual: false });
    }, 6000);
  };

  const pauseAutoplay = () => {
    isPaused = true;
  };
  const resumeAutoplay = () => {
    isPaused = false;
  };

  carousel.addEventListener?.('mouseenter', pauseAutoplay);
  carousel.addEventListener?.('mouseleave', resumeAutoplay);
  carousel.addEventListener?.('focusin', pauseAutoplay);
  carousel.addEventListener?.('focusout', () => {
    if (!carousel.contains?.(document.activeElement)) {
      resumeAutoplay();
    }
  });
  carousel.addEventListener?.('touchstart', pauseAutoplay, { passive: true });

  const handleVisibility = () => {
    isPaused = Boolean(document.hidden);
  };
  document.addEventListener?.('visibilitychange', handleVisibility);

  startAutoplay();

  signal?.addEventListener('abort', () => {
    if (autoTimer) {
      window.clearInterval(autoTimer);
      autoTimer = null;
    }
    if (settleTimer) {
      window.clearTimeout(settleTimer);
    }
    if (safetyTimer) {
      window.clearTimeout(safetyTimer);
    }
    if (rafId && typeof window.cancelAnimationFrame === 'function') {
      window.cancelAnimationFrame(rafId);
    }
    document.removeEventListener?.('visibilitychange', handleVisibility);
  }, { once: true });

  const syncCategoryLinks = (categories = []) => {
    if (!Array.isArray(categories) || categories.length === 0) {
      return;
    }
    const availableSlugs = new Set(categories.map((c) => c.slug));
    for (const entry of ctaAnchors) {
      const prefs = entry.slide.preferredCategories;
      if (Array.isArray(prefs) && prefs.length > 0) {
        const matched = prefs.find((slug) => availableSlugs.has(slug));
        entry.anchor.href = matched
          ? `#/shop?category=${encodeURIComponent(matched)}`
          : '#/shop?sort=rating-desc';
      }
    }
  };

  return {
    element: carousel,
    syncCategoryLinks,
  };
}

/**
 * Builds the Featured Collections strip from live API categories.
 * @param {Array<{ slug: string, name: string, image?: string, sampleTitle?: string }>} collections
 * @returns {HTMLElement[]}
 */
function buildCollectionCards(collections) {
  return collections.map((cat) => {
    const card = document.createElement('a');
    card.className = 'v-collection-card';
    card.href = `#/shop?category=${encodeURIComponent(cat.slug)}`;

    const media = document.createElement('div');
    media.className = 'v-collection-card__media';

    const img = document.createElement('img');
    img.className = 'v-collection-card__img';
    img.src = cat.image || '';
    img.alt = '';
    img.width = 240;
    img.height = 180;
    img.loading = 'lazy';
    applyProductImageFallback(img, 'v-product-card__img--fallback');
    media.appendChild(img);

    const footer = document.createElement('div');
    footer.className = 'v-collection-card__footer';

    const textWrap = document.createElement('div');
    const title = document.createElement('h3');
    title.className = 't-title';
    title.textContent = cat.name;

    const sub = document.createElement('p');
    sub.className = 't-body-s t-muted';
    sub.textContent = 'Explore collection';
    textWrap.replaceChildren(title, sub);

    const arrow = document.createElement('i');
    arrow.className = 'bi bi-arrow-right v-collection-card__arrow';
    arrow.setAttribute('aria-hidden', 'true');

    footer.replaceChildren(textWrap, arrow);
    card.replaceChildren(media, footer);
    return card;
  });
}

/**
 * Renders the complete Phase 3 Homepage with live DummyJSON data,
 * alternating surface rhythm, skeletons, and graceful error recovery.
 * @param {HTMLElement} container
 */
export function renderHomeView(container) {
  activeHomeController?.abort();
  activeHomeController = new AbortController();
  const { signal } = activeHomeController;

  // 1. Hero Promotional Carousel Band
  const heroCarousel = buildHeroCarousel(signal);
  heroCarousel.syncCategoryLinks(getState().categories);
  const heroBand = heroCarousel.element;

  // 2. Category Discovery Band (White)
  const categoryBand = document.createElement('section');
  categoryBand.className = 'section-band section-band--white v-reveal';
  const categoryContainer = document.createElement('div');
  categoryContainer.className = 'vendra-container';
  categoryContainer.appendChild(createSectionHeader({
    eyebrow: 'Browse Categories',
    title: 'Discover by category',
    ctaLabel: 'View all',
    ctaHref: '#/shop',
    ctaAriaLabel: 'View all categories',
  }));
  const categoryStrip = document.createElement('div');
  categoryStrip.className = 'v-category-strip';
  categoryStrip.replaceChildren(...createCategorySkeleton(8));
  categoryContainer.appendChild(categoryStrip);
  categoryBand.appendChild(categoryContainer);

  // 3. Featured Row Band (Ivory)
  const featuredBand = document.createElement('section');
  featuredBand.className = 'section-band section-band--ivory v-reveal';
  const featuredContainer = document.createElement('div');
  featuredContainer.className = 'vendra-container';
  featuredContainer.appendChild(createSectionHeader({
    eyebrow: 'Curated Selection',
    title: 'Featured',
    ctaLabel: 'View all',
    ctaHref: '#/shop',
    ctaAriaLabel: 'View all featured products',
  }));
  const featuredGrid = document.createElement('div');
  featuredGrid.className = 'v-product-grid';
  featuredGrid.replaceChildren(...createProductCardSkeleton(4));
  featuredContainer.appendChild(featuredGrid);
  featuredBand.appendChild(featuredContainer);

  // 4. Two Lifestyle Editorial Promo Banners Band (White)
  const promoPairBand = document.createElement('section');
  promoPairBand.className = 'section-band section-band--white v-reveal';
  const promoPairContainer = document.createElement('div');
  promoPairContainer.className = 'vendra-container';
  const promoPairGrid = document.createElement('div');
  promoPairGrid.className = 'v-promo-pair';
  promoPairGrid.replaceChildren(
    createEditorialBanner({
      eyebrow: 'EVERYDAY ESSENTIALS',
      title: 'Refresh your space.',
      description: 'Discover thoughtful pieces that make everyday living feel a little better.',
      ctaLabel: 'Explore Collection',
      ctaHref: '#/shop',
      variant: 'sage',
      imageSrc: './assets/images/banners/banner-everyday-essentials.jpg',
      imageAlt: '',
    }),
    createEditorialBanner({
      eyebrow: 'COMMUNITY PICKS',
      title: 'Little details. Big difference.',
      description: 'Explore customer favourites and highly rated finds across the catalogue.',
      ctaLabel: 'Shop Top Rated',
      ctaHref: '#/shop?sort=rating-desc',
      variant: 'cream',
      imageSrc: './assets/images/banners/banner-community-picks.jpg',
      imageAlt: '',
    }),
  );
  promoPairContainer.appendChild(promoPairGrid);
  promoPairBand.appendChild(promoPairContainer);

  // 5. Top Rated Row Band (Ivory)
  const topRatedBand = document.createElement('section');
  topRatedBand.className = 'section-band section-band--ivory v-reveal';
  const topRatedContainer = document.createElement('div');
  topRatedContainer.className = 'vendra-container';
  topRatedContainer.appendChild(createSectionHeader({
    eyebrow: 'Sorted by Rating',
    title: 'Top Rated',
    ctaLabel: 'View all',
    ctaHref: '#/shop?sort=rating-desc',
    ctaAriaLabel: 'View all top rated products',
  }));
  const topRatedGrid = document.createElement('div');
  topRatedGrid.className = 'v-product-grid';
  topRatedGrid.replaceChildren(...createProductCardSkeleton(4));
  topRatedContainer.appendChild(topRatedGrid);
  topRatedBand.appendChild(topRatedContainer);

  // 6. Featured Collections Strip (White)
  const collectionsBand = document.createElement('section');
  collectionsBand.className = 'section-band section-band--white v-reveal';
  const collectionsContainer = document.createElement('div');
  collectionsContainer.className = 'vendra-container';
  collectionsContainer.appendChild(createSectionHeader({
    eyebrow: 'Departments',
    title: 'Featured Collections',
    ctaLabel: 'View all',
    ctaHref: '#/shop',
    ctaAriaLabel: 'View all collections',
  }));
  const collectionsGrid = document.createElement('div');
  collectionsGrid.className = 'v-collections-grid';
  collectionsGrid.replaceChildren(...createCollectionSkeleton(4));
  collectionsContainer.appendChild(collectionsGrid);
  collectionsBand.appendChild(collectionsContainer);

  // 7. Best Value Row Band (Ivory)
  const bestValueBand = document.createElement('section');
  bestValueBand.className = 'section-band section-band--ivory v-reveal';
  const bestValueContainer = document.createElement('div');
  bestValueContainer.className = 'vendra-container';
  bestValueContainer.appendChild(createSectionHeader({
    eyebrow: 'Highest Savings',
    title: 'Best Value',
    ctaLabel: 'View all',
    ctaHref: '#/shop',
    ctaAriaLabel: 'View all best value products',
  }));
  const bestValueGrid = document.createElement('div');
  bestValueGrid.className = 'v-product-grid';
  bestValueGrid.replaceChildren(...createProductCardSkeleton(4));
  bestValueContainer.appendChild(bestValueGrid);
  bestValueBand.appendChild(bestValueContainer);

  // 8. Full-Bleed Blue (#3478C5) Editorial Promo Section (The Vendra Standard)
  const editorialPromoBand = document.createElement('section');
  editorialPromoBand.className = 'section-band section-band--blue v-reveal';
  const editorialContainer = document.createElement('div');
  editorialContainer.className = 'vendra-container';
  const editorialInner = document.createElement('div');
  editorialInner.className = 'v-editorial-promo';

  const edEyebrow = document.createElement('p');
  edEyebrow.className = 't-label-s v-editorial-promo__eyebrow';
  edEyebrow.textContent = 'The Vendra Standard';

  const edHeading = document.createElement('h2');
  edHeading.className = 't-display-m';
  edHeading.textContent = 'Quality worth discovering.';

  const edCopy = document.createElement('p');
  edCopy.className = 't-body-l v-editorial-promo__copy';
  edCopy.textContent = 'Browse a calm, structured catalogue built to help you compare details, save favorites, and find pieces made for daily living.';

  const edCta = createButton({
    label: 'Explore the Collection',
    variant: 'filled',
    size: 'lg',
    iconEnd: 'bi-arrow-right',
    iconNudge: true,
    href: '#/shop',
  });
  editorialInner.replaceChildren(edEyebrow, edHeading, edCopy, edCta);
  editorialContainer.appendChild(editorialInner);
  editorialPromoBand.appendChild(editorialContainer);

  // 9. Brand Value Strip (Ivory)
  const valueBand = document.createElement('section');
  valueBand.className = 'section-band section-band--ivory v-reveal';
  const valueContainer = document.createElement('div');
  valueContainer.className = 'vendra-container';

  const valueHeader = document.createElement('div');
  valueHeader.className = 'text-center mb-5';
  const valEyebrow = document.createElement('p');
  valEyebrow.className = 't-label-s t-muted mb-2';
  valEyebrow.textContent = 'Philosophy';
  const valHeading = document.createElement('h2');
  valHeading.className = 't-display-s';
  valHeading.textContent = 'Thoughtfully selected. Effortlessly discovered.';
  valueHeader.replaceChildren(valEyebrow, valHeading);

  const valueGrid = document.createElement('div');
  valueGrid.className = 'v-value-grid';
  const valuePillars = [
    {
      icon: 'bi-compass',
      title: 'Curated Multi-Category',
      desc: 'Explore skincare, apparel, electronics, and home items across one cohesive storefront.',
    },
    {
      icon: 'bi-card-checklist',
      title: 'Transparent Product Info',
      desc: 'Inspect pricing, discount percentages, stock status, and real API customer reviews.',
    },
    {
      icon: 'bi-sliders2',
      title: 'Calm Search & Bag',
      desc: 'Filter by category, price, or rating and keep your bag and wishlist saved locally.',
    },
  ];

  for (const pillar of valuePillars) {
    const item = document.createElement('div');
    item.className = 'v-value-item';

    const iconWrap = document.createElement('div');
    iconWrap.className = 'v-value-item__icon';
    iconWrap.setAttribute('aria-hidden', 'true');
    const iconEl = document.createElement('i');
    iconEl.className = `bi ${pillar.icon}`;
    iconWrap.appendChild(iconEl);

    const title = document.createElement('h3');
    title.className = 't-title';
    title.textContent = pillar.title;

    const desc = document.createElement('p');
    desc.className = 't-body-m t-muted';
    desc.textContent = pillar.desc;

    item.replaceChildren(iconWrap, title, desc);
    valueGrid.appendChild(item);
  }

  valueContainer.replaceChildren(valueHeader, valueGrid);
  valueBand.appendChild(valueContainer);

  container.replaceChildren(
    heroBand,
    categoryBand,
    featuredBand,
    promoPairBand,
    topRatedBand,
    collectionsBand,
    bestValueBand,
    editorialPromoBand,
    valueBand,
  );

  observeScrollReveals(container);

  // Hydrate live DummyJSON data
  const hydrateHomepage = async (forceRefresh = false) => {
    try {
      const data = await fetchHomepageData({ signal, forceRefresh });
      if (signal.aborted || !heroBand.isConnected) {
        return;
      }

      if (data.categories.length > 0) {
        setState({ categories: data.categories });
        heroCarousel.syncCategoryLinks(data.categories);
      }

      categoryStrip.className = 'v-category-strip';
      if (data.discoveryCategories.length > 0) {
        categoryStrip.replaceChildren(
          ...data.discoveryCategories.map((cat) => createCategoryThumb(cat, { eagerImage: true })),
        );
      } else {
        categoryStrip.className = '';
        categoryStrip.replaceChildren(createEmptyState({
          icon: 'bi-grid',
          title: 'No categories available',
          message: 'Browse all available items in the shop.',
          actionLabel: 'Go to Shop',
          actionHref: '#/shop',
        }));
      }

      featuredGrid.className = 'v-product-grid';
      featuredGrid.replaceChildren(
        ...data.featured.map((product) => buildInteractiveProductCard(product, true)),
      );

      topRatedGrid.className = 'v-product-grid';
      topRatedGrid.replaceChildren(
        ...data.topRated.map((product) => buildInteractiveProductCard(product)),
      );

      bestValueGrid.className = 'v-product-grid';
      bestValueGrid.replaceChildren(
        ...data.bestValue.map((product) => buildInteractiveProductCard(product)),
      );

      collectionsGrid.className = 'v-collections-grid';
      collectionsGrid.replaceChildren(...buildCollectionCards(data.collectionCategories));
    } catch (err) {
      if (err?.name === 'AbortError' || signal.aborted || !heroBand.isConnected) {
        return;
      }

      const retryHandler = () => {
        categoryBand.hidden = false;
        topRatedBand.hidden = false;
        collectionsBand.hidden = false;
        bestValueBand.hidden = false;
        categoryStrip.className = 'v-category-strip';
        categoryStrip.replaceChildren(...createCategorySkeleton(8));
        featuredGrid.className = 'v-product-grid';
        featuredGrid.replaceChildren(...createProductCardSkeleton(4));
        topRatedGrid.className = 'v-product-grid';
        topRatedGrid.replaceChildren(...createProductCardSkeleton(4));
        bestValueGrid.className = 'v-product-grid';
        bestValueGrid.replaceChildren(...createProductCardSkeleton(4));
        collectionsGrid.className = 'v-collections-grid';
        collectionsGrid.replaceChildren(...createCollectionSkeleton(4));
        hydrateHomepage(true);
      };

      categoryBand.hidden = true;
      topRatedBand.hidden = true;
      collectionsBand.hidden = true;
      bestValueBand.hidden = true;

      featuredGrid.className = '';
      featuredGrid.replaceChildren(createErrorState({
        title: 'Something went wrong while loading products.',
        message: 'We could not reach the DummyJSON catalogue right now. Please try again.',
        onRetry: retryHandler,
      }));
    }
  };

  hydrateHomepage();
}

/**
 * Phase 2 Internal Component Showcase (#/components) for reviewing every shared component.
 * Will be hidden/removed once final views are complete.
 * @param {HTMLElement} container
 */
export function renderComponentsShowcaseView(container) {
  const introBand = document.createElement('section');
  introBand.className = 'section-band section-band--ivory';
  const introInner = document.createElement('div');
  introInner.className = 'vendra-container';

  const eyebrow = document.createElement('p');
  eyebrow.className = 't-label-s t-muted mb-2';
  eyebrow.textContent = 'Internal Review Route · #/components';

  const h1 = document.createElement('h1');
  h1.className = 't-display-m mb-3';
  const h1Em = document.createElement('em');
  h1Em.textContent = 'Components';
  h1.append('Vendra Shared ', h1Em);

  const lead = document.createElement('p');
  lead.className = 't-body-l t-muted mb-4';
  lead.textContent = 'Review every Phase 2 component across desktop, tablet, and mobile: buttons, fields, chips, ratings, circular categories, product cards, promo tiles, filter sidebar & drawer, toasts, skeletons, and empty/error states.';

  introInner.replaceChildren(eyebrow, h1, lead);
  introBand.replaceChildren(introInner);

  // Band 1 (White): Buttons & Icon Controls
  const buttonsBand = document.createElement('section');
  buttonsBand.className = 'section-band section-band--white';
  const buttonsInner = document.createElement('div');
  buttonsInner.className = 'vendra-container';
  buttonsInner.appendChild(createSectionHeader({
    eyebrow: '01 · Actions',
    title: 'Buttons & Interactive Controls',
    subtitle: 'Filled (Orange 500 + Charcoal), Tonal (Soft Peach), Outlined, Text, Loading, Disabled, and Icon controls.',
  }));

  const btnRow = document.createElement('div');
  btnRow.className = 'd-flex flex-wrap align-items-center gap-3 mb-4';

  const loadingBtn = createButton({
    label: 'Click for Loading State',
    variant: 'filled',
    iconStart: 'bi-bag-plus',
    onClick: () => {
      loadingBtn.classList.add('is-loading');
      loadingBtn.disabled = true;
      loadingBtn.setAttribute('aria-busy', 'true');
      loadingBtn.replaceChildren(
        Object.assign(document.createElement('span'), { className: 'v-btn__spinner' }),
        Object.assign(document.createElement('span'), { textContent: 'Adding...' }),
      );
      window.setTimeout(() => {
        const fresh = createButton({
          label: 'Added! Click Again',
          variant: 'filled',
          iconStart: 'bi-check2',
          onClick: () => showToast('Button action triggered.', { type: 'success' }),
        });
        loadingBtn.replaceWith(fresh);
      }, 1200);
    },
  });

  const tonalBtn = createButton({
    label: 'Tonal Action',
    variant: 'tonal',
    iconEnd: 'bi-arrow-right',
    iconNudge: true,
    onClick: () => showToast('Tonal button clicked.', { type: 'info' }),
  });

  const outlinedBtn = createButton({
    label: 'Outlined Button',
    variant: 'outlined',
  });

  const textBtn = createButton({
    label: 'Text Action',
    variant: 'text',
    iconEnd: 'bi-arrow-right',
    iconNudge: true,
    href: '#/shop',
  });

  const disabledBtn = createButton({
    label: 'Disabled',
    variant: 'filled',
    disabled: true,
  });

  const heartDemo = document.createElement('button');
  heartDemo.type = 'button';
  heartDemo.className = 'v-icon-btn v-icon-btn--surface';
  heartDemo.setAttribute('aria-pressed', 'false');
  heartDemo.setAttribute('aria-label', 'Toggle sample favorite');
  const heartIcon = document.createElement('i');
  heartIcon.className = 'bi bi-heart';
  heartIcon.setAttribute('aria-hidden', 'true');
  heartDemo.appendChild(heartIcon);
  heartDemo.addEventListener('click', () => {
    const active = heartDemo.getAttribute('aria-pressed') === 'true';
    heartDemo.setAttribute('aria-pressed', String(!active));
    heartIcon.className = !active ? 'bi bi-heart-fill' : 'bi bi-heart';
  });

  btnRow.replaceChildren(loadingBtn, tonalBtn, outlinedBtn, textBtn, disabledBtn, heartDemo);

  const ratingShowcase = document.createElement('div');
  ratingShowcase.className = 'd-flex flex-wrap align-items-center gap-4 pt-3 border-top';
  ratingShowcase.append(
    createRatingStars(4.8, { count: 24 }),
    createRatingStars(3.5, { count: 9 }),
    createRatingStars(2.0, { count: 3 }),
  );

  buttonsInner.append(btnRow, ratingShowcase);
  buttonsBand.replaceChildren(buttonsInner);

  // Band 2 (Ivory): Text Fields, Validation & Chips
  const formsBand = document.createElement('section');
  formsBand.className = 'section-band section-band--ivory';
  const formsInner = document.createElement('div');
  formsInner.className = 'vendra-container';
  formsInner.appendChild(createSectionHeader({
    eyebrow: '02 · Inputs & Chips',
    title: 'Form Fields, Validation & Filter Chips',
    subtitle: '48px accessible inputs with visible labels, focus rings, icon + text errors, and Soft Peach selection chips.',
  }));

  const formGrid = document.createElement('div');
  formGrid.className = 'row g-4 mb-4';

  const col1 = document.createElement('div');
  col1.className = 'col-12 col-md-4';
  const f1 = document.createElement('div');
  f1.className = 'v-field';
  const l1 = document.createElement('label');
  l1.className = 'v-label';
  l1.htmlFor = 'showcase-name';
  l1.textContent = 'Full Name';
  const i1 = document.createElement('input');
  i1.id = 'showcase-name';
  i1.className = 'v-input';
  i1.type = 'text';
  i1.placeholder = 'Adaeze Okafor';
  const h1Hint = document.createElement('span');
  h1Hint.className = 'v-field-hint';
  h1Hint.textContent = 'Default input state with 3:1+ control border.';
  f1.replaceChildren(l1, i1, h1Hint);
  col1.appendChild(f1);

  const col2 = document.createElement('div');
  col2.className = 'col-12 col-md-4';
  const f2 = document.createElement('div');
  f2.className = 'v-field';
  const l2 = document.createElement('label');
  l2.className = 'v-label';
  l2.htmlFor = 'showcase-email-error';
  const reqStar = document.createElement('span');
  reqStar.className = 'v-label__req';
  reqStar.setAttribute('aria-hidden', 'true');
  reqStar.textContent = '*';
  l2.append('Email Address ', reqStar);

  const i2 = document.createElement('input');
  i2.id = 'showcase-email-error';
  i2.className = 'v-input';
  i2.type = 'email';
  i2.value = 'invalid-email';
  i2.setAttribute('aria-invalid', 'true');
  i2.setAttribute('aria-describedby', 'showcase-email-err-msg');
  const errMsg = document.createElement('span');
  errMsg.id = 'showcase-email-err-msg';
  errMsg.className = 'v-field-error';
  const errIcon = document.createElement('i');
  errIcon.className = 'bi bi-exclamation-circle-fill';
  errIcon.setAttribute('aria-hidden', 'true');
  const errText = document.createElement('span');
  errText.textContent = 'Enter a valid email address (e.g., name@domain.com).';
  errMsg.replaceChildren(errIcon, errText);
  f2.replaceChildren(l2, i2, errMsg);
  col2.appendChild(f2);

  const col3 = document.createElement('div');
  col3.className = 'col-12 col-md-4';
  const f3 = document.createElement('div');
  f3.className = 'v-field';
  const l3 = document.createElement('label');
  l3.className = 'v-label';
  l3.htmlFor = 'showcase-sort';
  l3.textContent = 'Sort Catalogue';
  const sel = document.createElement('select');
  sel.id = 'showcase-sort';
  sel.className = 'v-select';
  for (const opt of ['Featured', 'Price: Low to High', 'Price: High to Low', 'Highest Rated']) {
    const o = document.createElement('option');
    o.textContent = opt;
    sel.appendChild(o);
  }
  f3.replaceChildren(l3, sel);
  col3.appendChild(f3);

  formGrid.replaceChildren(col1, col2, col3);

  const chipRow = document.createElement('div');
  chipRow.className = 'd-flex flex-wrap align-items-center gap-2';
  for (const label of ['Selected Chip', 'Unselected Chip', 'Minimalist']) {
    const chip = document.createElement('button');
    chip.type = 'button';
    const selected = label === 'Selected Chip';
    chip.className = `v-chip${selected ? ' is-selected' : ''}`;
    chip.setAttribute('aria-pressed', String(selected));
    chip.textContent = label;
    chip.addEventListener('click', () => {
      const next = chip.getAttribute('aria-pressed') !== 'true';
      chip.setAttribute('aria-pressed', String(next));
      chip.classList.toggle('is-selected', next);
    });
    chipRow.appendChild(chip);
  }

  formsInner.append(formGrid, chipRow);
  formsBand.replaceChildren(formsInner);

  // Band 3 (White): Circular Categories & Live Product Cards from DummyJSON
  const commerceBand = document.createElement('section');
  commerceBand.className = 'section-band section-band--white';
  const commerceInner = document.createElement('div');
  commerceInner.className = 'vendra-container';

  commerceInner.appendChild(createSectionHeader({
    eyebrow: '03 · Discovery',
    title: 'Circular Category Thumbnails',
    subtitle: 'Loaded live from DummyJSON API with Soft Peach hover state and Vendra fallback icon.',
    ctaLabel: 'View all',
    ctaHref: '#/shop',
  }));

  const categoriesOutlet = document.createElement('div');
  categoriesOutlet.className = 'v-showcase-categories mb-5';
  categoriesOutlet.replaceChildren(...createCategorySkeleton(6));
  commerceInner.appendChild(categoriesOutlet);

  commerceInner.appendChild(createSectionHeader({
    eyebrow: '04 · Product Grid',
    title: 'Product Cards',
    subtitle: '4:5 Warm Stone media stage, wishlist toggle, discount pill, hover/touch quick Add to bag, and tabular prices.',
    ctaLabel: 'View all',
    ctaHref: '#/shop',
  }));

  const cardsOutlet = document.createElement('div');
  cardsOutlet.className = 'v-showcase-grid-cards';
  cardsOutlet.replaceChildren(...createProductCardSkeleton(4));
  commerceInner.appendChild(cardsOutlet);
  commerceBand.replaceChildren(commerceInner);

  // Band 4 (Ivory): Promo Banner Tiles
  const promoBand = document.createElement('section');
  promoBand.className = 'section-band section-band--ivory';
  const promoInner = document.createElement('div');
  promoInner.className = 'vendra-container';
  promoInner.appendChild(createSectionHeader({
    eyebrow: '05 · Editorial Banners',
    title: 'Promo Banner Tiles',
    subtitle: 'Two-column Warm Stone & Soft Peach promo banners inspired by the moodboard.',
  }));

  const promoRow = document.createElement('div');
  promoRow.className = 'row g-4';
  const pCol1 = document.createElement('div');
  pCol1.className = 'col-12 col-lg-6';
  pCol1.appendChild(createPromoBanner({
    eyebrow: 'Curated Edit',
    title: 'Quality worth discovering.',
    description: 'Clean design and everyday utility across our core collections.',
    ctaLabel: 'Explore Collection',
    ctaHref: '#/shop',
    variant: 'peach',
  }));

  const pCol2 = document.createElement('div');
  pCol2.className = 'col-12 col-lg-6';
  pCol2.appendChild(createPromoBanner({
    eyebrow: 'Best Value',
    title: 'Thoughtful essentials.',
    description: 'Browse our highest-rated products selected straight from the catalogue.',
    ctaLabel: 'Browse Top Rated',
    ctaHref: '#/shop?sort=rating-desc',
    variant: 'stone',
  }));

  promoRow.replaceChildren(pCol1, pCol2);
  promoInner.appendChild(promoRow);
  promoBand.replaceChildren(promoInner);

  // Band 5 (White): Filter Sidebar, Active Chips & Filter Drawer
  const filterBand = document.createElement('section');
  filterBand.className = 'section-band section-band--white';
  const filterInner = document.createElement('div');
  filterInner.className = 'vendra-container';
  filterInner.appendChild(createSectionHeader({
    eyebrow: '06 · Filtering',
    title: 'Filter Sidebar, Active Chips & Drawer',
    subtitle: 'Shared filter control module renders inside the desktop sidebar and mobile <dialog> drawer.',
  }));

  let showcaseFilters = {
    category: '',
    minPrice: '10',
    maxPrice: '150',
    minRating: '4',
  };

  const filterLayout = document.createElement('div');
  filterLayout.className = 'row g-4 align-items-start';

  const sidebarCol = document.createElement('div');
  sidebarCol.className = 'col-12 col-lg-4';

  const filterRightCol = document.createElement('div');
  filterRightCol.className = 'col-12 col-lg-8 d-grid gap-3';

  const activeChipsWrap = document.createElement('div');

  const buildShowcaseChips = () => {
    const chips = [];
    if (showcaseFilters.category) chips.push({ key: 'category', label: `Category: ${showcaseFilters.category}` });
    if (showcaseFilters.minPrice) chips.push({ key: 'minPrice', label: `Min: $${showcaseFilters.minPrice}` });
    if (showcaseFilters.maxPrice) chips.push({ key: 'maxPrice', label: `Max: $${showcaseFilters.maxPrice}` });
    if (showcaseFilters.minRating) chips.push({ key: 'minRating', label: `${showcaseFilters.minRating}★ & up` });
    return chips;
  };

  const syncFilterDemos = () => {
    const sampleCats = getState().categories.length > 0
      ? getState().categories.slice(0, 6)
      : [{ slug: 'beauty', name: 'Beauty' }, { slug: 'fragrances', name: 'Fragrances' }, { slug: 'furniture', name: 'Furniture' }];

    sidebarCol.replaceChildren(
      createFilterControls({
        idPrefix: 'showcase-sidebar',
        categories: sampleCats,
        filters: showcaseFilters,
        onChange: (next) => {
          showcaseFilters = next;
          syncFilterDemos();
        },
        onReset: () => {
          showcaseFilters = { category: '', minPrice: '', maxPrice: '', minRating: '' };
          syncFilterDemos();
        },
      }),
    );

    activeChipsWrap.replaceChildren(
      createActiveFilterChips(buildShowcaseChips(), {
        onRemove: (key) => {
          showcaseFilters = { ...showcaseFilters, [key]: '' };
          syncFilterDemos();
        },
        onClearAll: () => {
          showcaseFilters = { category: '', minPrice: '', maxPrice: '', minRating: '' };
          syncFilterDemos();
        },
      }),
    );
  };

  const drawerDemoCard = document.createElement('div');
  drawerDemoCard.className = 'v-showcase-surface d-grid gap-3';
  const drawerHeading = document.createElement('h3');
  drawerHeading.className = 't-title';
  drawerHeading.textContent = 'Mobile Filter Drawer & Active Filter Chips';
  const drawerDesc = document.createElement('p');
  drawerDesc.className = 't-body-m t-muted';
  drawerDesc.textContent = 'Click below to test the native <dialog> slide-in filter drawer with Escape, backdrop click, and focus return.';

  const openDrawerBtn = createButton({
    label: 'Open Filter Drawer',
    variant: 'outlined',
    iconStart: 'bi-sliders2',
    onClick: () => {
      const sampleCats = getState().categories.length > 0
        ? getState().categories.slice(0, 6)
        : [{ slug: 'beauty', name: 'Beauty' }, { slug: 'fragrances', name: 'Fragrances' }, { slug: 'furniture', name: 'Furniture' }];

      let drawerApi = null;
      const drawerBody = createFilterControls({
        idPrefix: 'showcase-drawer',
        categories: sampleCats,
        filters: showcaseFilters,
        onChange: (next) => {
          showcaseFilters = next;
          syncFilterDemos();
        },
        onReset: () => {
          showcaseFilters = { category: '', minPrice: '', maxPrice: '', minRating: '' };
          syncFilterDemos();
          drawerApi?.close();
        },
      });
      const doneBtn = createButton({
        label: 'Apply Filters',
        variant: 'filled',
        className: 'w-100',
        onClick: () => drawerApi?.close(),
      });
      drawerApi = openDialogDrawer({
        id: 'vendra-filter-drawer',
        title: 'Filter Products',
        content: drawerBody,
        footer: doneBtn,
        side: 'start',
        triggerEl: openDrawerBtn,
      });
    },
  });

  drawerDemoCard.replaceChildren(drawerHeading, drawerDesc, activeChipsWrap, openDrawerBtn);
  filterRightCol.replaceChildren(drawerDemoCard);
  filterLayout.replaceChildren(sidebarCol, filterRightCol);
  filterInner.appendChild(filterLayout);
  filterBand.replaceChildren(filterInner);
  syncFilterDemos();

  // Band 6 (Ivory): Toasts, Skeletons, Empty & Error States
  const feedbackBand = document.createElement('section');
  feedbackBand.className = 'section-band section-band--ivory';
  const feedbackInner = document.createElement('div');
  feedbackInner.className = 'vendra-container';
  feedbackInner.appendChild(createSectionHeader({
    eyebrow: '07 · Feedback & Resilience',
    title: 'Toasts, Skeletons, Empty & Error States',
  }));

  const toastBar = document.createElement('div');
  toastBar.className = 'd-flex flex-wrap gap-3 mb-5';
  toastBar.append(
    createButton({
      label: 'Trigger Success Toast',
      variant: 'filled',
      size: 'sm',
      onClick: () => showToast('Added product to your bag.', {
        type: 'success',
        actionLabel: 'View Bag',
        actionHref: '#/cart',
      }),
    }),
    createButton({
      label: 'Trigger Info Toast',
      variant: 'tonal',
      size: 'sm',
      onClick: () => showToast('Saved item to wishlist.', { type: 'info' }),
    }),
    createButton({
      label: 'Trigger Error Toast',
      variant: 'outlined',
      size: 'sm',
      onClick: () => showToast('Unable to update quantity.', { type: 'error' }),
    }),
  );

  const statesRow = document.createElement('div');
  statesRow.className = 'row g-4 mb-5';
  const emptyCol = document.createElement('div');
  emptyCol.className = 'col-12 col-md-6';
  emptyCol.appendChild(createEmptyState({
    icon: 'bi-bag',
    title: 'Your bag is waiting for something special.',
    message: 'Discover something you will love.',
    actionLabel: 'Explore Collection',
    actionHref: '#/shop',
  }));

  const errorCol = document.createElement('div');
  errorCol.className = 'col-12 col-md-6';
  errorCol.appendChild(createErrorState({
    onRetry: () => showToast('Retry action triggered.', { type: 'info' }),
  }));
  statesRow.replaceChildren(emptyCol, errorCol);

  const skeletonPreviewTitle = document.createElement('h3');
  skeletonPreviewTitle.className = 't-title mb-3';
  skeletonPreviewTitle.textContent = 'Skeleton Loader Preview';
  const skeletonGrid = document.createElement('div');
  skeletonGrid.className = 'v-showcase-grid-cards';
  skeletonGrid.replaceChildren(...createProductCardSkeleton(4));

  feedbackInner.append(toastBar, statesRow, skeletonPreviewTitle, skeletonGrid);
  feedbackBand.replaceChildren(feedbackInner);

  container.replaceChildren(
    introBand,
    buttonsBand,
    formsBand,
    commerceBand,
    promoBand,
    filterBand,
    feedbackBand,
  );

  const hydrateShowcaseSamples = async () => {
    categoriesOutlet.className = 'v-showcase-categories mb-5';
    categoriesOutlet.replaceChildren(...createCategorySkeleton(6));
    cardsOutlet.className = 'v-showcase-grid-cards';
    cardsOutlet.replaceChildren(...createProductCardSkeleton(4));

    try {
      const [categories, productRes] = await Promise.all([
        fetchCategories(),
        fetchProducts({ limit: 30, skip: 0 }),
      ]);

      if (!introBand.isConnected) return;

      if (categories.length > 0) {
        setState({ categories });
        syncFilterDemos();
      }

      const allProducts = Array.isArray(productRes?.products) ? productRes.products : [];
      const catImageBySlug = new Map();
      for (const p of allProducts) {
        if (p.category && !catImageBySlug.has(p.category)) {
          catImageBySlug.set(p.category, p.thumbnail || '');
        }
      }

      const catNodes = categories.slice(0, 6).map((cat) => createCategoryThumb({
        ...cat,
        image: catImageBySlug.get(cat.slug) || '',
      }));
      categoriesOutlet.replaceChildren(...catNodes);

      const sampleProducts = allProducts.slice(0, 4);
      const cardNodes = sampleProducts.map((product) => buildInteractiveProductCard(product));
      cardsOutlet.replaceChildren(...cardNodes);
    } catch {
      if (!introBand.isConnected) return;
      categoriesOutlet.className = '';
      categoriesOutlet.replaceChildren(
        createErrorState({
          title: 'Could not load live category thumbnails.',
          message: 'DummyJSON API did not respond. You can retry below.',
          onRetry: hydrateShowcaseSamples,
        }),
      );
      cardsOutlet.className = '';
      cardsOutlet.replaceChildren(
        createErrorState({
          title: 'Could not load live product cards.',
          message: 'DummyJSON API did not respond. You can retry below.',
          onRetry: hydrateShowcaseSamples,
        }),
      );
    }
  };

  hydrateShowcaseSamples();
}

const VALID_SORT_KEYS = new Set(SORT_OPTIONS.map((opt) => opt.value));

/**
 * Normalizes Shop filter/pagination parameters from a parsed route.
 * @param {{ query?: Record<string, string> }} [route]
 */
export function parseShopFiltersFromRoute(route) {
  const qObj = route?.query || {};
  const rawSort = String(qObj.sort || 'featured').trim();
  const rawPage = Math.floor(Number(qObj.page));
  const rawMin = String(qObj.minPrice || '').trim();
  const rawMax = String(qObj.maxPrice || '').trim();
  const rawRating = String(qObj.minRating || '').trim();
  const rawDensity = String(qObj.density || '3').trim();

  return {
    q: String(qObj.q || '').trim(),
    category: String(qObj.category || '').trim(),
    sort: VALID_SORT_KEYS.has(rawSort) ? rawSort : 'featured',
    minPrice: rawMin !== '' && Number.isFinite(Number(rawMin)) && Number(rawMin) >= 0 ? rawMin : '',
    maxPrice: rawMax !== '' && Number.isFinite(Number(rawMax)) && Number(rawMax) >= 0 ? rawMax : '',
    minRating: rawRating === '4' || rawRating === '3' ? rawRating : '',
    page: Number.isInteger(rawPage) && rawPage >= 1 ? rawPage : 1,
    density: rawDensity === '4' ? '4' : '3',
  };
}

/**
 * Builds a clean Shop hash URL omitting default values.
 * @param {ReturnType<typeof parseShopFiltersFromRoute>} filters
 * @returns {string}
 */
export function buildShopUrl(filters) {
  return buildHash(ROUTES.SHOP, {
    query: {
      category: filters.category || undefined,
      q: filters.q || undefined,
      sort: filters.sort && filters.sort !== 'featured' ? filters.sort : undefined,
      minPrice: filters.minPrice || undefined,
      maxPrice: filters.maxPrice || undefined,
      minRating: filters.minRating || undefined,
      page: filters.page > 1 ? filters.page : undefined,
      density: filters.density === '4' ? '4' : undefined,
    },
  });
}

/**
 * Generates a compact pagination model with ellipses for large page counts.
 * @param {number} currentPage
 * @param {number} totalPages
 * @returns {Array<number | 'ellipsis'>}
 */
export function buildPaginationItems(currentPage, totalPages) {
  if (totalPages <= 1) {
    return [];
  }
  if (totalPages <= 7) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const items = [1];
  const start = Math.max(2, currentPage - 1);
  const end = Math.min(totalPages - 1, currentPage + 1);

  if (start > 2) items.push('ellipsis');
  for (let p = start; p <= end; p += 1) {
    items.push(p);
  }
  if (end < totalPages - 1) items.push('ellipsis');
  items.push(totalPages);

  return items;
}

/**
 * Renders the full Phase 4 Shop Catalogue with URL-synced search, category/price/rating
 * filters, sorting, desktop grid-density toggle, numbered pagination, and loading/empty/error states.
 * @param {HTMLElement} container
 * @param {{ query?: Record<string, string> }} route
 */
export function renderShopView(container, route) {
  const filters = parseShopFiltersFromRoute(route);
  let shopRoot = container.querySelector('[data-view="shop"]');

  if (!shopRoot) {
    shopRoot = document.createElement('div');
    shopRoot.dataset.view = 'shop';

    // 1. Banner Header (Breadcrumb + Title)
    const banner = document.createElement('section');
    banner.className = 'v-shop-banner';
    const bannerInner = document.createElement('div');
    bannerInner.className = 'vendra-container';

    const breadcrumbNav = document.createElement('nav');
    breadcrumbNav.setAttribute('aria-label', 'Breadcrumb');
    const breadcrumbList = document.createElement('ol');
    breadcrumbList.className = 'v-breadcrumb-list';
    breadcrumbNav.appendChild(breadcrumbList);

    const bannerRow = document.createElement('div');
    bannerRow.className = 'v-shop-banner__row';

    const titleWrap = document.createElement('div');
    const heading = document.createElement('h1');
    heading.className = 't-display-m mb-2';
    const subtitle = document.createElement('p');
    subtitle.className = 't-body-m t-muted';
    titleWrap.replaceChildren(heading, subtitle);

    bannerRow.replaceChildren(titleWrap);
    bannerInner.replaceChildren(breadcrumbNav, bannerRow);
    banner.appendChild(bannerInner);

    // 2. Main Workspace (Sidebar + Toolbar + Active Chips + Grid + Pagination)
    const workspace = document.createElement('section');
    workspace.className = 'section-band--ivory v-shop-workspace';
    const workspaceInner = document.createElement('div');
    workspaceInner.className = 'vendra-container';

    const layout = document.createElement('div');
    layout.className = 'v-shop-layout';

    const sidebarAside = document.createElement('aside');
    sidebarAside.className = 'v-shop-sidebar';
    sidebarAside.setAttribute('aria-label', 'Product filters');

    const mainCol = document.createElement('div');
    mainCol.className = 'v-shop-main';

    const productsHeading = document.createElement('h2');
    productsHeading.className = 'visually-hidden';
    productsHeading.textContent = 'Catalogue products';

    // Toolbar
    const toolbar = document.createElement('div');
    toolbar.className = 'v-shop-toolbar';

    const toolbarLeft = document.createElement('div');
    toolbarLeft.className = 'v-shop-toolbar__left';

    const filterDrawerBtn = createButton({
      label: 'Filters',
      variant: 'outlined',
      size: 'sm',
      iconStart: 'bi-sliders2',
      className: 'v-shop-filter-trigger',
    });

    const resultCountEl = document.createElement('p');
    resultCountEl.className = 't-body-m t-muted tabular-nums';
    resultCountEl.setAttribute('aria-live', 'polite');

    toolbarLeft.replaceChildren(filterDrawerBtn, resultCountEl);

    const toolbarRight = document.createElement('div');
    toolbarRight.className = 'v-shop-toolbar__right';

    const sortWrap = document.createElement('div');
    sortWrap.className = 'v-shop-sort';
    const sortLabel = document.createElement('label');
    sortLabel.className = 't-label-m t-muted text-nowrap';
    sortLabel.htmlFor = 'shop-sort-select';
    sortLabel.textContent = 'Sort by';

    const sortControl = document.createElement('div');
    sortControl.className = 'v-shop-sort__control';

    const sortSelect = document.createElement('select');
    sortSelect.id = 'shop-sort-select';
    sortSelect.className = 'v-select v-shop-sort__select';
    for (const opt of SORT_OPTIONS) {
      const optionEl = document.createElement('option');
      optionEl.value = opt.value;
      optionEl.textContent = opt.label;
      sortSelect.appendChild(optionEl);
    }

    const sortIcon = document.createElement('i');
    sortIcon.className = 'bi bi-chevron-down v-shop-sort__icon';
    sortIcon.setAttribute('aria-hidden', 'true');

    sortControl.replaceChildren(sortSelect, sortIcon);
    sortWrap.replaceChildren(sortLabel, sortControl);

    const densityGroup = document.createElement('div');
    densityGroup.className = 'v-density-toggle';
    densityGroup.setAttribute('role', 'group');
    densityGroup.setAttribute('aria-label', 'Grid columns');

    const density3Btn = document.createElement('button');
    density3Btn.type = 'button';
    density3Btn.className = 'v-density-btn';
    density3Btn.setAttribute('aria-label', '3 column product grid');
    const d3Icon = document.createElement('i');
    d3Icon.className = 'bi bi-grid-3x3-gap';
    d3Icon.setAttribute('aria-hidden', 'true');
    density3Btn.appendChild(d3Icon);

    const density4Btn = document.createElement('button');
    density4Btn.type = 'button';
    density4Btn.className = 'v-density-btn';
    density4Btn.setAttribute('aria-label', '4 column product grid');
    const d4Icon = document.createElement('i');
    d4Icon.className = 'bi bi-grid';
    d4Icon.setAttribute('aria-hidden', 'true');
    density4Btn.appendChild(d4Icon);

    densityGroup.replaceChildren(density3Btn, density4Btn);
    toolbarRight.replaceChildren(sortWrap, densityGroup);
    toolbar.replaceChildren(toolbarLeft, toolbarRight);

    const activeChipsContainer = document.createElement('div');
    const gridContainer = document.createElement('div');
    gridContainer.className = 'v-shop-grid';

    const paginationNav = document.createElement('nav');
    paginationNav.className = 'v-pagination';
    paginationNav.setAttribute('aria-label', 'Pagination');

    mainCol.replaceChildren(productsHeading, toolbar, activeChipsContainer, gridContainer, paginationNav);
    layout.replaceChildren(sidebarAside, mainCol);
    workspaceInner.replaceChildren(layout);
    workspace.appendChild(workspaceInner);

    shopRoot.replaceChildren(banner, workspace);
    container.replaceChildren(shopRoot);

    const refs = {
      breadcrumbList,
      heading,
      subtitle,
      sidebarAside,
      filterDrawerBtn,
      resultCountEl,
      sortSelect,
      density3Btn,
      density4Btn,
      activeChipsContainer,
      gridContainer,
      paginationNav,
      currentFilters: filters,
    };
    shopRoot._shopRefs = refs;

    const navigateWithFilters = (patch, resetPage = true) => {
      const next = {
        ...refs.currentFilters,
        ...patch,
        page: resetPage ? 1 : (patch.page ?? refs.currentFilters.page),
      };
      navigate(buildShopUrl(next));
    };

    refs.navigateWithFilters = navigateWithFilters;

    sortSelect.addEventListener('change', () => {
      navigateWithFilters({ sort: sortSelect.value }, true);
    });

    density3Btn.addEventListener('click', () => {
      if (refs.currentFilters.density !== '3') {
        navigateWithFilters({ density: '3' }, false);
      }
    });

    density4Btn.addEventListener('click', () => {
      if (refs.currentFilters.density !== '4') {
        navigateWithFilters({ density: '4' }, false);
      }
    });

    filterDrawerBtn.addEventListener('click', () => {
      let drawerApi = null;
      const cats = getState().categories;
      const drawerControls = createFilterControls({
        idPrefix: 'shop-drawer',
        categories: cats,
        filters: refs.currentFilters,
        onChange: (next) => {
          navigateWithFilters(next, true);
          drawerApi?.close();
        },
        onReset: () => {
          navigateWithFilters({ category: '', minPrice: '', maxPrice: '', minRating: '' }, true);
          drawerApi?.close();
        },
      });
      const closeFooterBtn = createButton({
        label: 'View Results',
        variant: 'filled',
        className: 'w-100',
        onClick: () => drawerApi?.close(),
      });
      drawerApi = openDialogDrawer({
        id: 'vendra-shop-filter-drawer',
        title: 'Filter Products',
        content: drawerControls,
        footer: closeFooterBtn,
        side: 'start',
        triggerEl: filterDrawerBtn,
      });
    });
  }

  const refs = shopRoot._shopRefs;
  const prevFilters = refs.currentFilters;
  refs.currentFilters = filters;

  const pageChangedOnly = Boolean(
    prevFilters
    && prevFilters.page !== filters.page
    && prevFilters.q === filters.q
    && prevFilters.category === filters.category
    && prevFilters.sort === filters.sort
    && prevFilters.minPrice === filters.minPrice
    && prevFilters.maxPrice === filters.maxPrice
    && prevFilters.minRating === filters.minRating,
  );

  refs.sortSelect.value = filters.sort;

  const isFourCols = filters.density === '4';
  refs.density3Btn.setAttribute('aria-pressed', String(!isFourCols));
  refs.density4Btn.setAttribute('aria-pressed', String(isFourCols));

  // Sync header & breadcrumb labels
  const categories = getState().categories;
  const matchedCategory = categories.find((c) => c.slug === filters.category);
  const categoryLabel = filters.category
    ? (matchedCategory?.name || formatReadableCategory(filters.category))
    : '';

  const buildBreadcrumbItem = (label, href) => {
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

  const bcItems = [buildBreadcrumbItem('Home', '#/home')];
  if (categoryLabel) {
    bcItems.push(buildBreadcrumbItem('Shop', '#/shop'));
    bcItems.push(buildBreadcrumbItem(categoryLabel, ''));
  } else {
    bcItems.push(buildBreadcrumbItem('Shop', ''));
  }
  refs.breadcrumbList.replaceChildren(...bcItems);

  if (filters.q && categoryLabel) {
    refs.heading.textContent = `“${filters.q}” in ${categoryLabel}`;
    refs.subtitle.textContent = 'Filtered search results across the selected category.';
  } else if (filters.q) {
    refs.heading.textContent = `Search: “${filters.q}”`;
    refs.subtitle.textContent = 'Browse matching products from the Vendra catalogue.';
  } else if (categoryLabel) {
    refs.heading.textContent = categoryLabel;
    refs.subtitle.textContent = `Explore curated pieces in ${categoryLabel}.`;
  } else {
    refs.heading.textContent = 'All Products';
    refs.subtitle.textContent = 'Browse the complete Vendra collection across every category.';
  }

  // Render desktop sidebar filters
  const renderSidebar = (cats) => {
    const sidebarHeading = document.createElement('h2');
    sidebarHeading.className = 'visually-hidden';
    sidebarHeading.textContent = 'Filter products';

    refs.sidebarAside.replaceChildren(
      sidebarHeading,
      createFilterControls({
        idPrefix: 'shop-sidebar',
        categories: cats,
        filters,
        onChange: (next) => refs.navigateWithFilters(next, true),
        onReset: () => refs.navigateWithFilters({
          category: '',
          minPrice: '',
          maxPrice: '',
          minRating: '',
        }, true),
      }),
    );
  };
  renderSidebar(categories);

  // Mobile filter button count
  const activeFilterCount = [
    filters.category,
    filters.minPrice,
    filters.maxPrice,
    filters.minRating,
  ].filter(Boolean).length;
  const filterBtnLabel = refs.filterDrawerBtn.querySelector('span');
  if (filterBtnLabel) {
    filterBtnLabel.textContent = activeFilterCount > 0 ? `Filters (${activeFilterCount})` : 'Filters';
  }

  // Active filter chips above grid
  const chipList = [];
  if (filters.q) chipList.push({ key: 'q', label: `Search: “${filters.q}”` });
  if (filters.category) chipList.push({ key: 'category', label: `Category: ${categoryLabel}` });
  if (filters.minPrice) chipList.push({ key: 'minPrice', label: `Min: $${filters.minPrice}` });
  if (filters.maxPrice) chipList.push({ key: 'maxPrice', label: `Max: $${filters.maxPrice}` });
  if (filters.minRating) chipList.push({ key: 'minRating', label: `${filters.minRating}★ & up` });

  refs.activeChipsContainer.hidden = chipList.length === 0;
  refs.activeChipsContainer.replaceChildren(
    createActiveFilterChips(chipList, {
      onRemove: (key) => refs.navigateWithFilters({ [key]: '' }, true),
      onClearAll: () => refs.navigateWithFilters({
        q: '',
        category: '',
        minPrice: '',
        maxPrice: '',
        minRating: '',
      }, true),
    }),
  );

  // If only grid density changed and we already have rendered products for the exact same query,
  // simply toggle density class without redundant refetch unless products are empty.
  const onlyDensityChanged = Boolean(
    prevFilters
    && prevFilters.density !== filters.density
    && prevFilters.page === filters.page
    && prevFilters.q === filters.q
    && prevFilters.category === filters.category
    && prevFilters.sort === filters.sort
    && prevFilters.minPrice === filters.minPrice
    && prevFilters.maxPrice === filters.maxPrice
    && prevFilters.minRating === filters.minRating
    && getState().products.length > 0
    && !getState().ui.error,
  );

  if (onlyDensityChanged) {
    refs.gridContainer.className = `v-shop-grid${isFourCols ? ' v-shop-grid--cols-4' : ''}`;
    return;
  }

  const executeShopFetch = async (forceRefresh = false) => {
    activeShopController?.abort();
    activeShopController = new AbortController();
    const { signal } = activeShopController;
    shopRequestToken += 1;
    const requestId = shopRequestToken;

    setState({
      searchQuery: filters.q,
      selectedCategory: filters.category,
      sortBy: filters.sort,
      currentPage: filters.page,
      ui: { loading: true, error: null },
    });

    refs.resultCountEl.textContent = 'Loading products...';
    refs.gridContainer.className = `v-shop-grid${isFourCols ? ' v-shop-grid--cols-4' : ''}`;
    refs.gridContainer.replaceChildren(...createProductCardSkeleton(PAGINATION.defaultLimit));
    refs.paginationNav.replaceChildren();

    try {
      const [cats, catalogResult] = await Promise.all([
        getState().categories.length > 0 ? Promise.resolve(getState().categories) : fetchCategories(signal),
        fetchShopCatalog({
          ...filters,
          limit: PAGINATION.defaultLimit,
          signal,
          forceRefresh,
        }),
      ]);

      if (signal.aborted || requestId !== shopRequestToken || !shopRoot.isConnected) {
        return;
      }

      if (cats.length > 0 && cats !== getState().categories) {
        setState({ categories: cats });
        renderSidebar(cats);
      }

      const { products, total, page, totalPages, limit } = catalogResult;
      setState({
        products,
        total,
        currentPage: page,
        ui: { loading: false, error: null },
      });

      if (total === 0 || products.length === 0) {
        refs.resultCountEl.textContent = 'Showing 0 products';
        refs.gridContainer.className = '';

        let emptyState;
        if (filters.q) {
          emptyState = createEmptyState({
            icon: 'bi-search',
            title: 'No products match your search.',
            message: `We could not find items matching “${filters.q}”. Try clearing your search or broadening filters.`,
            actionLabel: 'Clear search',
            onAction: () => {
              refs.navigateWithFilters({ q: '' }, true);
            },
          });
        } else if (filters.category) {
          emptyState = createEmptyState({
            icon: 'bi-grid',
            title: 'No products found in this category.',
            message: 'Try exploring all products or adjusting your price and rating filters.',
            actionLabel: 'View all products',
            onAction: () => refs.navigateWithFilters({
              category: '',
              minPrice: '',
              maxPrice: '',
              minRating: '',
            }, true),
          });
        } else {
          emptyState = createEmptyState({
            icon: 'bi-sliders2',
            title: 'No products match your filters.',
            message: 'Clear or adjust your price and rating filters to see more items.',
            actionLabel: 'Reset filters',
            onAction: () => refs.navigateWithFilters({
              minPrice: '',
              maxPrice: '',
              minRating: '',
            }, true),
          });
        }
        refs.gridContainer.replaceChildren(emptyState);
        announce(refs.resultCountEl.textContent, 'polite');
        return;
      }

      const startIdx = (page - 1) * limit + 1;
      const endIdx = Math.min(startIdx + products.length - 1, total);
      refs.resultCountEl.textContent = `Showing ${startIdx}–${endIdx} of ${total} products`;

      refs.gridContainer.className = `v-shop-grid${isFourCols ? ' v-shop-grid--cols-4' : ''}`;
      refs.gridContainer.replaceChildren(
        ...products.map((product, idx) => buildInteractiveProductCard(product, idx < 4)),
      );

      // Render numbered pagination
      const pageItems = buildPaginationItems(page, totalPages);
      if (pageItems.length > 0) {
        const nodes = [];

        const prevBtn = document.createElement('button');
        prevBtn.type = 'button';
        prevBtn.className = 'v-pagination__btn';
        prevBtn.disabled = page <= 1;
        prevBtn.setAttribute('aria-label', 'Previous page');
        const prevIcon = document.createElement('i');
        prevIcon.className = 'bi bi-chevron-left';
        prevIcon.setAttribute('aria-hidden', 'true');
        const prevTxt = document.createElement('span');
        prevTxt.textContent = 'Previous';
        prevBtn.replaceChildren(prevIcon, prevTxt);
        prevBtn.addEventListener('click', () => {
          if (page > 1) {
            refs.navigateWithFilters({ page: page - 1 }, false);
          }
        });
        nodes.push(prevBtn);

        for (const item of pageItems) {
          if (item === 'ellipsis') {
            const dots = document.createElement('span');
            dots.className = 'v-pagination__ellipsis';
            dots.setAttribute('aria-hidden', 'true');
            dots.textContent = '…';
            nodes.push(dots);
          } else {
            const pageBtn = document.createElement('button');
            pageBtn.type = 'button';
            pageBtn.className = 'v-pagination__btn';
            pageBtn.textContent = String(item);
            pageBtn.setAttribute('aria-label', `Page ${item}`);
            if (item === page) {
              pageBtn.setAttribute('aria-current', 'page');
            }
            pageBtn.addEventListener('click', () => {
              if (item !== page) {
                refs.navigateWithFilters({ page: item }, false);
              }
            });
            nodes.push(pageBtn);
          }
        }

        const nextBtn = document.createElement('button');
        nextBtn.type = 'button';
        nextBtn.className = 'v-pagination__btn';
        nextBtn.disabled = page >= totalPages;
        nextBtn.setAttribute('aria-label', 'Next page');
        const nextTxt = document.createElement('span');
        nextTxt.textContent = 'Next';
        const nextIcon = document.createElement('i');
        nextIcon.className = 'bi bi-chevron-right';
        nextIcon.setAttribute('aria-hidden', 'true');
        nextBtn.replaceChildren(nextTxt, nextIcon);
        nextBtn.addEventListener('click', () => {
          if (page < totalPages) {
            refs.navigateWithFilters({ page: page + 1 }, false);
          }
        });
        nodes.push(nextBtn);

        refs.paginationNav.replaceChildren(...nodes);
      }

      if (pageChangedOnly) {
        const reduced = typeof window.matchMedia === 'function'
          && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        window.scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
      }
    } catch (err) {
      if (err?.name === 'AbortError' || signal.aborted || requestId !== shopRequestToken || !shopRoot.isConnected) {
        return;
      }

      setState({ ui: { loading: false, error: err?.message || 'API error' } });
      refs.resultCountEl.textContent = 'Unable to load products';
      refs.gridContainer.className = '';
      refs.gridContainer.replaceChildren(
        createErrorState({
          title: 'Something went wrong while loading products.',
          message: 'Please check your connection and try again.',
          onRetry: () => executeShopFetch(true),
        }),
      );
    }
  };

  executeShopFetch();
}
