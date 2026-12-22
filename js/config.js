/**
 * @file config.js
 * Central configuration constants for Vendra SPA.
 * Leaf module: no internal imports.
 */

export const BRAND = Object.freeze({
  name: 'VENDRA',
  title: 'Vendra',
  tagline: 'Discover More. Live Better.',
  announcement: 'Discover something worth loving.',
  logos: Object.freeze({
    favicon: './assets/logo/svg/vendra-app-icon.svg',
    horizontalPrimary: './assets/logo/svg/vendra-horizontal-primary.svg',
    horizontalReversed: './assets/logo/svg/vendra-horizontal-reversed.svg',
    iconPrimary: './assets/logo/svg/vendra-icon-primary.svg',
    iconReversed: './assets/logo/svg/vendra-icon-reversed.svg',
  }),
});

export const API_BASE_URL = 'https://dummyjson.com';

export const ENDPOINTS = Object.freeze({
  products: '/products',
  search: '/products/search',
  categories: '/products/categories',
  category: (slug) => `/products/category/${encodeURIComponent(slug)}`,
  product: (id) => `/products/${encodeURIComponent(id)}`,
  login: '/auth/login',
});

export const PAGINATION = Object.freeze({
  defaultLimit: 12,
  featuredLimit: 8,
  relatedLimit: 4,
});

export const REQUEST_TIMEOUT_MS = 10_000;

export const STORAGE_KEYS = Object.freeze({
  cart: 'vendra_cart_v1',
  wishlist: 'vendra_wishlist_v1',
  lastOrder: 'vendra_last_order_v1',
  auth: 'vendra_auth_v1',
  users: 'vendra_users_v1',
});

export const CURRENCY_CONFIG = Object.freeze({
  locale: 'en-US',
  currency: 'USD',
});

export const ROUTES = Object.freeze({
  HOME: 'home',
  SHOP: 'shop',
  PRODUCT: 'product',
  CART: 'cart',
  CHECKOUT: 'checkout',
  CONFIRMATION: 'confirmation',
  COMPONENTS: 'components',
  NOT_FOUND: 'not-found',
});

export const NAV_LINKS = Object.freeze([
  { route: ROUTES.HOME, href: '#/home', label: 'Home' },
  { route: ROUTES.SHOP, href: '#/shop', label: 'Shop' },
]);

export const DEMO_INFO = Object.freeze({
  supportEmail: 'hello@vendra.demo (Placeholder)',
  supportLocation: 'Frontend Demo · No real orders processed',
  copyright: '© 2026 Vendra Demo Storefront. Built for P1000 Capstone.',
});

export const SORT_OPTIONS = Object.freeze([
  { value: 'featured', label: 'Featured' },
  { value: 'price-asc', label: 'Price: Low to High' },
  { value: 'price-desc', label: 'Price: High to Low' },
  { value: 'rating-desc', label: 'Highest Rated' },
  { value: 'title-asc', label: 'Name: A to Z' },
]);
