/**
 * @file api.js
 * DummyJSON Products API client with timeout, cancellation, and category caching.
 * Full catalog queries are implemented cleanly here and wired in Phases 3-5.
 */

import { API_BASE_URL, ENDPOINTS, PAGINATION, REQUEST_TIMEOUT_MS } from './config.js';

let categoriesCache = null;
let homeBundleCache = null;
const shopQueryCache = new Map();
const productDetailCache = new Map();

const MAX_SHOP_CACHE_ENTRIES = 25;

/**
 * Maps UI sort keys to DummyJSON API sortBy & order pairs.
 * @param {string} sortKey
 * @returns {{ sortBy: string, order: string }}
 */
export function mapSortToApiParams(sortKey) {
  switch (sortKey) {
    case 'price-asc':
      return { sortBy: 'price', order: 'asc' };
    case 'price-desc':
      return { sortBy: 'price', order: 'desc' };
    case 'rating-desc':
      return { sortBy: 'rating', order: 'desc' };
    case 'title-asc':
      return { sortBy: 'title', order: 'asc' };
    default:
      return { sortBy: '', order: '' };
  }
}

/**
 * Sorts a product array locally for consistent ordering across combined/filtered queries.
 * @param {Array<Record<string, any>>} items
 * @param {string} sortKey
 * @returns {Array<Record<string, any>>}
 */
export function sortProductsLocally(items, sortKey) {
  if (!Array.isArray(items) || items.length <= 1 || !sortKey || sortKey === 'featured') {
    return Array.isArray(items) ? [...items] : [];
  }

  switch (sortKey) {
    case 'price-asc':
      return items.toSorted((a, b) => (Number(a.price) || 0) - (Number(b.price) || 0));
    case 'price-desc':
      return items.toSorted((a, b) => (Number(b.price) || 0) - (Number(a.price) || 0));
    case 'rating-desc':
      return items.toSorted((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
    case 'title-asc':
      return items.toSorted((a, b) => String(a.title || '').localeCompare(String(b.title || '')));
    default:
      return [...items];
  }
}

/**
 * Normalizes a DummyJSON category entry (string or { slug, name, url }).
 * @param {string | { slug?: string, name?: string, url?: string }} entry
 * @returns {{ slug: string, name: string }}
 */
export function normalizeCategory(entry) {
  if (typeof entry === 'string') {
    const slug = entry.trim();
    return {
      slug,
      name: formatCategorySlug(slug),
    };
  }

  if (entry && typeof entry === 'object') {
    const slug = String(entry.slug || entry.name || '').trim();
    const name = entry.name ? String(entry.name).trim() : formatCategorySlug(slug);
    return { slug, name };
  }

  return { slug: '', name: '' };
}

/**
 * Converts a category slug like "mens-shirts" into "Mens Shirts".
 * @param {string} slug
 * @returns {string}
 */
export function formatCategorySlug(slug) {
  return String(slug || '')
    .split('-')
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

/**
 * Executes a JSON fetch request with timeout and optional caller AbortSignal.
 * @param {string} pathAndQuery
 * @param {AbortSignal} [userSignal]
 * @returns {Promise<any>}
 */
async function fetchJson(pathAndQuery, userSignal) {
  const url = `${API_BASE_URL}${pathAndQuery}`;
  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const signal = userSignal ? AbortSignal.any([userSignal, timeoutSignal]) : timeoutSignal;

  const response = await fetch(url, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    const err = new Error(`API request failed (${response.status} ${response.statusText})`);
    err.status = response.status;
    throw err;
  }

  return response.json();
}

/**
 * Fetches paginated products.
 * @param {{ limit?: number, skip?: number, sortBy?: string, order?: string, signal?: AbortSignal }} [options]
 */
export async function fetchProducts(options = {}) {
  const {
    limit = PAGINATION.defaultLimit,
    skip = 0,
    sortBy = '',
    order = '',
    signal,
  } = options;

  const params = new URLSearchParams({
    limit: String(limit),
    skip: String(skip),
  });

  if (sortBy && order) {
    params.set('sortBy', sortBy);
    params.set('order', order);
  }

  return fetchJson(`${ENDPOINTS.products}?${params.toString()}`, signal);
}

/**
 * Searches products by query string.
 * @param {string} query
 * @param {{ limit?: number, skip?: number, sortBy?: string, order?: string, signal?: AbortSignal }} [options]
 */
export async function searchProducts(query, options = {}) {
  const {
    limit = PAGINATION.defaultLimit,
    skip = 0,
    sortBy = '',
    order = '',
    signal,
  } = options;

  const params = new URLSearchParams({
    q: String(query || '').trim(),
    limit: String(limit),
    skip: String(skip),
  });

  if (sortBy && order) {
    params.set('sortBy', sortBy);
    params.set('order', order);
  }

  return fetchJson(`${ENDPOINTS.search}?${params.toString()}`, signal);
}

/**
 * Fetches and caches normalized categories from DummyJSON.
 * @param {AbortSignal} [signal]
 * @returns {Promise<Array<{ slug: string, name: string }>>}
 */
export async function fetchCategories(signal) {
  if (Array.isArray(categoriesCache) && categoriesCache.length > 0) {
    return categoriesCache;
  }

  const raw = await fetchJson(ENDPOINTS.categories, signal);
  const normalized = Array.isArray(raw)
    ? raw.map(normalizeCategory).filter((cat) => Boolean(cat.slug))
    : [];

  categoriesCache = normalized;
  return normalized;
}

/**
 * Fetches products belonging to a specific category slug.
 * @param {string} slug
 * @param {{ limit?: number, skip?: number, sortBy?: string, order?: string, signal?: AbortSignal }} [options]
 */
export async function fetchProductsByCategory(slug, options = {}) {
  const {
    limit = PAGINATION.defaultLimit,
    skip = 0,
    sortBy = '',
    order = '',
    signal,
  } = options;

  const params = new URLSearchParams({
    limit: String(limit),
    skip: String(skip),
  });

  if (sortBy && order) {
    params.set('sortBy', sortBy);
    params.set('order', order);
  }

  return fetchJson(`${ENDPOINTS.category(slug)}?${params.toString()}`, signal);
}

/**
 * Fetches and caches full details for a single product by ID.
 * @param {string | number} id
 * @param {AbortSignal} [signal]
 * @param {{ forceRefresh?: boolean }} [options]
 */
export async function fetchProductById(id, signal, options = {}) {
  const key = String(id || '').trim();
  if (!key) {
    const err = new Error('Missing product identifier.');
    err.status = 404;
    throw err;
  }

  if (!options.forceRefresh && productDetailCache.has(key)) {
    return productDetailCache.get(key);
  }

  const product = await fetchJson(ENDPOINTS.product(key), signal);
  if (product && product.id) {
    productDetailCache.set(String(product.id), product);
  }
  return product;
}

/**
 * Authenticates a user against DummyJSON's /auth/login endpoint.
 * @param {{ username: string, password: string, expiresInMins?: number, signal?: AbortSignal }} credentials
 * @returns {Promise<Record<string, any>>}
 */
export async function loginUser(credentials) {
  const {
    username = '',
    password = '',
    expiresInMins = 60,
    signal,
  } = credentials || {};

  const timeoutSignal = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSignal]) : timeoutSignal;

  const response = await fetch(`${API_BASE_URL}${ENDPOINTS.login}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      username: String(username).trim(),
      password: String(password),
      expiresInMins,
    }),
    signal: combinedSignal,
  });

  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    const msg = data?.message || `Sign in failed (${response.status}).`;
    const err = new Error(msg);
    err.status = response.status;
    throw err;
  }

  return data;
}

/**
 * Fetches related products in the same category, excluding the active product.
 * @param {string} categorySlug
 * @param {string | number} excludeId
 * @param {number} [limit]
 * @param {AbortSignal} [signal]
 */
export async function fetchRelatedProducts(categorySlug, excludeId, limit = PAGINATION.relatedLimit, signal) {
  if (!categorySlug) {
    return [];
  }
  const res = await fetchProductsByCategory(categorySlug, { limit: limit + 2, skip: 0, signal });
  const list = Array.isArray(res?.products) ? res.products : [];
  return list.filter((p) => Number(p.id) !== Number(excludeId)).slice(0, limit);
}

/**
 * Fetches and caches all live DummyJSON data needed for the Homepage:
 * categories with representative images, hero showcase picks, featured, top rated,
 * best value (highest discount), and collection highlights.
 * @param {{ signal?: AbortSignal, forceRefresh?: boolean }} [options]
 */
export async function fetchHomepageData(options = {}) {
  const { signal, forceRefresh = false } = options;

  if (!forceRefresh && homeBundleCache) {
    return homeBundleCache;
  }

  const [categories, catalogRes, topRatedRes] = await Promise.all([
    fetchCategories(signal),
    fetchProducts({ limit: 100, skip: 0, signal }),
    fetchProducts({ limit: 4, skip: 0, sortBy: 'rating', order: 'desc', signal }),
  ]);

  const catalogProducts = Array.isArray(catalogRes?.products) ? catalogRes.products : [];
  const topRated = Array.isArray(topRatedRes?.products) && topRatedRes.products.length > 0
    ? topRatedRes.products.slice(0, 4)
    : catalogProducts.toSorted((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0)).slice(0, 4);

  // Map representative product image per category slug from catalog slice
  const categoryProductMap = new Map();
  for (const product of catalogProducts) {
    if (product?.category && !categoryProductMap.has(product.category)) {
      categoryProductMap.set(product.category, product);
    }
  }

  // Pick up to 8 categories for Discovery strip and 4 distinct categories for Featured Collections
  const discoveryCategories = categories.slice(0, 8);
  const collectionCategories = categories.length >= 12
    ? categories.slice(8, 12)
    : categories.slice(Math.max(0, categories.length - 4));

  const displayedCats = [...discoveryCategories, ...collectionCategories];
  const missingSlugs = [...new Set(
    displayedCats
      .map((c) => c.slug)
      .filter((slug) => slug && !categoryProductMap.has(slug)),
  )];

  if (missingSlugs.length > 0) {
    const extras = await Promise.allSettled(
      missingSlugs.map((slug) => fetchProductsByCategory(slug, { limit: 1, signal })),
    );
    extras.forEach((result, index) => {
      if (result.status === 'fulfilled') {
        const first = result.value?.products?.[0];
        if (first) {
          categoryProductMap.set(missingSlugs[index], first);
        }
      }
    });
  }

  const enrichCategory = (cat) => {
    const sample = categoryProductMap.get(cat.slug);
    return {
      ...cat,
      image: sample?.thumbnail || sample?.images?.[0] || '',
      sampleTitle: sample?.title || '',
    };
  };

  // Pick 3 distinct high-rated products from different categories for the art-directed Hero
  const heroProducts = [];
  const heroCategoriesSeen = new Set();
  const sortedForHero = catalogProducts.toSorted((a, b) => (Number(b.rating) || 0) - (Number(a.rating) || 0));
  for (const p of sortedForHero) {
    if (p?.thumbnail && !heroCategoriesSeen.has(p.category)) {
      heroProducts.push(p);
      heroCategoriesSeen.add(p.category);
    }
    if (heroProducts.length === 3) break;
  }
  if (heroProducts.length < 3) {
    for (const p of sortedForHero) {
      if (!heroProducts.some((item) => item.id === p.id)) {
        heroProducts.push(p);
      }
      if (heroProducts.length === 3) break;
    }
  }

  // Pick 4 diverse Featured products (excluding the first hero highlight when possible)
  const heroIds = new Set(heroProducts.map((p) => p.id));
  const featured = [];
  const featuredCats = new Set();
  for (const p of catalogProducts) {
    if (!heroIds.has(p.id) && !featuredCats.has(p.category)) {
      featured.push(p);
      featuredCats.add(p.category);
    }
    if (featured.length === 4) break;
  }
  if (featured.length < 4) {
    for (const p of catalogProducts) {
      if (!featured.some((item) => item.id === p.id)) {
        featured.push(p);
      }
      if (featured.length === 4) break;
    }
  }

  // Best Value: top 4 by discountPercentage
  const bestValue = catalogProducts
    .toSorted((a, b) => (Number(b.discountPercentage) || 0) - (Number(a.discountPercentage) || 0))
    .slice(0, 4);

  const bundle = {
    categories,
    discoveryCategories: discoveryCategories.map(enrichCategory),
    collectionCategories: collectionCategories.map(enrichCategory),
    heroProducts,
    featured,
    topRated,
    bestValue,
    catalogSample: catalogProducts,
  };

  homeBundleCache = bundle;
  return bundle;
}

/**
 * Retrieves paginated, searched, filtered, and sorted products for the Shop page.
 * Handles combined search + category, price range, and minimum rating seamlessly
 * using DummyJSON API endpoints plus client filtering/pagination where the API
 * does not support combined parameters.
 * @param {{
 *   q?: string,
 *   category?: string,
 *   sort?: string,
 *   minPrice?: string | number,
 *   maxPrice?: string | number,
 *   minRating?: string | number,
 *   page?: number,
 *   limit?: number,
 *   signal?: AbortSignal,
 *   forceRefresh?: boolean
 * }} [params]
 * @returns {Promise<{ products: Array<Record<string, any>>, total: number, page: number, totalPages: number, limit: number, skip: number }>}
 */
export async function fetchShopCatalog(params = {}) {
  const {
    q = '',
    category = '',
    sort = 'featured',
    minPrice = '',
    maxPrice = '',
    minRating = '',
    page = 1,
    limit = PAGINATION.defaultLimit,
    signal,
    forceRefresh = false,
  } = params;

  const trimmedQ = String(q || '').trim();
  const trimmedCategory = String(category || '').trim();
  const parsedMinPrice = minPrice !== '' && Number.isFinite(Number(minPrice)) ? Number(minPrice) : null;
  const parsedMaxPrice = maxPrice !== '' && Number.isFinite(Number(maxPrice)) ? Number(maxPrice) : null;
  const parsedMinRating = minRating !== '' && Number.isFinite(Number(minRating)) ? Number(minRating) : null;

  const safePage = Math.max(1, Math.floor(Number(page) || 1));
  const safeLimit = Math.max(1, Math.floor(Number(limit) || PAGINATION.defaultLimit));

  const needsClientFiltering = Boolean(
    (trimmedQ && trimmedCategory)
    || parsedMinPrice !== null
    || parsedMaxPrice !== null
    || parsedMinRating !== null
    || ((trimmedQ || trimmedCategory) && sort !== 'featured'),
  );

  const apiSort = mapSortToApiParams(sort);

  // Build deterministic cache key for raw source query
  const sourceKey = needsClientFiltering
    ? `full|q=${trimmedQ}|cat=${trimmedCategory}`
    : `paged|q=${trimmedQ}|cat=${trimmedCategory}|sort=${sort}|page=${safePage}|limit=${safeLimit}`;

  let rawResponse = !forceRefresh ? shopQueryCache.get(sourceKey) : null;

  if (!rawResponse) {
    if (needsClientFiltering) {
      if (trimmedQ) {
        // Search all matches via /products/search?limit=0, then apply category/price/rating locally
        rawResponse = await searchProducts(trimmedQ, { limit: 0, skip: 0, signal });
      } else if (trimmedCategory) {
        rawResponse = await fetchProductsByCategory(trimmedCategory, { limit: 0, skip: 0, signal });
      } else {
        rawResponse = await fetchProducts({ limit: 0, skip: 0, signal });
      }
    } else {
      const skip = (safePage - 1) * safeLimit;
      if (trimmedQ) {
        rawResponse = await searchProducts(trimmedQ, {
          limit: safeLimit,
          skip,
          sortBy: apiSort.sortBy,
          order: apiSort.order,
          signal,
        });
      } else if (trimmedCategory) {
        rawResponse = await fetchProductsByCategory(trimmedCategory, {
          limit: safeLimit,
          skip,
          sortBy: apiSort.sortBy,
          order: apiSort.order,
          signal,
        });
      } else {
        rawResponse = await fetchProducts({
          limit: safeLimit,
          skip,
          sortBy: apiSort.sortBy,
          order: apiSort.order,
          signal,
        });
      }
    }

    if (shopQueryCache.size >= MAX_SHOP_CACHE_ENTRIES) {
      const oldestKey = shopQueryCache.keys().next().value;
      if (oldestKey !== undefined) {
        shopQueryCache.delete(oldestKey);
      }
    }
    shopQueryCache.set(sourceKey, rawResponse);
  }

  const rawProducts = Array.isArray(rawResponse?.products) ? rawResponse.products : [];

  if (!needsClientFiltering) {
    const total = Number(rawResponse?.total) || rawProducts.length;
    const totalPages = Math.max(1, Math.ceil(total / safeLimit));
    const sorted = sort !== 'featured' ? sortProductsLocally(rawProducts, sort) : rawProducts;
    const skip = (safePage - 1) * safeLimit;

    return {
      products: sorted,
      total,
      page: Math.min(safePage, totalPages),
      totalPages,
      limit: safeLimit,
      skip,
    };
  }

  let filtered = rawProducts;

  if (trimmedCategory) {
    filtered = filtered.filter((p) => String(p.category || '') === trimmedCategory);
  }

  if (parsedMinPrice !== null) {
    filtered = filtered.filter((p) => Number(p.price) >= parsedMinPrice);
  }

  if (parsedMaxPrice !== null) {
    filtered = filtered.filter((p) => Number(p.price) <= parsedMaxPrice);
  }

  if (parsedMinRating !== null) {
    filtered = filtered.filter((p) => Number(p.rating) >= parsedMinRating);
  }

  const sorted = sortProductsLocally(filtered, sort);
  const total = sorted.length;
  const totalPages = Math.max(1, Math.ceil(total / safeLimit));
  const clampedPage = Math.min(safePage, totalPages);
  const skip = (clampedPage - 1) * safeLimit;
  const pagedProducts = sorted.slice(skip, skip + safeLimit);

  return {
    products: pagedProducts,
    total,
    page: clampedPage,
    totalPages,
    limit: safeLimit,
    skip,
  };
}
