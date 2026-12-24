/**
 * @file app.js
 * Entry point for Vendra SPA.
 * Coordinates persistent shell (announcement bar, desktop/mobile nav, search, footer),
 * state subscriptions, category preloading, and route transitions.
 */

import { BRAND, DEMO_INFO, NAV_LINKS, ROUTES } from './config.js';
import { getState, setState, subscribe } from './state.js';
import { fetchCategories } from './api.js';
import { initRouter, navigate, buildHash } from './router.js';
import { initCart, getCartCount, renderCartView } from './cart.js';
import { initWishlist } from './wishlist.js';
import { initAuth, logoutUser, openAuthDialog } from './auth.js';
import {
  createButton,
  focusMainContent,
  openDialogDrawer,
  openSearchDialog,
  renderNotFoundState,
  showToast,
} from './ui.js';
import {
  renderComponentsShowcaseView,
  renderHomeView,
  renderShopView,
} from './products.js';
import { renderProductDetailsView } from './product-details.js';
import { renderCheckoutView, renderConfirmationView } from './checkout.js';

const ROUTE_TITLES = {
  [ROUTES.HOME]: `${BRAND.title} — ${BRAND.tagline}`,
  [ROUTES.SHOP]: `Shop | ${BRAND.title}`,
  [ROUTES.PRODUCT]: `Product Details | ${BRAND.title}`,
  [ROUTES.CART]: `Shopping Bag | ${BRAND.title}`,
  [ROUTES.CHECKOUT]: `Checkout | ${BRAND.title}`,
  [ROUTES.CONFIRMATION]: `Order Confirmation | ${BRAND.title}`,
  [ROUTES.COMPONENTS]: `Component Showcase | ${BRAND.title}`,
  [ROUTES.NOT_FOUND]: `Page Not Found | ${BRAND.title}`,
};

const SOCIAL_PLACEHOLDERS = [
  { label: 'Instagram (demo placeholder)', icon: 'bi-instagram' },
  { label: 'X (demo placeholder)', icon: 'bi-twitter-x' },
  { label: 'Pinterest (demo placeholder)', icon: 'bi-pinterest' },
];

const FOOTER_NEWSLETTER_IMAGES = [
  {
    src: './assets/images/banners/footer-newsletter.jpg',
    width: 1344,
    height: 756,
    position: 'center',
  },
  {
    src: './assets/images/hero/hero-slide-fashion.jpg',
    width: 1344,
    height: 756,
    position: '72% center',
  },
  {
    src: './assets/images/banners/banner-community-picks.jpg',
    width: 1248,
    height: 832,
    position: '72% center',
  },
  {
    src: './assets/images/hero/hero-slide-tech.jpg',
    width: 1344,
    height: 756,
    position: '70% center',
  },
  {
    src: './assets/images/hero/hero-slide-home.jpg',
    width: 1344,
    height: 756,
    position: '78% center',
  },
  {
    src: './assets/images/banners/banner-everyday-essentials.jpg',
    width: 1248,
    height: 832,
    position: '75% center',
  },
];

let lastCartCount = 0;
let footerRotationTimer = null;

/**
 * Opens the accessible mobile navigation drawer using native <dialog>.
 * @param {HTMLElement} triggerEl
 */
function openMobileNavDrawer(triggerEl) {
  const currentRoute = getState().currentRoute?.name;
  const cartCount = getCartCount(getState().cart);

  const wrapper = document.createElement('div');
  wrapper.className = 'd-grid gap-4';

  const nav = document.createElement('nav');
  nav.setAttribute('aria-label', 'Mobile primary');

  const list = document.createElement('ul');
  list.className = 'v-mobile-nav-list';

  const drawerItems = [
    ...NAV_LINKS,
    { route: ROUTES.CART, href: '#/cart', label: `Shopping Bag (${cartCount})` },
    { route: ROUTES.CHECKOUT, href: '#/checkout', label: 'Checkout' },
  ];

  let drawerHandle = null;

  for (const item of drawerItems.slice(0, 2)) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'v-mobile-nav-link';
    link.href = item.href;
    if (item.route === currentRoute) {
      link.setAttribute('aria-current', 'page');
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = item.label;

    const arrow = document.createElement('i');
    arrow.className = 'bi bi-chevron-right';
    arrow.setAttribute('aria-hidden', 'true');

    link.replaceChildren(labelSpan, arrow);
    link.addEventListener('click', () => {
      drawerHandle?.close();
    });

    li.appendChild(link);
    list.appendChild(li);
  }

  // Mobile Categories expandable group
  const catsLi = document.createElement('li');
  const catsDetails = document.createElement('details');
  catsDetails.className = 'v-mobile-cat-details';
  const catsSummary = document.createElement('summary');
  catsSummary.className = 'v-mobile-nav-link';
  const catsText = document.createElement('span');
  catsText.textContent = 'Categories';
  const catsChevron = document.createElement('i');
  catsChevron.className = 'bi bi-chevron-down';
  catsChevron.setAttribute('aria-hidden', 'true');
  catsSummary.replaceChildren(catsText, catsChevron);

  const catsSubList = document.createElement('ul');
  catsSubList.className = 'v-mobile-cat-list';
  const liveCats = getState().categories || [];
  for (const cat of liveCats.slice(0, 10)) {
    const subLi = document.createElement('li');
    const subLink = document.createElement('a');
    subLink.className = 'primary-nav__dropdown-link';
    subLink.href = `#/shop?category=${encodeURIComponent(cat.slug)}`;
    subLink.textContent = cat.name;
    subLink.addEventListener('click', () => drawerHandle?.close());
    subLi.appendChild(subLink);
    catsSubList.appendChild(subLi);
  }
  const allCatLi = document.createElement('li');
  const allCatLink = document.createElement('a');
  allCatLink.className = 'primary-nav__dropdown-link fw-semibold';
  allCatLink.href = '#/shop';
  allCatLink.textContent = 'All Categories';
  allCatLink.addEventListener('click', () => drawerHandle?.close());
  allCatLi.appendChild(allCatLink);
  catsSubList.appendChild(allCatLi);

  catsDetails.replaceChildren(catsSummary, catsSubList);
  catsLi.appendChild(catsDetails);
  list.appendChild(catsLi);

  for (const item of drawerItems.slice(2)) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'v-mobile-nav-link';
    link.href = item.href;
    if (item.route === currentRoute) {
      link.setAttribute('aria-current', 'page');
    }

    const labelSpan = document.createElement('span');
    labelSpan.textContent = item.label;

    const arrow = document.createElement('i');
    arrow.className = 'bi bi-chevron-right';
    arrow.setAttribute('aria-hidden', 'true');

    link.replaceChildren(labelSpan, arrow);
    link.addEventListener('click', () => {
      drawerHandle?.close();
    });

    li.appendChild(link);
    list.appendChild(li);
  }

  nav.appendChild(list);

  const authDrawerCard = document.createElement('div');
  authDrawerCard.className = 'v-mobile-auth-card';
  const currentUser = getState().user;

  if (currentUser) {
    const authUserName = document.createElement('p');
    authUserName.className = 't-body-m fw-semibold mb-1';
    authUserName.textContent = `${currentUser.firstName} ${currentUser.lastName}`.trim() || currentUser.username;
    const authUserMeta = document.createElement('p');
    authUserMeta.className = 't-body-s t-muted mb-3';
    authUserMeta.textContent = currentUser.email || `@${currentUser.username}`;
    const mobileLogoutBtn = createButton({
      label: 'Sign Out',
      variant: 'outlined',
      size: 'sm',
      iconStart: 'bi-box-arrow-right',
      className: 'w-100',
      onClick: () => {
        drawerHandle?.close();
        logoutUser();
      },
    });
    authDrawerCard.replaceChildren(authUserName, authUserMeta, mobileLogoutBtn);
  } else {
    const btnGroup = document.createElement('div');
    btnGroup.className = 'd-grid gap-2';
    const mobileLoginBtn = createButton({
      label: 'Log in',
      variant: 'outlined',
      size: 'sm',
      className: 'w-100 header-login-btn-mobile',
      onClick: () => {
        drawerHandle?.close();
        openAuthDialog({ initialMode: 'signin', triggerEl });
      },
    });
    const mobileSignupBtn = createButton({
      label: 'Sign up',
      variant: 'filled',
      size: 'sm',
      className: 'w-100',
      onClick: () => {
        drawerHandle?.close();
        openAuthDialog({ initialMode: 'signup', triggerEl });
      },
    });
    btnGroup.replaceChildren(mobileLoginBtn, mobileSignupBtn);
    authDrawerCard.appendChild(btnGroup);
  }

  const searchBtn = createButton({
    label: 'Search catalogue',
    variant: 'tonal',
    iconStart: 'bi-search',
    onClick: () => {
      drawerHandle?.close();
      openSearchDialog({
        initialQuery: getState().searchQuery,
        triggerEl,
        onSearch: (q) => navigate(buildHash(ROUTES.SHOP, { query: q ? { q } : {} })),
      });
    },
  });

  const note = document.createElement('p');
  note.className = 't-body-s t-muted';
  note.textContent = `${BRAND.title} — ${BRAND.tagline}`;

  wrapper.replaceChildren(nav, authDrawerCard, searchBtn, note);

  drawerHandle = openDialogDrawer({
    id: 'vendra-mobile-nav-drawer',
    title: 'Navigation',
    content: wrapper,
    side: 'start',
    triggerEl,
  });
}

/**
 * Renders the persistent announcement bar and responsive sticky header.
 */
function renderHeaderAndAnnouncement() {
  const announcementEl = document.getElementById('site-announcement');
  if (announcementEl) {
    const inner = document.createElement('div');
    inner.className = 'vendra-container announcement-bar__inner';
    inner.textContent = BRAND.announcement;
    announcementEl.replaceChildren(inner);
  }

  const headerEl = document.getElementById('site-header');
  if (!headerEl) {
    return;
  }

  const container = document.createElement('div');
  container.className = 'vendra-container header-inner';

  // Left: Official Primary Logo + Desktop Primary Nav
  const left = document.createElement('div');
  left.className = 'header-left';

  const logoLink = document.createElement('a');
  logoLink.className = 'vendra-logo-link';
  logoLink.href = '#/home';

  const logoImg = document.createElement('img');
  logoImg.className = 'vendra-logo-img';
  logoImg.src = BRAND.logos.horizontalPrimary;
  logoImg.alt = `${BRAND.title} home`;
  logoImg.width = 129;
  logoImg.height = 38;
  logoLink.replaceChildren(logoImg);

  const desktopNav = document.createElement('nav');
  desktopNav.className = 'primary-nav';
  desktopNav.setAttribute('aria-label', 'Primary');

  const navList = document.createElement('ul');
  navList.className = 'primary-nav__list';

  for (const item of NAV_LINKS) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'primary-nav__link';
    link.href = item.href;
    link.dataset.route = item.route;

    const text = document.createElement('span');
    text.textContent = item.label;

    if (item.badge) {
      const tag = document.createElement('span');
      tag.className = 'primary-nav__tag';
      tag.textContent = item.badge;
      link.replaceChildren(text, tag);
    } else {
      link.replaceChildren(text);
    }

    li.appendChild(link);
    navList.appendChild(li);
  }

  // Desktop Categories Dropdown
  const catDropLi = document.createElement('li');
  catDropLi.className = 'primary-nav__dropdown-wrap';

  const catToggleBtn = document.createElement('button');
  catToggleBtn.type = 'button';
  catToggleBtn.id = 'nav-categories-trigger';
  catToggleBtn.className = 'primary-nav__link primary-nav__cat-btn';
  catToggleBtn.setAttribute('aria-expanded', 'false');
  catToggleBtn.setAttribute('aria-controls', 'nav-categories-menu');

  const catBtnLabel = document.createElement('span');
  catBtnLabel.textContent = 'Categories';
  const catChevron = document.createElement('i');
  catChevron.className = 'bi bi-chevron-down primary-nav__chevron';
  catChevron.setAttribute('aria-hidden', 'true');
  catToggleBtn.replaceChildren(catBtnLabel, catChevron);

  const catDropdown = document.createElement('div');
  catDropdown.id = 'nav-categories-menu';
  catDropdown.className = 'primary-nav__dropdown';
  catDropdown.hidden = true;

  const catDropdownList = document.createElement('ul');
  catDropdownList.id = 'nav-categories-list';
  catDropdownList.className = 'primary-nav__dropdown-grid';

  const catDropdownFooter = document.createElement('div');
  catDropdownFooter.className = 'primary-nav__dropdown-footer';
  const allCatsLink = document.createElement('a');
  allCatsLink.className = 'primary-nav__dropdown-link fw-semibold';
  allCatsLink.href = '#/shop';
  allCatsLink.textContent = 'Browse All Categories';
  allCatsLink.addEventListener('click', () => closeCategoriesMenu(false));
  catDropdownFooter.appendChild(allCatsLink);

  catDropdown.replaceChildren(catDropdownList, catDropdownFooter);
  catDropLi.replaceChildren(catToggleBtn, catDropdown);
  navList.appendChild(catDropLi);

  const closeCategoriesMenu = (restoreFocus = false) => {
    if (catDropdown.hidden) return;
    catDropdown.hidden = true;
    catToggleBtn.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      catToggleBtn.focus();
    }
  };

  catToggleBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    const nextOpen = catDropdown.hidden;
    catDropdown.hidden = !nextOpen;
    catToggleBtn.setAttribute('aria-expanded', String(nextOpen));
  });

  catDropLi.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !catDropdown.hidden) {
      event.preventDefault();
      closeCategoriesMenu(true);
    }
  });

  document.addEventListener('click', (event) => {
    if (!catDropdown.hidden && !catDropLi.contains(event.target)) {
      closeCategoriesMenu(false);
    }
  });

  desktopNav.appendChild(navList);
  left.replaceChildren(logoLink, desktopNav);

  // Right: Search icon button, Bag icon + count badge, Auth buttons (Log in / Sign up), Mobile menu trigger
  const actions = document.createElement('div');
  actions.className = 'header-actions';

  const searchBtn = document.createElement('button');
  searchBtn.id = 'nav-search-trigger';
  searchBtn.type = 'button';
  searchBtn.className = 'v-icon-btn';
  searchBtn.setAttribute('aria-label', 'Search products');
  const searchIcon = document.createElement('i');
  searchIcon.className = 'bi bi-search';
  searchIcon.setAttribute('aria-hidden', 'true');
  searchBtn.replaceChildren(searchIcon);
  searchBtn.addEventListener('click', () => {
    closeCategoriesMenu(false);
    openSearchDialog({
      initialQuery: getState().searchQuery,
      triggerEl: searchBtn,
      onSearch: (q) => navigate(buildHash(ROUTES.SHOP, { query: q ? { q } : {} })),
    });
  });

  const authSlot = document.createElement('div');
  authSlot.id = 'header-auth-slot';
  authSlot.className = 'header-auth-slot';

  const bagLink = document.createElement('a');
  bagLink.className = 'header-bag-link';
  bagLink.href = '#/cart';
  bagLink.dataset.route = ROUTES.CART;

  const bagIcon = document.createElement('i');
  bagIcon.className = 'bi bi-bag';
  bagIcon.setAttribute('aria-hidden', 'true');

  const bagLabel = document.createElement('span');
  bagLabel.className = 'header-bag-label';
  bagLabel.textContent = 'Bag';

  const bagBadge = document.createElement('span');
  bagBadge.id = 'header-bag-count';
  bagBadge.className = 'v-badge-count';
  bagBadge.textContent = String(getCartCount());

  const bagSr = document.createElement('span');
  bagSr.className = 'visually-hidden';
  bagSr.textContent = ' items in bag';

  bagLink.replaceChildren(bagIcon, bagLabel, bagBadge, bagSr);

  const menuBtn = document.createElement('button');
  menuBtn.type = 'button';
  menuBtn.className = 'v-icon-btn header-menu-btn';
  menuBtn.setAttribute('aria-label', 'Open navigation menu');
  const menuIcon = document.createElement('i');
  menuIcon.className = 'bi bi-list';
  menuIcon.style.fontSize = '1.35rem';
  menuIcon.setAttribute('aria-hidden', 'true');
  menuBtn.replaceChildren(menuIcon);
  menuBtn.addEventListener('click', () => openMobileNavDrawer(menuBtn));

  actions.replaceChildren(searchBtn, bagLink, authSlot, menuBtn);
  container.replaceChildren(left, actions);
  headerEl.replaceChildren(container);

  syncNavCategories(getState().categories);
  syncAuthUi(getState().user);
  initHeaderScrollObserver(announcementEl, headerEl);
}

/**
 * Adds .is-scrolled to the sticky header once the announcement bar scrolls out of view.
 */
function initHeaderScrollObserver(announcementEl, headerEl) {
  if (!announcementEl || !headerEl || typeof IntersectionObserver === 'undefined') {
    return;
  }

  const observer = new IntersectionObserver(
    (entries) => {
      const entry = entries[0];
      if (!entry) return;
      headerEl.classList.toggle('is-scrolled', !entry.isIntersecting);
    },
    { threshold: 0 },
  );

  observer.observe(announcementEl);
}

/**
 * Renders the Serena-&-Lily-inspired dark editorial footer:
 * split lifestyle newsletter banner, 4-column links directory, oversized architectural wordmark,
 * and centered bottom legal bar.
 */
function renderFooter() {
  const footerEl = document.getElementById('site-footer');
  if (!footerEl) {
    return;
  }

  // 1. Split Editorial Newsletter Banner (Photo Left + Dark Panel Right)
  const newsBanner = document.createElement('div');
  newsBanner.className = 'footer-newsletter-banner';

  const newsMedia = document.createElement('div');
  newsMedia.className = 'footer-newsletter-media';
  const newsSlides = FOOTER_NEWSLETTER_IMAGES.map((entry, idx) => {
    const slide = document.createElement('div');
    slide.className = `footer-newsletter-slide${idx === 0 ? ' is-active' : ''}`;

    const img = document.createElement('img');
    img.className = `footer-newsletter-img${idx === 0 ? ' is-active' : ''}`;
    img.src = entry.src;
    img.alt = '';
    img.width = entry.width;
    img.height = entry.height;
    img.style.objectPosition = entry.position;
    img.loading = 'lazy';

    slide.replaceChildren(img);
    return { slide, img };
  });
  newsMedia.replaceChildren(...newsSlides.map((s) => s.slide));

  if (footerRotationTimer) {
    window.clearInterval(footerRotationTimer);
    footerRotationTimer = null;
  }
  const reducedMotion = typeof window.matchMedia === 'function'
    && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!reducedMotion && typeof window.setInterval === 'function' && newsSlides.length > 1) {
    let activeSlideIdx = 0;
    footerRotationTimer = window.setInterval(() => {
      if (document.hidden || !footerEl.isConnected) return;
      newsSlides[activeSlideIdx].slide.classList.remove('is-active');
      newsSlides[activeSlideIdx].img.classList.remove('is-active');
      activeSlideIdx = (activeSlideIdx + 1) % newsSlides.length;
      newsSlides[activeSlideIdx].slide.classList.add('is-active');
      newsSlides[activeSlideIdx].img.classList.add('is-active');
    }, 4500);
  }

  const newsPanel = document.createElement('div');
  newsPanel.className = 'footer-newsletter-panel';

  const newsInner = document.createElement('div');
  newsInner.className = 'footer-newsletter-inner';

  const newsHeading = document.createElement('h2');
  newsHeading.className = 't-display-s footer-newsletter-title';
  newsHeading.textContent = 'Join our list to stay up to date on new arrivals';

  // Cadence Toggle Tabs (Daily / Weekly matching reference)
  const cadenceTabs = document.createElement('div');
  cadenceTabs.className = 'footer-newsletter-tabs';
  cadenceTabs.setAttribute('role', 'group');
  cadenceTabs.setAttribute('aria-label', 'Newsletter frequency preference');

  let selectedCadence = 'Daily';
  const dailyBtn = document.createElement('button');
  dailyBtn.type = 'button';
  dailyBtn.className = 'footer-newsletter-tab';
  dailyBtn.textContent = 'Daily';
  dailyBtn.setAttribute('aria-pressed', 'true');

  const weeklyBtn = document.createElement('button');
  weeklyBtn.type = 'button';
  weeklyBtn.className = 'footer-newsletter-tab';
  weeklyBtn.textContent = 'Weekly';
  weeklyBtn.setAttribute('aria-pressed', 'false');

  const selectCadence = (choice) => {
    selectedCadence = choice;
    dailyBtn.setAttribute('aria-pressed', String(choice === 'Daily'));
    weeklyBtn.setAttribute('aria-pressed', String(choice === 'Weekly'));
  };
  dailyBtn.addEventListener('click', () => selectCadence('Daily'));
  weeklyBtn.addEventListener('click', () => selectCadence('Weekly'));
  cadenceTabs.replaceChildren(dailyBtn, weeklyBtn);

  const form = document.createElement('form');
  form.className = 'footer-newsletter-form';
  form.setAttribute('novalidate', '');

  const label = document.createElement('label');
  label.className = 'visually-hidden';
  label.htmlFor = 'footer-newsletter-email';
  label.textContent = 'Email address for demo newsletter';

  const bar = document.createElement('div');
  bar.className = 'footer-newsletter-bar';

  const emailInput = document.createElement('input');
  emailInput.id = 'footer-newsletter-email';
  emailInput.name = 'email';
  emailInput.type = 'email';
  emailInput.autocomplete = 'email';
  emailInput.inputMode = 'email';
  emailInput.placeholder = 'Email';
  emailInput.className = 'footer-newsletter-input';
  emailInput.setAttribute('autocorrect', 'off');
  emailInput.setAttribute('autocapitalize', 'none');
  emailInput.setAttribute('spellcheck', 'false');

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'footer-newsletter-submit';
  submitBtn.setAttribute('aria-label', 'Subscribe to demo newsletter');
  const submitArrow = document.createElement('i');
  submitArrow.className = 'bi bi-arrow-right';
  submitArrow.setAttribute('aria-hidden', 'true');
  submitBtn.appendChild(submitArrow);

  bar.replaceChildren(emailInput, submitBtn);

  const errorEl = document.createElement('div');
  errorEl.id = 'footer-newsletter-error';
  errorEl.className = 'footer-newsletter-error';
  errorEl.hidden = true;
  errorEl.setAttribute('role', 'alert');

  const errorIcon = document.createElement('i');
  errorIcon.className = 'bi bi-exclamation-circle-fill';
  errorIcon.setAttribute('aria-hidden', 'true');
  const errorText = document.createElement('span');
  errorEl.replaceChildren(errorIcon, errorText);

  const isValidEmail = (val) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val);

  const setError = (msg) => {
    if (msg) {
      emailInput.setAttribute('aria-invalid', 'true');
      emailInput.setAttribute('aria-describedby', 'footer-newsletter-error');
      errorText.textContent = msg;
      errorEl.hidden = false;
    } else {
      emailInput.removeAttribute('aria-invalid');
      emailInput.removeAttribute('aria-describedby');
      errorEl.hidden = true;
      errorText.textContent = '';
    }
  };

  emailInput.addEventListener('input', () => {
    if (emailInput.getAttribute('aria-invalid') === 'true' && isValidEmail(emailInput.value.trim())) {
      setError('');
    }
  });

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    const val = emailInput.value.trim();
    if (!val) {
      setError('Please enter your email address.');
      emailInput.focus();
      return;
    }
    if (!isValidEmail(val)) {
      setError('Please enter a valid email address (for example, name@domain.com).');
      emailInput.focus();
      return;
    }
    setError('');
    emailInput.value = '';
    showToast(`Subscribed (${selectedCadence} digest) — demo validation only, nothing sent.`, {
      type: 'success',
    });
  });

  const newsDisclaimer = document.createElement('p');
  newsDisclaimer.className = 'footer-note';
  newsDisclaimer.textContent = 'Demo form only — enter an email to test validation. Nothing is sent or stored.';

  form.replaceChildren(label, bar, errorEl);
  newsInner.replaceChildren(newsHeading, cadenceTabs, form, newsDisclaimer);
  newsPanel.appendChild(newsInner);
  newsBanner.replaceChildren(newsMedia, newsPanel);

  // 2. Dark Footer Main Directory + Oversized Wordmark + Bottom Strip
  const mainSection = document.createElement('div');
  mainSection.className = 'footer-main';

  const container = document.createElement('div');
  container.className = 'vendra-container';

  const grid = document.createElement('div');
  grid.className = 'footer-grid';

  // Column 1: Customer Care & Account
  const careCol = document.createElement('div');
  const careHeading = document.createElement('h2');
  careHeading.className = 'footer-heading';
  careHeading.textContent = 'Shop & Care';
  const careList = document.createElement('ul');
  careList.className = 'footer-links';

  const careItems = [
    { label: 'All Products', href: '#/shop' },
    { label: 'Top Rated', href: '#/shop?sort=rating-desc' },
    { label: 'Shopping Bag', href: '#/cart' },
    { label: 'Checkout', href: '#/checkout' },
  ];

  for (const linkData of careItems) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'footer-link';
    a.href = linkData.href;
    a.textContent = linkData.label;
    li.appendChild(a);
    careList.appendChild(li);
  }

  const loginFooterLi = document.createElement('li');
  const loginFooterBtn = document.createElement('button');
  loginFooterBtn.type = 'button';
  loginFooterBtn.className = 'footer-link footer-link--btn';
  loginFooterBtn.textContent = 'Sign In / Create Account';
  loginFooterBtn.addEventListener('click', () => openAuthDialog({ triggerEl: loginFooterBtn }));
  loginFooterLi.appendChild(loginFooterBtn);
  careList.appendChild(loginFooterLi);
  careCol.replaceChildren(careHeading, careList);

  // Column 2: Dynamic API Categories
  const catCol = document.createElement('div');
  const catHeading = document.createElement('h2');
  catHeading.className = 'footer-heading';
  catHeading.textContent = 'Categories';
  const catList = document.createElement('ul');
  catList.id = 'footer-category-list';
  catList.className = 'footer-links';
  catCol.replaceChildren(catHeading, catList);

  // Column 3: Discover Vendra
  const brandCol = document.createElement('div');
  const brandHeading = document.createElement('h2');
  brandHeading.className = 'footer-heading';
  brandHeading.textContent = 'The Company';
  const brandList = document.createElement('ul');
  brandList.className = 'footer-links';
  for (const item of [
    { label: 'Home Editorial', href: '#/home' },
    { label: 'Curated Collections', href: '#/shop' },
    { label: 'Design Components', href: '#/components' },
    { label: 'Order Confirmation', href: '#/confirmation' },
  ]) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'footer-link';
    a.href = item.href;
    a.textContent = item.label;
    li.appendChild(a);
    brandList.appendChild(li);
  }
  brandCol.replaceChildren(brandHeading, brandList);

  // Column 4: Find Us
  const findCol = document.createElement('div');
  const findHeading = document.createElement('h2');
  findHeading.className = 'footer-heading';
  findHeading.textContent = 'Find Us';
  const findList = document.createElement('ul');
  findList.className = 'footer-links';
  for (const line of [
    DEMO_INFO.supportEmail,
    DEMO_INFO.supportLocation,
    BRAND.tagline,
  ]) {
    const li = document.createElement('li');
    const span = document.createElement('span');
    span.className = 'footer-meta-text';
    span.textContent = line;
    li.appendChild(span);
    findList.appendChild(li);
  }
  findCol.replaceChildren(findHeading, findList);

  // Column 5: Follow Us (aligned on same top row as the other columns)
  const followCol = document.createElement('div');
  const followHeading = document.createElement('h2');
  followHeading.className = 'footer-heading';
  followHeading.textContent = 'Follow Us';
  const socialList = document.createElement('ul');
  socialList.className = 'footer-links';
  for (const item of SOCIAL_PLACEHOLDERS) {
    const li = document.createElement('li');
    const socialLink = document.createElement('a');
    socialLink.className = 'footer-link footer-link--social';
    socialLink.href = '#';
    socialLink.setAttribute('aria-label', item.label);
    const icon = document.createElement('i');
    icon.className = `bi ${item.icon}`;
    icon.setAttribute('aria-hidden', 'true');
    const labelSpan = document.createElement('span');
    labelSpan.textContent = item.label.replace(' (demo placeholder)', '');
    socialLink.replaceChildren(icon, labelSpan);
    socialLink.addEventListener('click', (event) => {
      event.preventDefault();
      showToast('Social profiles are demo placeholders.', { type: 'info' });
    });
    li.appendChild(socialLink);
    socialList.appendChild(li);
  }
  followCol.replaceChildren(followHeading, socialList);

  grid.replaceChildren(careCol, catCol, brandCol, findCol, followCol);

  // Oversized architectural display wordmark (decorative watermark, aria-hidden)
  const wordmark = document.createElement('div');
  wordmark.className = 'footer-wordmark';
  wordmark.setAttribute('aria-hidden', 'true');
  wordmark.textContent = BRAND.name;

  const bottom = document.createElement('div');
  bottom.className = 'footer-bottom';

  const copyright = document.createElement('p');
  copyright.className = 'footer-note';
  copyright.textContent = DEMO_INFO.copyright;

  const legalRow = document.createElement('div');
  legalRow.className = 'footer-legal-links';
  for (const label of ['Privacy Policy', 'Terms & Conditions', 'Accessibility']) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'footer-legal-link';
    btn.textContent = label;
    btn.addEventListener('click', () => {
      showToast(`${label}: showcase storefront with local browser storage only.`, { type: 'info' });
    });
    legalRow.appendChild(btn);
  }

  bottom.replaceChildren(copyright, legalRow);
  container.replaceChildren(grid, wordmark, bottom);
  mainSection.appendChild(container);

  footerEl.replaceChildren(newsBanner, mainSection);
  syncFooterCategories(getState().categories);
}

/**
 * Updates footer category links dynamically from API categories (never hardcodes fake slugs).
 * @param {Array<{ slug: string, name: string }>} categories
 */
function syncFooterCategories(categories) {
  const list = document.getElementById('footer-category-list');
  if (!list) {
    return;
  }

  const items = [];
  const subset = Array.isArray(categories) ? categories.slice(0, 5) : [];

  for (const cat of subset) {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'footer-link';
    link.href = `#/shop?category=${encodeURIComponent(cat.slug)}`;
    link.textContent = cat.name;
    li.appendChild(link);
    items.push(li);
  }

  const allLi = document.createElement('li');
  const allLink = document.createElement('a');
  allLink.className = 'footer-link';
  allLink.href = '#/shop';
  allLink.textContent = subset.length > 0 ? 'Browse All Categories' : 'Explore Catalogue';
  allLi.appendChild(allLink);
  items.push(allLi);

  list.replaceChildren(...items);
}

/**
 * Updates desktop Categories navigation menu dynamically from loaded API categories.
 * @param {Array<{ slug: string, name: string }>} categories
 */
function syncNavCategories(categories) {
  const list = document.getElementById('nav-categories-list');
  const trigger = document.getElementById('nav-categories-trigger');
  const menu = document.getElementById('nav-categories-menu');
  if (!list) {
    return;
  }

  const subset = Array.isArray(categories) ? categories.slice(0, 12) : [];
  if (subset.length === 0) {
    const li = document.createElement('li');
    const a = document.createElement('a');
    a.className = 'primary-nav__dropdown-link';
    a.href = '#/shop';
    a.textContent = 'View all products';
    a.addEventListener('click', () => {
      if (menu) menu.hidden = true;
      trigger?.setAttribute('aria-expanded', 'false');
    });
    li.appendChild(a);
    list.replaceChildren(li);
    return;
  }

  const nodes = subset.map((cat) => {
    const li = document.createElement('li');
    const link = document.createElement('a');
    link.className = 'primary-nav__dropdown-link';
    link.href = `#/shop?category=${encodeURIComponent(cat.slug)}`;
    link.textContent = cat.name;
    link.addEventListener('click', () => {
      if (menu) menu.hidden = true;
      trigger?.setAttribute('aria-expanded', 'false');
    });
    li.appendChild(link);
    return li;
  });

  list.replaceChildren(...nodes);
}

/**
 * Syncs the header Log in button or signed-in Account dropdown with auth state.
 * @param {ReturnType<import('./auth.js').getCurrentUser>} user
 */
function syncAuthUi(user) {
  const slot = document.getElementById('header-auth-slot');
  if (!slot) {
    return;
  }

  if (!user) {
    const authBtns = document.createElement('div');
    authBtns.className = 'header-auth-buttons';

    const loginBtn = createButton({
      label: 'Log in',
      variant: 'outlined',
      size: 'sm',
      className: 'header-login-btn',
      ariaLabel: 'Log in to Vendra account',
      onClick: () => openAuthDialog({ initialMode: 'signin', triggerEl: loginBtn }),
    });
    loginBtn.id = 'nav-login-btn';

    const signupBtn = createButton({
      label: 'Sign up',
      variant: 'filled',
      size: 'sm',
      className: 'header-signup-btn',
      ariaLabel: 'Sign up for a Vendra account',
      onClick: () => openAuthDialog({ initialMode: 'signup', triggerEl: signupBtn }),
    });
    signupBtn.id = 'nav-signup-btn';

    authBtns.replaceChildren(loginBtn, signupBtn);
    slot.replaceChildren(authBtns);
    return;
  }

  const wrap = document.createElement('div');
  wrap.className = 'primary-nav__dropdown-wrap header-account-wrap';

  const displayName = `${user.firstName} ${user.lastName}`.trim() || user.username;
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.id = 'nav-account-trigger';
  trigger.className = 'header-account-trigger';
  trigger.setAttribute('aria-label', `${displayName} account menu`);
  trigger.setAttribute('aria-expanded', 'false');
  trigger.setAttribute('aria-controls', 'nav-account-menu');

  const avatarCircle = document.createElement('span');
  avatarCircle.className = 'header-account-avatar';
  avatarCircle.setAttribute('aria-hidden', 'true');

  const fallbackText = ((user.firstName || user.username || 'V').charAt(0) + (user.lastName ? user.lastName.charAt(0) : '')).toUpperCase();
  const initialSpan = document.createElement('span');
  initialSpan.className = 'header-account-avatar-initials';
  initialSpan.textContent = fallbackText;
  avatarCircle.appendChild(initialSpan);

  const chev = document.createElement('i');
  chev.className = 'bi bi-chevron-down primary-nav__chevron header-account-chevron';
  chev.setAttribute('aria-hidden', 'true');

  trigger.replaceChildren(avatarCircle, chev);

  const menu = document.createElement('div');
  menu.id = 'nav-account-menu';
  menu.className = 'primary-nav__dropdown header-account-menu';
  menu.hidden = true;

  const profileBox = document.createElement('div');
  profileBox.className = 'header-account-profile';
  const fullName = document.createElement('p');
  fullName.className = 't-label-l mb-0';
  fullName.textContent = `${user.firstName} ${user.lastName}`.trim() || user.username;
  const emailLine = document.createElement('p');
  emailLine.className = 't-body-s t-muted mb-0';
  emailLine.textContent = user.email || `@${user.username}`;
  profileBox.replaceChildren(fullName, emailLine);

  const bagLink = document.createElement('a');
  bagLink.className = 'primary-nav__dropdown-link';
  bagLink.href = '#/cart';
  bagLink.textContent = 'Shopping Bag';

  const checkoutLink = document.createElement('a');
  checkoutLink.className = 'primary-nav__dropdown-link';
  checkoutLink.href = '#/checkout';
  checkoutLink.textContent = 'Checkout';

  const logoutBtn = createButton({
    label: 'Sign Out',
    variant: 'outlined',
    size: 'sm',
    iconStart: 'bi-box-arrow-right',
    className: 'w-100 mt-2',
    onClick: () => {
      menu.hidden = true;
      trigger.setAttribute('aria-expanded', 'false');
      logoutUser();
    },
  });
  logoutBtn.id = 'nav-logout-btn';

  const closeMenu = (restoreFocus = false) => {
    if (menu.hidden) return;
    menu.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) {
      trigger.focus();
    }
  };

  bagLink.addEventListener('click', () => closeMenu(false));
  checkoutLink.addEventListener('click', () => closeMenu(false));

  trigger.addEventListener('click', (event) => {
    event.stopPropagation();
    const nextOpen = menu.hidden;
    menu.hidden = !nextOpen;
    trigger.setAttribute('aria-expanded', String(nextOpen));
  });

  wrap.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && !menu.hidden) {
      event.preventDefault();
      closeMenu(true);
    }
  });

  document.addEventListener('click', (event) => {
    if (!menu.hidden && !wrap.contains(event.target) && wrap.isConnected) {
      closeMenu(false);
    }
  });

  menu.replaceChildren(profileBox, bagLink, checkoutLink, logoutBtn);
  wrap.replaceChildren(trigger, menu);
  slot.replaceChildren(wrap);
}

/**
 * Updates active navigation state and header bag count badge.
 */
function syncShellUi(state) {
  const activeRoute = state.currentRoute?.name;
  const links = document.querySelectorAll('[data-route]');
  for (const link of links) {
    if (link.dataset.route === activeRoute) {
      link.setAttribute('aria-current', 'page');
    } else {
      link.removeAttribute('aria-current');
    }
  }

  const bagBadge = document.getElementById('header-bag-count');
  if (bagBadge) {
    const count = getCartCount(state.cart);
    bagBadge.textContent = String(count);
    if (count > lastCartCount) {
      bagBadge.classList.remove('is-popping');
      void bagBadge.offsetWidth;
      bagBadge.classList.add('is-popping');
    }
    lastCartCount = count;
  }
}

function getRouteTitle(route) {
  if (route.name === ROUTES.SHOP) {
    const q = String(route.query?.q || '').trim();
    const cat = String(route.query?.category || '').trim();
    if (q) return `Search: ${q} | Shop | ${BRAND.title}`;
    if (cat) {
      const match = getState().categories.find((c) => c.slug === cat);
      const catName = match?.name || cat.replaceAll('-', ' ');
      return `${catName} | Shop | ${BRAND.title}`;
    }
  }
  return ROUTE_TITLES[route.name] || ROUTE_TITLES[ROUTES.HOME];
}

/**
 * Renders the active route view inside #app-view and manages title/scroll/focus.
 * Preserves in-place Shop state and focus during same-view URL filter/search sync.
 * @param {ReturnType<import('./router.js').parseHash>} route
 */
function handleRouteChange(route) {
  const navMenu = document.getElementById('nav-categories-menu');
  const navTrigger = document.getElementById('nav-categories-trigger');
  if (navMenu && !navMenu.hidden) {
    navMenu.hidden = true;
    navTrigger?.setAttribute('aria-expanded', 'false');
  }
  const accMenu = document.getElementById('nav-account-menu');
  const accTrigger = document.getElementById('nav-account-trigger');
  if (accMenu && !accMenu.hidden) {
    accMenu.hidden = true;
    accTrigger?.setAttribute('aria-expanded', 'false');
  }

  const prevRouteName = getState().currentRoute?.name;
  setState({ currentRoute: route });

  const viewRoot = document.getElementById('app-view');
  if (!viewRoot) {
    return;
  }

  document.title = getRouteTitle(route);

  const isInPlaceShopUpdate = route.name === ROUTES.SHOP
    && prevRouteName === ROUTES.SHOP
    && Boolean(viewRoot.querySelector('[data-view="shop"]'));

  switch (route.name) {
    case ROUTES.HOME:
      renderHomeView(viewRoot);
      break;
    case ROUTES.SHOP:
      renderShopView(viewRoot, route);
      break;
    case ROUTES.PRODUCT:
      renderProductDetailsView(viewRoot, route.params.id);
      break;
    case ROUTES.CART:
      renderCartView(viewRoot);
      break;
    case ROUTES.CHECKOUT:
      renderCheckoutView(viewRoot);
      break;
    case ROUTES.CONFIRMATION:
      renderConfirmationView(viewRoot);
      break;
    case ROUTES.COMPONENTS:
      renderComponentsShowcaseView(viewRoot);
      break;
    default:
      renderNotFoundState(viewRoot, route.path);
      break;
  }

  if (!isInPlaceShopUpdate) {
    window.scrollTo({ top: 0, behavior: 'auto' });
    focusMainContent();
  }
}

/**
 * Preloads DummyJSON categories quietly so persistent shell links reflect real API data.
 */
async function preloadCategories() {
  try {
    const categories = await fetchCategories();
    if (categories.length > 0) {
      setState({ categories });
    }
  } catch {
    // Non-blocking: views display explicit retry UI when API data is requested.
  }
}

function bootstrap() {
  initCart();
  initWishlist();
  initAuth();
  lastCartCount = getCartCount(getState().cart);

  renderHeaderAndAnnouncement();
  renderFooter();

  subscribe((nextState, prevState) => {
    syncShellUi(nextState);
    if (nextState.categories !== prevState.categories) {
      syncFooterCategories(nextState.categories);
      syncNavCategories(nextState.categories);
    }
    if (nextState.user !== prevState.user) {
      syncAuthUi(nextState.user);
    }
  });

  initRouter(handleRouteChange);
  syncShellUi(getState());
  preloadCategories();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
