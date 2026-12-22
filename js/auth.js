/**
 * @file auth.js
 * User authentication state, localStorage persistence, DummyJSON /auth/login & demo registration,
 * and the accessible Sign In / Create Account native dialog flow.
 */

import { STORAGE_KEYS } from './config.js';
import { loginUser } from './api.js';
import { getState, setState } from './state.js';
import { announce, createButton, showToast } from './ui.js';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

/**
 * Sanitizes an authenticated user profile before storing in state or localStorage.
 * @param {unknown} raw
 * @returns {{ id: number | string, username: string, email: string, firstName: string, lastName: string, image: string, source: 'dummyjson' | 'demo' } | null}
 */
export function sanitizeAuthUser(raw) {
  if (!raw || typeof raw !== 'object') {
    return null;
  }

  const username = String(raw.username || '').trim();
  const email = String(raw.email || '').trim();
  if (!username && !email) {
    return null;
  }

  return {
    id: raw.id || `demo-${username || email}`,
    username: username || email.split('@')[0] || 'member',
    email,
    firstName: String(raw.firstName || username || 'Member').trim(),
    lastName: String(raw.lastName || '').trim(),
    image: String(raw.image || '').trim(),
    source: raw.source === 'demo' ? 'demo' : 'dummyjson',
  };
}

function readSessionFromStorage() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth);
    return raw ? sanitizeAuthUser(JSON.parse(raw)) : null;
  } catch {
    return null;
  }
}

function saveSessionToStorage(user) {
  try {
    if (!user) {
      window.localStorage.removeItem(STORAGE_KEYS.auth);
    } else {
      window.localStorage.setItem(STORAGE_KEYS.auth, JSON.stringify(user));
    }
  } catch (err) {
    console.warn('[Vendra auth] Unable to persist user session:', err);
  }
}

function readLocalUsers() {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.users);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalUsers(users) {
  try {
    window.localStorage.setItem(STORAGE_KEYS.users, JSON.stringify(users));
  } catch (err) {
    console.warn('[Vendra auth] Unable to persist local users:', err);
  }
}

/**
 * Restores any persisted user session into shared app state on bootstrap.
 */
export function initAuth() {
  const saved = readSessionFromStorage();
  setState({ user: saved });
  return saved;
}

/**
 * Returns the active authenticated user, or null if signed out.
 */
export function getCurrentUser() {
  return getState().user || null;
}

/**
 * Authenticates via locally created demo account first, falling back to DummyJSON POST /auth/login.
 * @param {{ identifier: string, password: string, signal?: AbortSignal }} input
 */
export async function authenticateUser(input) {
  const identifier = String(input?.identifier || '').trim();
  const password = String(input?.password || '');

  if (!identifier) {
    throw new Error('Please enter your username or email address.');
  }
  if (!password) {
    throw new Error('Please enter your password.');
  }

  // 1. Check locally registered demo accounts (case-insensitive username or email)
  const lowerId = identifier.toLowerCase();
  const localUsers = readLocalUsers();
  const localMatch = localUsers.find(
    (u) => String(u.username || '').toLowerCase() === lowerId
      || String(u.email || '').toLowerCase() === lowerId,
  );

  if (localMatch) {
    if (localMatch.password !== password) {
      throw new Error('Incorrect password for this account.');
    }
    const user = sanitizeAuthUser({ ...localMatch, source: 'demo' });
    saveSessionToStorage(user);
    setState({ user });
    return user;
  }

  // 2. Authenticate against DummyJSON /auth/login API (expects username + password)
  const data = await loginUser({
    username: identifier,
    password,
    signal: input?.signal,
  });

  const user = sanitizeAuthUser({ ...data, source: 'dummyjson' });
  if (!user) {
    throw new Error('Unable to verify user profile from authentication server.');
  }

  saveSessionToStorage(user);
  setState({ user });
  return user;
}

/**
 * Registers a local browser demo account and signs the user in immediately.
 * @param {{ firstName: string, lastName: string, email: string, username: string, password: string }} input
 */
export function registerLocalAccount(input) {
  const firstName = String(input?.firstName || '').trim();
  const lastName = String(input?.lastName || '').trim();
  const email = String(input?.email || '').trim();
  const username = String(input?.username || '').trim();
  const password = String(input?.password || '');

  if (!firstName || firstName.length < 2) {
    throw new Error('First name must be at least 2 characters.');
  }
  if (!email || !EMAIL_PATTERN.test(email)) {
    throw new Error('Enter a valid email address (for example, name@example.com).');
  }
  if (!username || username.length < 3 || /\s/.test(username)) {
    throw new Error('Username must be at least 3 characters without spaces.');
  }
  if (!password || password.length < 6) {
    throw new Error('Password must be at least 6 characters.');
  }

  const users = readLocalUsers();
  const dup = users.some(
    (u) => String(u.username || '').toLowerCase() === username.toLowerCase()
      || String(u.email || '').toLowerCase() === email.toLowerCase(),
  );
  if (dup) {
    throw new Error('An account with that username or email already exists on this browser.');
  }

  const newRecord = {
    id: `demo-${Date.now()}`,
    firstName,
    lastName,
    email,
    username,
    password,
    image: '',
    source: 'demo',
  };

  users.push(newRecord);
  saveLocalUsers(users);

  const sessionUser = sanitizeAuthUser(newRecord);
  saveSessionToStorage(sessionUser);
  setState({ user: sessionUser });
  return sessionUser;
}

/**
 * Clears the current session and updates shared state.
 * @param {{ silent?: boolean }} [options]
 */
export function logoutUser(options = {}) {
  saveSessionToStorage(null);
  setState({ user: null });

  if (!options.silent) {
    announce('Signed out of your Vendra account.', 'polite');
    showToast('Signed out successfully.', { type: 'info' });
  }
}

const SOCIAL_DEMO_PROFILES = Object.freeze({
  google: {
    id: 'google-alex-morgan',
    firstName: 'Alex',
    lastName: 'Morgan',
    email: 'alex.morgan@gmail.com',
    username: 'alexmorgan',
    source: 'demo',
    providerLabel: 'Google',
  },
  apple: {
    id: 'apple-jordan-taylor',
    firstName: 'Jordan',
    lastName: 'Taylor',
    email: 'jordan.taylor@icloud.com',
    username: 'jordantaylor',
    source: 'demo',
    providerLabel: 'Apple',
  },
});

/**
 * Signs in with a simulated Google or Apple account in the frontend demo.
 * @param {'google' | 'apple'} provider
 */
export function authenticateSocialDemo(provider) {
  const key = provider === 'apple' ? 'apple' : 'google';
  const profile = SOCIAL_DEMO_PROFILES[key];
  const user = sanitizeAuthUser(profile);
  saveSessionToStorage(user);
  setState({ user });
  return { user, providerLabel: profile.providerLabel };
}

function createAuthField({ id, label, type = 'text', autocomplete = '', placeholder = '', hint = '' }) {
  const field = document.createElement('div');
  field.className = 'v-field';

  const labelEl = document.createElement('label');
  labelEl.className = 'v-label';
  labelEl.htmlFor = id;
  labelEl.textContent = label;

  const inputWrap = document.createElement('div');
  inputWrap.className = 'v-auth-input-wrap';

  const input = document.createElement('input');
  input.id = id;
  input.type = type;
  input.className = 'v-input';
  if (autocomplete) input.autocomplete = autocomplete;
  if (placeholder) input.placeholder = placeholder;
  if (type !== 'password') {
    input.setAttribute('autocapitalize', 'none');
    input.setAttribute('spellcheck', 'false');
  }

  inputWrap.appendChild(input);

  if (type === 'password') {
    input.style.paddingInlineEnd = '3rem';
    const toggleBtn = document.createElement('button');
    toggleBtn.type = 'button';
    toggleBtn.className = 'v-auth-pw-toggle';
    toggleBtn.setAttribute('aria-label', 'Show password');
    toggleBtn.setAttribute('aria-pressed', 'false');
    const eyeIcon = document.createElement('i');
    eyeIcon.className = 'bi bi-eye';
    eyeIcon.setAttribute('aria-hidden', 'true');
    toggleBtn.appendChild(eyeIcon);

    toggleBtn.addEventListener('click', () => {
      const showing = input.type === 'text';
      input.type = showing ? 'password' : 'text';
      toggleBtn.setAttribute('aria-pressed', String(!showing));
      toggleBtn.setAttribute('aria-label', showing ? 'Show password' : 'Hide password');
      eyeIcon.className = showing ? 'bi bi-eye' : 'bi bi-eye-slash';
    });

    inputWrap.appendChild(toggleBtn);
  }

  field.replaceChildren(labelEl, inputWrap);

  if (hint) {
    const hintEl = document.createElement('span');
    hintEl.id = `${id}-hint`;
    hintEl.className = 'v-field__hint';
    hintEl.textContent = hint;
    input.setAttribute('aria-describedby', hintEl.id);
    field.appendChild(hintEl);
  }

  return { field, input };
}

/**
 * Opens an accessible Sign In OR Create Account dialog using native <dialog>.
 * Keeps Login and Sign Up as separate focused forms with subtle switch links.
 * @param {{ triggerEl?: HTMLElement, initialMode?: 'signin' | 'signup', onSuccess?: (user: any) => void }} [options]
 */
export function openAuthDialog(options = {}) {
  const { triggerEl = null, initialMode = 'signin', onSuccess } = options;
  const root = document.getElementById('overlay-root') || document.body;
  const existing = document.getElementById('vendra-auth-dialog');
  existing?.remove();

  let activeAbort = null;
  let activeMode = initialMode === 'signup' ? 'signup' : 'signin';

  const dialog = document.createElement('dialog');
  dialog.id = 'vendra-auth-dialog';
  dialog.className = 'v-dialog v-confirm-dialog v-auth-dialog';
  dialog.dataset.authMode = activeMode;
  dialog.setAttribute('aria-labelledby', 'vendra-auth-heading');

  const header = document.createElement('div');
  header.className = 'v-auth-dialog__header';

  const titleWrap = document.createElement('div');
  const eyebrow = document.createElement('p');
  eyebrow.className = 't-label-s mb-1';
  eyebrow.style.color = 'var(--text-accent-strong)';

  const heading = document.createElement('h2');
  heading.id = 'vendra-auth-heading';
  heading.className = 't-h2 mb-0';
  titleWrap.replaceChildren(eyebrow, heading);

  const closeBtn = document.createElement('button');
  closeBtn.type = 'button';
  closeBtn.className = 'v-icon-btn';
  const closeIcon = document.createElement('i');
  closeIcon.className = 'bi bi-x-lg';
  closeIcon.setAttribute('aria-hidden', 'true');
  closeBtn.appendChild(closeIcon);

  header.replaceChildren(titleWrap, closeBtn);

  // Shared Alert Box
  const errorBox = document.createElement('div');
  errorBox.className = 'v-auth-error';
  errorBox.setAttribute('role', 'alert');
  errorBox.hidden = true;
  const errorIcon = document.createElement('i');
  errorIcon.className = 'bi bi-exclamation-circle-fill';
  errorIcon.setAttribute('aria-hidden', 'true');
  const errorText = document.createElement('span');
  errorBox.replaceChildren(errorIcon, errorText);

  const setBannerError = (msg) => {
    if (msg) {
      errorText.textContent = msg;
      errorBox.hidden = false;
    } else {
      errorText.textContent = '';
      errorBox.hidden = true;
    }
  };

  // --- LOGIN FORM (Standalone) ---
  const signInForm = document.createElement('form');
  signInForm.id = 'vendra-login-form';
  signInForm.className = 'v-auth-form';
  signInForm.setAttribute('novalidate', '');

  const idField = createAuthField({
    id: 'vendra-login-identifier',
    label: 'Username or Email',
    autocomplete: 'username',
    placeholder: 'you@example.com or username',
  });

  const pwField = createAuthField({
    id: 'vendra-login-password',
    label: 'Password',
    type: 'password',
    autocomplete: 'current-password',
    placeholder: 'Enter password',
  });

  const signInSubmit = createButton({
    label: 'Log in',
    variant: 'filled',
    size: 'lg',
    type: 'submit',
    className: 'w-100',
  });

  signInForm.replaceChildren(
    idField.field,
    pwField.field,
    signInSubmit,
  );

  // --- SIGN UP FORM (Standalone) ---
  const signUpForm = document.createElement('form');
  signUpForm.id = 'vendra-signup-form';
  signUpForm.className = 'v-auth-form';
  signUpForm.setAttribute('novalidate', '');

  const nameRow = document.createElement('div');
  nameRow.className = 'v-checkout-fields-grid v-checkout-fields-grid--2';
  const firstField = createAuthField({
    id: 'vendra-signup-first',
    label: 'First Name',
    autocomplete: 'given-name',
    placeholder: 'Ada',
  });
  const lastField = createAuthField({
    id: 'vendra-signup-last',
    label: 'Last Name',
    autocomplete: 'family-name',
    placeholder: 'Okafor',
  });
  nameRow.replaceChildren(firstField.field, lastField.field);

  const emailField = createAuthField({
    id: 'vendra-signup-email',
    label: 'Email Address',
    type: 'email',
    autocomplete: 'email',
    placeholder: 'you@example.com',
  });

  const userField = createAuthField({
    id: 'vendra-signup-username',
    label: 'Username',
    autocomplete: 'username',
    placeholder: 'adaokafor',
  });

  const signUpPwField = createAuthField({
    id: 'vendra-signup-password',
    label: 'Password',
    type: 'password',
    autocomplete: 'new-password',
    placeholder: 'At least 6 characters',
    hint: 'Saved only in your local browser storage for this demo.',
  });

  const signUpSubmit = createButton({
    label: 'Sign up',
    variant: 'filled',
    size: 'lg',
    type: 'submit',
    className: 'w-100',
  });

  signUpForm.replaceChildren(
    nameRow,
    emailField.field,
    userField.field,
    signUpPwField.field,
    signUpSubmit,
  );

  // --- SOCIAL AUTH OPTIONS (Google & Apple) ---
  const divider = document.createElement('div');
  divider.className = 'v-auth-divider';
  const dividerText = document.createElement('span');
  dividerText.textContent = 'or';
  divider.appendChild(dividerText);

  const socialGroup = document.createElement('div');
  socialGroup.className = 'v-auth-social-group';

  const close = () => {
    activeAbort?.abort();
    activeAbort = null;
    if (dialog.open) {
      dialog.close();
    }
    dialog.remove();
    triggerEl?.focus?.();
  };

  const handleSocialLogin = (provider) => {
    const { user, providerLabel } = authenticateSocialDemo(provider);
    close();
    announce(`Signed in with ${providerLabel} as ${user.firstName} ${user.lastName}.`, 'polite');
    showToast(`Signed in with ${providerLabel} (${user.firstName} ${user.lastName}).`, { type: 'success' });
    onSuccess?.(user);
  };

  const googleBtn = createButton({
    label: 'Continue with Google',
    variant: 'outlined',
    iconStart: 'bi-google',
    className: 'w-100 v-auth-social-btn',
    onClick: () => handleSocialLogin('google'),
  });
  googleBtn.id = 'vendra-login-google';

  const appleBtn = createButton({
    label: 'Continue with Apple',
    variant: 'outlined',
    iconStart: 'bi-apple',
    className: 'w-100 v-auth-social-btn',
    onClick: () => handleSocialLogin('apple'),
  });
  appleBtn.id = 'vendra-login-apple';

  socialGroup.replaceChildren(googleBtn, appleBtn);

  // Subtle bottom prompt to switch to the separate form
  const switchRow = document.createElement('p');
  switchRow.className = 'v-auth-switch t-body-m t-muted mb-0';
  const switchPrompt = document.createElement('span');
  const switchLinkBtn = document.createElement('button');
  switchLinkBtn.type = 'button';
  switchLinkBtn.className = 'v-auth-switch__link';
  switchRow.replaceChildren(switchPrompt, switchLinkBtn);

  const renderMode = (mode) => {
    activeMode = mode === 'signup' ? 'signup' : 'signin';
    const isSignIn = activeMode === 'signin';
    dialog.dataset.authMode = activeMode;
    eyebrow.textContent = isSignIn ? 'Log in' : 'Sign up';
    heading.textContent = isSignIn ? 'Welcome back' : 'Create account';
    closeBtn.setAttribute('aria-label', isSignIn ? 'Close log in dialog' : 'Close sign up dialog');
    switchPrompt.textContent = isSignIn ? "Don't have an account? " : 'Already have an account? ';
    switchLinkBtn.textContent = isSignIn ? 'Sign up' : 'Log in';
    setBannerError('');

    const activeForm = isSignIn ? signInForm : signUpForm;
    dialog.replaceChildren(header, errorBox, activeForm, divider, socialGroup, switchRow);
  };

  switchLinkBtn.addEventListener('click', () => {
    const nextMode = activeMode === 'signin' ? 'signup' : 'signin';
    renderMode(nextMode);
    (nextMode === 'signin' ? idField.input : firstField.input).focus();
  });

  closeBtn.addEventListener('click', close);
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      close();
    }
  });

  const setSignInLoading = (isLoading) => {
    signInSubmit.disabled = isLoading;
    signInSubmit.classList.toggle('is-loading', isLoading);
    if (isLoading) {
      signInSubmit.setAttribute('aria-busy', 'true');
      const spin = document.createElement('span');
      spin.className = 'v-btn__spinner';
      spin.setAttribute('aria-hidden', 'true');
      const txt = document.createElement('span');
      txt.textContent = 'Logging in...';
      signInSubmit.replaceChildren(spin, txt);
    } else {
      signInSubmit.removeAttribute('aria-busy');
      const txt = document.createElement('span');
      txt.textContent = 'Log in';
      signInSubmit.replaceChildren(txt);
    }
  };

  signInForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setBannerError('');

    const identifier = idField.input.value.trim();
    const password = pwField.input.value;

    idField.input.setAttribute('aria-invalid', String(!identifier));
    pwField.input.setAttribute('aria-invalid', String(!password));

    if (!identifier) {
      setBannerError('Please enter your username or email address.');
      idField.input.focus();
      return;
    }
    if (!password) {
      setBannerError('Please enter your password.');
      pwField.input.focus();
      return;
    }

    activeAbort?.abort();
    activeAbort = new AbortController();
    setSignInLoading(true);

    try {
      const user = await authenticateUser({
        identifier,
        password,
        signal: activeAbort.signal,
      });
      if (!dialog.isConnected) return;
      close();
      announce(`Signed in as ${user.firstName || user.username}.`, 'polite');
      showToast(`Welcome back, ${user.firstName || user.username}!`, { type: 'success' });
      onSuccess?.(user);
    } catch (err) {
      if (err?.name === 'AbortError' || !dialog.isConnected) return;
      setBannerError(err?.message || 'Unable to log in. Check your credentials and try again.');
      pwField.input.focus();
    } finally {
      if (dialog.isConnected) {
        setSignInLoading(false);
      }
    }
  });

  signUpForm.addEventListener('submit', (event) => {
    event.preventDefault();
    setBannerError('');

    try {
      const user = registerLocalAccount({
        firstName: firstField.input.value,
        lastName: lastField.input.value,
        email: emailField.input.value,
        username: userField.input.value,
        password: signUpPwField.input.value,
      });
      close();
      announce(`Account created. Signed in as ${user.firstName}.`, 'polite');
      showToast(`Welcome to Vendra, ${user.firstName}!`, { type: 'success' });
      onSuccess?.(user);
    } catch (err) {
      setBannerError(err?.message || 'Please check your registration details.');
    }
  });

  renderMode(activeMode);
  root.appendChild(dialog);

  if (typeof dialog.showModal === 'function') {
    dialog.showModal();
  } else {
    dialog.setAttribute('open', '');
  }

  window.requestAnimationFrame?.(() => {
    (activeMode === 'signin' ? idField.input : firstField.input).focus();
  });

  return { close };
}
