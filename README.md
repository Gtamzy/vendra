# Vendra — Multi-Category E-Commerce Storefront

> **Discover More. Live Better.**  
> A Luxury Minimal, responsive single-page e-commerce storefront built with HTML5, CSS3 design tokens, Bootstrap 5 grid utilities, vanilla ES6+ JavaScript modules, and the DummyJSON Products API.

---

## Overview

Vendra is a frontend demonstration storefront built for the **P1000 AI-Powered Web Development Capstone** (December 2026). It implements a complete end-to-end e-commerce customer journey without external JS frameworks or build steps:

`Discover (Home) → Browse & Filter (Shop) → Product Details → Add to Bag → Shopping Bag → Checkout → Order Confirmation`

All orders, deliveries, and customer notifications are **simulated client-side**. No real payments, accounts, or backend order writes occur.

---

## Features

- **Editorial Homepage (`#/home`)**:
  - Sticky blur header with animated route indicator, global search overlay (`<dialog>`), bag item count badge, and accessible mobile navigation drawer.
  - Hero showcase with spotlight product and detail chips sourced live from DummyJSON.
  - Category discovery strip, Featured / Top Rated / Best Value product rows, promotional tiles, Featured Collections (`#F5F5F5` full-bleed media presentation), brand values band, dark CTA band, and demo newsletter validation form.
- **Shop Catalogue (`#/shop`)**:
  - URL-synced search, category filters, price range inputs, minimum rating filter, active filter chips, sorting (Featured, Price Low/High, Highest Rated, Name A–Z), 3/4-column density toggle, and numbered ellipsis pagination.
  - Desktop sticky filter sidebar and mobile slide-in `<dialog>` filter drawer.
  - Supports searching alongside a selected category on the client with accurate totals.
- **Product Details (`#/product/:id`)**:
  - Multi-image gallery (`images[]` with `thumbnail` fallback and broken-image V. monogram fallback).
  - Stock-aware quantity stepper (`min 1`), Add to Bag feedback toasts, wishlist toggle persisted in `localStorage`, same-category related products, and WAI-ARIA tabs (**Description**, **Additional Information**, **Reviews** with live 5-to-1 rating breakdown calculated from API `reviews[]`).
- **Shopping Bag (`#/cart`)**:
  - Line-by-line quantity controls (clamped between `1` and available stock), unit pricing, live line subtotals, individual removal, and **Clear bag** confirmation via native modal `<dialog>`.
  - Persists safely to `localStorage` with defensive normalization against corrupted storage data and duplicate item IDs.
  - Dedicated empty-bag state (*"Your bag is waiting for something special."*).
- **Simulated Checkout & Confirmation (`#/checkout`, `#/confirmation`)**:
  - Collects customer details and delivery address with semantic `autocomplete` tokens and **no payment fields**.
  - Accessible post-interaction validation (blur validation, immediate clear on input fix, focus-first-invalid on submit, live screen-reader announcements).
  - Mirrors bag totals in real time, blocks empty-cart checkout, generates a `VND-XXXXXX` reference, stores confirmation in `sessionStorage` + state (never `localStorage`), clears the bag, and guards `#/confirmation` against unsubmitted direct access.

---

## Tech Stack

- **Markup & Layout**: Semantic HTML5, CSS3 Custom Properties (`:root` design token palette), Bootstrap 5.3.3 CDN (grid and spacing/display utilities)
- **Icons & Typography**: Bootstrap Icons 1.11.3 CDN, Google Fonts (`Cormorant Garamond` display & `DM Sans` UI/body)
- **JavaScript**: Vanilla ES6+ Modules (`<script type="module" src="./js/app.js">`), hash router, reactive store (`subscribe` / `setState`), `Intl.NumberFormat` USD formatting, `AbortController` request cancellation
- **Data Source**: [DummyJSON Products REST API](https://dummyjson.com/docs/products)
- **Persistence**: `localStorage` (`vendra_cart_v1`, `vendra_wishlist_v1`) and `sessionStorage` (`vendra_last_order_v1`)

---

## API Integration

All catalog, category, search, and product detail views fetch live JSON from `https://dummyjson.com`:

| Feature | Endpoint | Notes |
|---|---|---|
| Paginated catalogue | `/products?limit=12&skip=0` | Supports `sortBy` & `order` |
| Search | `/products/search?q=...` | Debounced input + client category intersection when combined |
| Categories | `/products/categories` | Normalized for string or `{ slug, name }` responses |
| Category filter | `/products/category/{slug}` | Cached per category; used for Shop & related products |
| Product details | `/products/{id}` | In-memory cache + 404 unavailable state handling |

---

## Folder Structure

```text
vendra/
├── index.html                 # SPA shell, fonts, Bootstrap CDN, live regions
├── README.md                  # Project documentation
├── assets/
│   └── logo/
│       ├── png/               # Official VENDRA horizontal, stacked, and app icon PNGs
│       └── svg/               # Official VENDRA SVG brand marks & favicon
├── css/
│   ├── style.css              # Design tokens (:root), typography, page layouts
│   ├── components.css         # Buttons, cards, forms, dialogs, toasts, skeletons
│   └── responsive.css         # Mobile, tablet, desktop breakpoints & forced-colors
└── js/
    ├── config.js              # API endpoints, pagination defaults, routes, storage keys
    ├── state.js               # Immutable state store + pub/sub listener registry
    ├── api.js                 # DummyJSON fetch wrappers, caching, sorting helpers
    ├── router.js              # Hash router & URL query serialization
    ├── ui.js                  # Shared accessible components, dialogs, steppers, toasts
    ├── wishlist.js            # Wishlist persistence & button state synchronization
    ├── cart.js                # Shopping bag state, storage hardening, Bag view
    ├── products.js            # Homepage, Shop Catalogue view & internal Showcase
    ├── product-details.js     # Product Details gallery, tabs, reviews, related items
    ├── checkout.js            # Checkout validation, order generation, Confirmation view
    └── app.js                 # Entry point, header/footer shell, route orchestration
```

---

## How to Run Locally

Because Vendra uses native browser **ES6 modules**, opening `index.html` directly over `file://` is blocked by CORS. Serve the project folder over any local static HTTP server:

```bash
# Option 1: Python 3
python -m http.server 4173

# Option 2: Node.js static server
npx serve -l 4173 .
```

Then visit `http://localhost:4173/#/home`.

---

## Deployment & Links

Vendra requires **no build step or bundler** and deploys directly as a static site to GitHub Pages, Netlify, or Vercel.

- **Live URL**: *Configure after static deployment (GitHub Pages / Netlify / Vercel)*
- **GitHub URL**: *Configure repository URL prior to submission*
