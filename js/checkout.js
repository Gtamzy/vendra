/**
 * @file checkout.js
 * Checkout form, accessible validation, live order summary, and simulated order confirmation.
 * Stores order confirmation only in sessionStorage and shared memory state (never localStorage).
 */

import { ROUTES, STORAGE_KEYS } from './config.js';
import {
  buildSummaryBreakdownNodes,
  clearCart,
  getCartCount,
  getCartSubtotal,
  getCartTotal,
  getLineSubtotal,
} from './cart.js';
import { navigate } from './router.js';
import { getState, setState, subscribe } from './state.js';
import {
  announce,
  applyProductImageFallback,
  createBreadcrumb,
  createEmptyState,
  formatPrice,
  showToast,
} from './ui.js';

let activeCheckoutUnsubscribe = null;
let announceTimer = null;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_CHARS_PATTERN = /^[\d\s()+-]+$/;
const POSTAL_PATTERN = /^[\p{L}\p{N}\s-]{3,12}$/u;

/**
 * Generates an unmistakable demo order reference in the form VND-XXXXXX.
 * @returns {string}
 */
export function generateOrderReference() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';

  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const bytes = new Uint8Array(6);
    globalThis.crypto.getRandomValues(bytes);
    for (const byte of bytes) {
      code += alphabet[byte % alphabet.length];
    }
  } else {
    for (let i = 0; i < 6; i += 1) {
      code += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
  }

  return `VND-${code}`;
}

/**
 * Validates checkout customer and delivery fields cleanly without rejecting Unicode names.
 * @param {Record<string, string>} values
 * @returns {{ valid: boolean, errors: Record<string, string> }}
 */
export function validateCheckoutFields(values = {}) {
  const errors = {};
  const clean = (k) => String(values[k] || '').trim();

  const firstName = clean('firstName');
  if (!firstName) {
    errors.firstName = 'Please enter your first name.';
  } else if ([...firstName].length < 2) {
    errors.firstName = 'First name must be at least 2 characters.';
  }

  const lastName = clean('lastName');
  if (!lastName) {
    errors.lastName = 'Please enter your last name.';
  } else if ([...lastName].length < 2) {
    errors.lastName = 'Last name must be at least 2 characters.';
  }

  const email = clean('email');
  if (!email) {
    errors.email = 'Please enter your email address.';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = 'Enter an email address in the format you@example.com.';
  }

  const phone = clean('phone');
  const phoneDigits = phone.replace(/\D/g, '');
  if (!phone) {
    errors.phone = 'Please enter a contact phone number.';
  } else if (!PHONE_CHARS_PATTERN.test(phone) || phoneDigits.length < 7 || phoneDigits.length > 15) {
    errors.phone = 'Enter a valid phone number containing 7 to 15 digits.';
  }

  const street = clean('street');
  if (!street) {
    errors.street = 'Please enter your street address.';
  } else if ([...street].length < 4) {
    errors.street = 'Street address should be at least 4 characters.';
  }

  const city = clean('city');
  if (!city) {
    errors.city = 'Please enter your city.';
  } else if ([...city].length < 2) {
    errors.city = 'City name must be at least 2 characters.';
  }

  const state = clean('state');
  if (!state) {
    errors.state = 'Please enter your state or region.';
  } else if ([...state].length < 2) {
    errors.state = 'State or region must be at least 2 characters.';
  }

  const postalCode = clean('postalCode');
  if (!postalCode) {
    errors.postalCode = 'Please enter a postal or ZIP code.';
  } else if (!POSTAL_PATTERN.test(postalCode)) {
    errors.postalCode = 'Enter a valid postal code (3 to 12 letters or digits).';
  }

  const country = clean('country');
  if (!country) {
    errors.country = 'Please enter your country.';
  } else if ([...country].length < 2) {
    errors.country = 'Country name must be at least 2 characters.';
  }

  return {
    valid: Object.keys(errors).length === 0,
    errors,
  };
}

/**
 * Persists demo order confirmation to sessionStorage only (never localStorage).
 * @param {object} order
 */
export function saveOrderToSession(order) {
  try {
    window.sessionStorage?.setItem(STORAGE_KEYS.lastOrder, JSON.stringify(order));
  } catch (err) {
    console.warn('[Vendra checkout] Unable to store session confirmation:', err);
  }
}

/**
 * Safely reads validated order confirmation data from sessionStorage or memory state.
 * @returns {object | null}
 */
export function getSubmittedOrder() {
  const memOrder = getState().order;
  if (memOrder && typeof memOrder === 'object' && typeof memOrder.reference === 'string' && Array.isArray(memOrder.items) && memOrder.items.length > 0) {
    return memOrder;
  }

  try {
    const raw = window.sessionStorage?.getItem(STORAGE_KEYS.lastOrder);
    if (!raw) {
      return null;
    }
    const parsed = JSON.parse(raw);
    if (
      parsed
      && typeof parsed === 'object'
      && typeof parsed.reference === 'string'
      && parsed.reference.startsWith('VND-')
      && Array.isArray(parsed.items)
      && parsed.items.length > 0
    ) {
      return parsed;
    }
  } catch {
    return null;
  }

  return null;
}

/**
 * Builds compact summary line items shared across Checkout and Order Confirmation.
 * @param {Array<{ id: number, title: string, price: number, quantity: number, thumbnail?: string }>} items
 * @returns {HTMLUListElement}
 */
function buildSummaryItemsList(items) {
  const list = document.createElement('ul');
  list.className = 'v-summary-items';

  for (const item of items) {
    const li = document.createElement('li');
    li.className = 'v-summary-mini-item';

    const thumbWrap = document.createElement('div');
    thumbWrap.className = 'v-summary-mini-thumb';
    const img = document.createElement('img');
    img.src = item.thumbnail || '';
    img.alt = '';
    img.width = 48;
    img.height = 48;
    img.loading = 'lazy';
    applyProductImageFallback(img, 'v-product-card__img--fallback');
    thumbWrap.appendChild(img);

    const meta = document.createElement('div');
    meta.style.minInlineSize = '0';

    const title = document.createElement('p');
    title.className = 't-label-l text-truncate mb-0';
    title.textContent = item.title;

    const qty = document.createElement('p');
    qty.className = 't-body-s t-muted mb-0 tabular-nums';
    qty.textContent = `Qty ${item.quantity} × ${formatPrice(item.price)}`;

    meta.replaceChildren(title, qty);

    const lineTotal = document.createElement('span');
    lineTotal.className = 't-label-l tabular-nums';
    lineTotal.textContent = formatPrice(getLineSubtotal(item));

    li.replaceChildren(thumbWrap, meta, lineTotal);
    list.appendChild(li);
  }

  return list;
}

/**
 * Creates a standardized field card with accessible label, persistent top hint,
 * autofill attributes, and error container linked only while invalid.
 */
function createCheckoutFieldControl(spec) {
  const field = document.createElement('div');
  field.className = 'v-field';

  const label = document.createElement('label');
  label.className = 'v-label';
  label.htmlFor = spec.id;

  const labelText = document.createElement('span');
  labelText.textContent = spec.label;
  const reqStar = document.createElement('span');
  reqStar.className = 'v-label__req';
  reqStar.setAttribute('aria-hidden', 'true');
  reqStar.textContent = '*';
  label.replaceChildren(labelText, reqStar);

  field.appendChild(label);

  let hintId = '';
  if (spec.hint) {
    hintId = `${spec.id}-hint`;
    const hint = document.createElement('span');
    hint.id = hintId;
    hint.className = 'v-field-hint';
    hint.textContent = spec.hint;
    field.appendChild(hint);
  }

  const input = document.createElement('input');
  input.id = spec.id;
  input.name = spec.name;
  input.type = spec.type || 'text';
  input.className = 'v-input';
  input.required = true;
  input.autocomplete = spec.autocomplete;
  input.setAttribute('aria-invalid', 'false');
  input.setAttribute('enterkeyhint', spec.enterkeyhint || 'next');
  if (spec.inputmode) {
    input.inputMode = spec.inputmode;
  }
  if (spec.noTextCorrection) {
    input.setAttribute('autocorrect', 'off');
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('spellcheck', 'false');
  }
  if (hintId) {
    input.setAttribute('aria-describedby', hintId);
  }

  const errorId = `${spec.id}-error`;
  const errorBox = document.createElement('div');
  errorBox.id = errorId;
  errorBox.className = 'v-field-error';
  errorBox.hidden = true;

  const errorIcon = document.createElement('i');
  errorIcon.className = 'bi bi-exclamation-circle-fill';
  errorIcon.setAttribute('role', 'img');
  errorIcon.setAttribute('aria-label', 'Error');

  const errorText = document.createElement('span');
  errorBox.replaceChildren(errorIcon, errorText);

  field.append(input, errorBox);

  const setError = (message) => {
    if (message) {
      input.setAttribute('aria-invalid', 'true');
      const ids = hintId ? `${hintId} ${errorId}` : errorId;
      input.setAttribute('aria-describedby', ids);
      errorText.textContent = message;
      errorBox.hidden = false;
    } else {
      input.setAttribute('aria-invalid', 'false');
      if (hintId) {
        input.setAttribute('aria-describedby', hintId);
      } else {
        input.removeAttribute('aria-describedby');
      }
      errorText.textContent = '';
      errorBox.hidden = true;
    }
  };

  return {
    element: field,
    name: spec.name,
    label: spec.label,
    input,
    setError,
  };
}

/**
 * Renders the empty-cart blocked state card with strict heading order (h1 -> h2).
 */
function buildBlockedCheckoutEmptyState() {
  const card = createEmptyState({
    icon: 'bi-bag-x',
    title: 'Your shopping bag is empty.',
    message: 'Add at least one item to your bag before continuing to simulated checkout.',
    actionLabel: 'Explore Collection',
    actionHref: `#/${ROUTES.SHOP}`,
  });

  const h3 = card.querySelector('h3');
  if (h3) {
    const h2 = document.createElement('h2');
    h2.className = h3.className || 't-h3';
    h2.textContent = h3.textContent;
    h3.replaceWith(h2);
  }

  return card;
}

/**
 * Renders the Checkout route (#/checkout).
 * Zero payment fields; validates after interaction; mirrors live cart;
 * blocks empty carts; generates VND-XXXXXX confirmation on valid submit.
 * @param {HTMLElement} container
 */
export function renderCheckoutView(container) {
  activeCheckoutUnsubscribe?.();
  activeCheckoutUnsubscribe = null;

  const checkoutRoot = document.createElement('div');
  checkoutRoot.dataset.view = 'checkout';

  // 1. Page Banner
  const banner = document.createElement('section');
  banner.className = 'v-page-banner';
  const bannerInner = document.createElement('div');
  bannerInner.className = 'vendra-container';

  const breadcrumb = createBreadcrumb([
    { label: 'Home', href: `#/${ROUTES.HOME}` },
    { label: 'Shopping Bag', href: `#/${ROUTES.CART}` },
    { label: 'Checkout' },
  ]);

  const heading = document.createElement('h1');
  heading.id = 'checkout-page-heading';
  heading.className = 't-display-m mb-2';
  heading.textContent = 'Checkout';

  const subtitle = document.createElement('p');
  subtitle.className = 't-body-l t-muted';
  subtitle.textContent = 'Enter customer and simulated delivery details below. No payment information is requested.';

  bannerInner.replaceChildren(breadcrumb, heading, subtitle);
  banner.appendChild(bannerInner);

  // 2. Main Commerce Band
  const band = document.createElement('section');
  band.className = 'section-band--ivory v-commerce-band';
  const bandInner = document.createElement('div');
  bandInner.className = 'vendra-container';
  band.appendChild(bandInner);

  checkoutRoot.replaceChildren(banner, band);
  container.replaceChildren(checkoutRoot);

  const initialCart = getState().cart;
  if (!initialCart || initialCart.length === 0) {
    bandInner.replaceChildren(buildBlockedCheckoutEmptyState());
    return;
  }

  const layout = document.createElement('div');
  layout.className = 'v-commerce-layout';

  // Left Column: Demo Checkout Form
  const formCol = document.createElement('div');
  formCol.className = 'v-commerce-main';

  const formCard = document.createElement('div');
  formCard.className = 'v-checkout-card';

  const notice = document.createElement('div');
  notice.className = 'v-demo-notice';
  const noticeIcon = document.createElement('i');
  noticeIcon.className = 'bi bi-shield-check';
  noticeIcon.setAttribute('aria-hidden', 'true');
  const noticeCopy = document.createElement('p');
  noticeCopy.className = 'mb-0';
  noticeCopy.textContent = 'Demonstration Checkout: No payment fields are collected, no card details are requested, and nothing is sent to external servers.';
  notice.replaceChildren(noticeIcon, noticeCopy);

  const form = document.createElement('form');
  form.id = 'vendra-checkout-form';
  form.setAttribute('novalidate', '');
  form.setAttribute('aria-labelledby', 'checkout-page-heading');
  form.className = 'd-grid gap-5';

  // Field Specifications (Customer + Delivery Address)
  const customerControls = [
    createCheckoutFieldControl({
      id: 'checkout-first-name',
      name: 'firstName',
      label: 'First name',
      autocomplete: 'given-name',
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-last-name',
      name: 'lastName',
      label: 'Last name',
      autocomplete: 'family-name',
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-email',
      name: 'email',
      type: 'email',
      label: 'Email address',
      hint: 'Format: you@example.com',
      autocomplete: 'email',
      inputmode: 'email',
      noTextCorrection: true,
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-phone',
      name: 'phone',
      type: 'tel',
      label: 'Phone number',
      hint: '7 to 15 digits (spaces, +, hyphens, or parentheses allowed)',
      autocomplete: 'tel',
      inputmode: 'tel',
      enterkeyhint: 'next',
    }),
  ];

  const addressControls = [
    createCheckoutFieldControl({
      id: 'checkout-street',
      name: 'street',
      label: 'Street address',
      autocomplete: 'street-address',
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-city',
      name: 'city',
      label: 'City',
      autocomplete: 'address-level2',
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-state',
      name: 'state',
      label: 'State or region',
      autocomplete: 'address-level1',
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-postal',
      name: 'postalCode',
      label: 'Postal / ZIP code',
      autocomplete: 'postal-code',
      enterkeyhint: 'next',
    }),
    createCheckoutFieldControl({
      id: 'checkout-country',
      name: 'country',
      label: 'Country',
      autocomplete: 'country-name',
      enterkeyhint: 'done',
    }),
  ];

  const allControls = [...customerControls, ...addressControls];

  const signedInUser = getState().user;
  if (signedInUser) {
    if (signedInUser.firstName) customerControls[0].input.value = signedInUser.firstName;
    if (signedInUser.lastName) customerControls[1].input.value = signedInUser.lastName;
    if (signedInUser.email) customerControls[2].input.value = signedInUser.email;
  }

  // Build Fieldset 1: Customer Information
  const customerFieldset = document.createElement('fieldset');
  customerFieldset.className = 'v-checkout-fieldset';
  const customerLegend = document.createElement('legend');
  customerLegend.className = 'v-checkout-legend';
  customerLegend.textContent = 'Customer Information';

  const nameGrid = document.createElement('div');
  nameGrid.className = 'v-checkout-fields-grid v-checkout-fields-grid--2';
  nameGrid.replaceChildren(customerControls[0].element, customerControls[1].element);

  const contactGrid = document.createElement('div');
  contactGrid.className = 'v-checkout-fields-grid v-checkout-fields-grid--2';
  contactGrid.replaceChildren(customerControls[2].element, customerControls[3].element);

  customerFieldset.replaceChildren(customerLegend, nameGrid, contactGrid);

  // Build Fieldset 2: Delivery Address
  const addressFieldset = document.createElement('fieldset');
  addressFieldset.className = 'v-checkout-fieldset';
  const addressLegend = document.createElement('legend');
  addressLegend.className = 'v-checkout-legend';
  addressLegend.textContent = 'Delivery Address';

  const cityStateGrid = document.createElement('div');
  cityStateGrid.className = 'v-checkout-fields-grid v-checkout-fields-grid--2';
  cityStateGrid.replaceChildren(addressControls[1].element, addressControls[2].element);

  const postalCountryGrid = document.createElement('div');
  postalCountryGrid.className = 'v-checkout-fields-grid v-checkout-fields-grid--2';
  postalCountryGrid.replaceChildren(addressControls[3].element, addressControls[4].element);

  addressFieldset.replaceChildren(
    addressLegend,
    addressControls[0].element,
    cityStateGrid,
    postalCountryGrid,
  );

  // Actions Row
  const actionsRow = document.createElement('div');
  actionsRow.className = 'v-checkout-actions';

  const backLink = document.createElement('a');
  backLink.className = 'v-btn v-btn--outlined';
  backLink.href = `#/${ROUTES.CART}`;
  const backIcon = document.createElement('i');
  backIcon.className = 'bi bi-arrow-left';
  backIcon.setAttribute('aria-hidden', 'true');
  const backTxt = document.createElement('span');
  backTxt.textContent = 'Back to Bag';
  backLink.replaceChildren(backIcon, backTxt);

  const submitBtn = document.createElement('button');
  submitBtn.type = 'submit';
  submitBtn.className = 'v-btn v-btn--filled v-btn--lg';
  const submitTxt = document.createElement('span');
  submitTxt.textContent = 'Place Demo Order';
  const submitArrow = document.createElement('i');
  submitArrow.className = 'bi bi-check2';
  submitArrow.setAttribute('aria-hidden', 'true');
  submitBtn.replaceChildren(submitTxt, submitArrow);

  actionsRow.replaceChildren(backLink, submitBtn);
  form.replaceChildren(customerFieldset, addressFieldset, actionsRow);
  formCard.replaceChildren(notice, form);
  formCol.appendChild(formCard);

  // Validation State & After-Interaction Handlers
  const touchedFields = new Set();
  const flaggedFields = new Set();

  const collectValues = () => {
    const out = {};
    for (const ctrl of allControls) {
      out[ctrl.name] = ctrl.input.value;
    }
    return out;
  };

  const syncSingleField = (ctrl, shouldAnnounce = false) => {
    const { errors } = validateCheckoutFields(collectValues());
    const msg = errors[ctrl.name] || '';
    ctrl.setError(msg);
    if (msg) {
      flaggedFields.add(ctrl.name);
      if (shouldAnnounce) {
        clearTimeout(announceTimer);
        announceTimer = setTimeout(() => {
          announce(`${ctrl.label}: ${msg}`, 'polite');
        }, 300);
      }
    } else {
      flaggedFields.delete(ctrl.name);
    }
    return msg;
  };

  for (const ctrl of allControls) {
    ctrl.input.addEventListener('input', () => {
      touchedFields.add(ctrl.name);
      if (flaggedFields.has(ctrl.name)) {
        syncSingleField(ctrl, false);
      }
    });

    ctrl.input.addEventListener('blur', () => {
      if (touchedFields.has(ctrl.name) || flaggedFields.has(ctrl.name)) {
        syncSingleField(ctrl, true);
      }
    });
  }

  let isSubmitting = false;

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (isSubmitting) {
      return;
    }

    const activeCart = getState().cart;
    if (!activeCart || activeCart.length === 0) {
      showToast('Your shopping bag is empty.', { type: 'error' });
      bandInner.replaceChildren(buildBlockedCheckoutEmptyState());
      return;
    }

    const values = collectValues();
    const { valid, errors } = validateCheckoutFields(values);

    let firstInvalidControl = null;
    for (const ctrl of allControls) {
      touchedFields.add(ctrl.name);
      const errMsg = errors[ctrl.name] || '';
      ctrl.setError(errMsg);
      if (errMsg) {
        flaggedFields.add(ctrl.name);
        if (!firstInvalidControl) {
          firstInvalidControl = ctrl;
        }
      } else {
        flaggedFields.delete(ctrl.name);
      }
    }

    if (!valid && firstInvalidControl) {
      const errorCount = Object.keys(errors).length;
      announce(`Please correct ${errorCount} highlighted ${errorCount === 1 ? 'field' : 'fields'}.`, 'polite');
      firstInvalidControl.input.focus();
      return;
    }

    isSubmitting = true;
    submitBtn.disabled = true;

    const subtotal = getCartSubtotal(activeCart);
    const total = getCartTotal(activeCart);
    const itemCount = getCartCount(activeCart);

    const order = {
      reference: generateOrderReference(),
      createdAt: new Date().toISOString(),
      isDemo: true,
      customer: {
        firstName: values.firstName.trim(),
        lastName: values.lastName.trim(),
        email: values.email.trim(),
        phone: values.phone.trim(),
      },
      shippingAddress: {
        street: values.street.trim(),
        city: values.city.trim(),
        state: values.state.trim(),
        postalCode: values.postalCode.trim(),
        country: values.country.trim(),
      },
      items: activeCart.map((item) => ({ ...item })),
      itemCount,
      subtotal,
      deliveryFee: 0,
      total,
    };

    saveOrderToSession(order);
    setState({ order });
    clearCart({ silent: true });
    navigate(`#/${ROUTES.CONFIRMATION}`);
  });

  // Right Column: Live Mirrored Order Summary
  const summaryAside = document.createElement('aside');
  summaryAside.className = 'v-commerce-summary';
  summaryAside.setAttribute('aria-label', 'Order summary');

  const summaryCard = document.createElement('div');
  summaryCard.className = 'v-summary-card';

  const summaryHeader = document.createElement('div');
  summaryHeader.className = 'd-flex align-items-center justify-content-between gap-2';

  const summaryTitle = document.createElement('h2');
  summaryTitle.className = 't-h3 mb-0';
  summaryTitle.textContent = 'Order Summary';

  const editBagLink = document.createElement('a');
  editBagLink.className = 'v-btn v-btn--text';
  editBagLink.href = `#/${ROUTES.CART}`;
  editBagLink.textContent = 'Edit Bag';
  summaryHeader.replaceChildren(summaryTitle, editBagLink);

  const itemsSlot = document.createElement('div');
  const totalsSlot = document.createElement('div');
  totalsSlot.className = 'd-grid gap-3';

  summaryCard.replaceChildren(summaryHeader, itemsSlot, totalsSlot);
  summaryAside.appendChild(summaryCard);

  layout.replaceChildren(formCol, summaryAside);
  bandInner.replaceChildren(layout);

  const syncCheckoutSummary = (cartItems) => {
    if (!checkoutRoot.isConnected) {
      activeCheckoutUnsubscribe?.();
      activeCheckoutUnsubscribe = null;
      return;
    }

    if (!cartItems || cartItems.length === 0) {
      if (!isSubmitting) {
        bandInner.replaceChildren(buildBlockedCheckoutEmptyState());
      }
      return;
    }

    itemsSlot.replaceChildren(buildSummaryItemsList(cartItems));
    totalsSlot.replaceChildren(
      buildSummaryBreakdownNodes({
        subtotal: getCartSubtotal(cartItems),
        total: getCartTotal(cartItems),
        itemCount: getCartCount(cartItems),
      }),
    );
  };

  syncCheckoutSummary(initialCart);

  activeCheckoutUnsubscribe = subscribe((nextState, prevState) => {
    if (nextState.cart !== prevState.cart) {
      syncCheckoutSummary(nextState.cart);
    }
  });
}

/**
 * Formats an ISO order timestamp into a readable local date/time string.
 * @param {string} isoString
 * @returns {string}
 */
function formatOrderDate(isoString) {
  const d = new Date(isoString);
  if (Number.isNaN(d.getTime())) {
    return 'Just now';
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(d);
}

/**
 * Renders the Order Confirmation view (#/confirmation).
 * Reachable only after a valid checkout submission; otherwise redirects gracefully.
 * @param {HTMLElement} container
 */
export function renderConfirmationView(container) {
  const order = getSubmittedOrder();

  if (!order) {
    const fallbackRoute = getState().cart.length > 0 ? `#/${ROUTES.CART}` : `#/${ROUTES.SHOP}`;

    const section = document.createElement('section');
    section.className = 'section-band section-band--ivory';
    const inner = document.createElement('div');
    inner.className = 'vendra-container';

    const h1 = document.createElement('h1');
    h1.className = 'visually-hidden';
    h1.textContent = 'Order Confirmation Redirect';

    const card = createEmptyState({
      icon: 'bi-bag-check',
      title: 'No submitted demonstration order found.',
      message: 'Please review your shopping bag and submit checkout first.',
      actionLabel: getState().cart.length > 0 ? 'Return to Bag' : 'Browse Shop',
      actionHref: fallbackRoute,
    });

    const h3 = card.querySelector('h3');
    if (h3) {
      const h2 = document.createElement('h2');
      h2.className = h3.className || 't-h3';
      h2.textContent = h3.textContent;
      h3.replaceWith(h2);
    }

    inner.replaceChildren(h1, card);
    section.appendChild(inner);
    container.replaceChildren(section);

    showToast('Complete checkout first to view an order confirmation.', { type: 'info' });
    navigate(fallbackRoute);
    return;
  }

  const confRoot = document.createElement('section');
  confRoot.dataset.view = 'confirmation';
  confRoot.className = 'section-band section-band--ivory';

  const containerEl = document.createElement('div');
  containerEl.className = 'vendra-container v-confirmation-shell';

  const card = document.createElement('div');
  card.className = 'v-confirmation-card';

  // Hero confirmation header
  const hero = document.createElement('div');
  hero.className = 'v-confirmation-hero';

  const demoPill = document.createElement('span');
  demoPill.className = 'v-pill v-pill--success';
  const pillIcon = document.createElement('i');
  pillIcon.className = 'bi bi-info-circle';
  pillIcon.setAttribute('aria-hidden', 'true');
  const pillLabel = document.createElement('span');
  pillLabel.textContent = 'Demonstration Order · Simulated Only';
  demoPill.replaceChildren(pillIcon, pillLabel);

  const iconCircle = document.createElement('div');
  iconCircle.className = 'v-confirmation-icon';
  const checkIcon = document.createElement('i');
  checkIcon.className = 'bi bi-check-circle-fill';
  checkIcon.setAttribute('aria-hidden', 'true');
  iconCircle.appendChild(checkIcon);

  const h1 = document.createElement('h1');
  h1.className = 't-display-s mb-0';
  h1.textContent = 'Your order is confirmed.';

  const lead = document.createElement('p');
  lead.className = 't-body-l t-muted mb-0';
  lead.style.maxInlineSize = '52ch';
  lead.textContent = 'Thank you for shopping with Vendra. Your demo order has been successfully placed.';

  const refChip = document.createElement('div');
  refChip.className = 'v-confirmation-ref';
  const refLabel = document.createElement('span');
  refLabel.className = 't-muted';
  refLabel.textContent = 'Reference:';
  const refCode = document.createElement('strong');
  refCode.textContent = order.reference;
  refChip.replaceChildren(refLabel, refCode);

  hero.replaceChildren(demoPill, iconCircle, h1, lead, refChip);

  // Explicit Demonstration Notice
  const notice = document.createElement('div');
  notice.className = 'v-demo-notice';
  const noticeIcon = document.createElement('i');
  noticeIcon.className = 'bi bi-shield-check';
  noticeIcon.setAttribute('aria-hidden', 'true');
  const noticeCopy = document.createElement('p');
  noticeCopy.className = 'mb-0';
  noticeCopy.textContent = 'This is a simulated demonstration order. No real payment was collected, no external API order was created, and no physical shipment will be dispatched.';
  notice.replaceChildren(noticeIcon, noticeCopy);

  // Customer & Delivery Summary Grid
  const metaGrid = document.createElement('div');
  metaGrid.className = 'v-confirmation-meta';

  const makeMetaBlock = (title, lines) => {
    const block = document.createElement('div');
    const heading = document.createElement('h2');
    heading.className = 't-label-l mb-1';
    heading.textContent = title;
    block.appendChild(heading);

    for (const line of lines) {
      const p = document.createElement('p');
      p.className = 't-body-m t-muted mb-0';
      p.textContent = line;
      block.appendChild(p);
    }
    return block;
  };

  const fullName = `${order.customer?.firstName || ''} ${order.customer?.lastName || ''}`.trim();
  const customerBlock = makeMetaBlock('Customer Details', [
    fullName,
    order.customer?.email || '',
    order.customer?.phone || '',
  ].filter(Boolean));

  const addr = order.shippingAddress || {};
  const addressBlock = makeMetaBlock('Simulated Delivery', [
    addr.street || '',
    [addr.city, addr.state, addr.postalCode].filter(Boolean).join(', '),
    addr.country || '',
    `Placed ${formatOrderDate(order.createdAt)} · Free (Simulated)`,
  ].filter(Boolean));

  metaGrid.replaceChildren(customerBlock, addressBlock);

  // Ordered Items & Totals
  const summarySection = document.createElement('div');
  summarySection.className = 'd-grid gap-3';

  const summaryHeading = document.createElement('h2');
  summaryHeading.className = 't-h4 mb-0';
  summaryHeading.textContent = `Order Summary (${order.itemCount || order.items.length} ${((order.itemCount || order.items.length) === 1 ? 'item' : 'items')})`;

  const itemsList = buildSummaryItemsList(order.items);
  const totalsWrap = document.createElement('div');
  totalsWrap.className = 'd-grid gap-3 pt-2';
  totalsWrap.appendChild(
    buildSummaryBreakdownNodes({
      subtotal: Number(order.subtotal) || 0,
      total: Number(order.total) || 0,
      itemCount: order.itemCount,
    }),
  );

  summarySection.replaceChildren(summaryHeading, itemsList, totalsWrap);

  // Actions
  const actions = document.createElement('div');
  actions.className = 'd-flex flex-wrap justify-content-center gap-3 pt-2';

  const continueBtn = document.createElement('a');
  continueBtn.className = 'v-btn v-btn--filled v-btn--lg';
  continueBtn.href = `#/${ROUTES.SHOP}`;
  const continueTxt = document.createElement('span');
  continueTxt.textContent = 'Continue Shopping';
  const continueIcon = document.createElement('i');
  continueIcon.className = 'bi bi-arrow-right';
  continueIcon.setAttribute('aria-hidden', 'true');
  continueBtn.replaceChildren(continueTxt, continueIcon);

  const homeBtn = document.createElement('a');
  homeBtn.className = 'v-btn v-btn--outlined';
  homeBtn.href = `#/${ROUTES.HOME}`;
  homeBtn.textContent = 'Return Home';

  actions.replaceChildren(continueBtn, homeBtn);

  card.replaceChildren(hero, notice, metaGrid, summarySection, actions);
  containerEl.appendChild(card);
  confRoot.appendChild(containerEl);
  container.replaceChildren(confRoot);
}
