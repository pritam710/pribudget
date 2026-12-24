import {
  getPersistentSessionUser,
  isCloudConfigured,
  requestEmailCode,
  requestPasswordReset,
  requestSignInLink,
  signInWithPassword,
  signOutAccount,
  signUpWithPassword,
  verifyEmailCode
} from './db.js';
import { setLanguage, t, translateDom } from './i18n.js';
import { renderLegalDialog } from './legal.js';
import {
  clearPinUnlocked,
  getSavedLanguage,
  getSavedTheme,
  markPinUnlocked,
  saveLanguagePreference
} from './security.js';

const configured = isCloudConfigured();
const statusEl = document.getElementById('authStatus');
const configMessageEl = document.getElementById('authConfigMessage');
const activeSessionBanner = document.getElementById('activeSessionBanner');
const legalDialog = document.getElementById('legalDialog');
const legalDialogContent = document.getElementById('legalDialogContent');
const cloudAlternatives = document.getElementById('cloudAlternatives');

let activeTab = 'signin';

function applyTheme() {
  const theme = getSavedTheme();
  document.documentElement.dataset.theme = theme;
  const themeColors = { light: '#1F5E3B', dark: '#0b0e14', beige: '#1F5E3B' };
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = themeColors[theme] || themeColors.light;
}

function updateMetadata() {
  document.title = `${t('appName')} · ${t('tabSignIn')}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = t('loginIntro');
  if (configMessageEl) {
    configMessageEl.hidden = configured;
    configMessageEl.textContent = configured ? '' : t('authLocalModeNote');
  }
}

function setStatus(message, type = 'info') {
  statusEl.textContent = message;
  statusEl.classList.toggle('is-error', type === 'error');
  statusEl.classList.toggle('is-success', type === 'success');
  statusEl.hidden = !message;
}

function setActiveTab(tab) {
  const valid = ['signin', 'register', 'forgot'].includes(tab) ? tab : 'signin';
  activeTab = valid;
  setStatus('');
  document.querySelectorAll('[data-auth-tab]').forEach(button => {
    const selected = button.dataset.authTab === valid;
    button.classList.toggle('is-active', selected);
    button.setAttribute('aria-selected', String(selected));
    button.tabIndex = selected ? 0 : -1;
  });
  document.querySelectorAll('[data-auth-panel]').forEach(panel => {
    panel.hidden = panel.dataset.authPanel !== valid;
  });
}

function openLegalModal(section = 'terms') {
  legalDialogContent.innerHTML = renderLegalDialog(section);
  if (!legalDialog.open) legalDialog.showModal();
}

function closeLegalModal() {
  if (legalDialog.open) legalDialog.close();
}

function setBusy(busy) {
  document.querySelectorAll('.auth-card button[type="submit"]').forEach(button => {
    button.disabled = busy;
  });
}

function initLanguage() {
  const saved = getSavedLanguage();
  setLanguage(saved);
  updateMetadata();
  document.querySelectorAll('[data-language]').forEach(button => {
    button.classList.toggle('is-selected', button.dataset.language === saved);
    button.addEventListener('click', () => {
      const lang = button.dataset.language;
      saveLanguagePreference(lang);
      setLanguage(lang);
      updateMetadata();
      translateDom(document);
      document.querySelectorAll('[data-language]').forEach(item => {
        item.classList.toggle('is-selected', item === button);
      });
    });
  });
}

async function checkExistingSession() {
  const user = await getPersistentSessionUser();
  if (!user) {
    activeSessionBanner.hidden = true;
    return;
  }
  const textEl = document.getElementById('activeSessionText');
  if (textEl) textEl.textContent = t('authAlreadySignedIn', { email: user.email || '' });
  activeSessionBanner.hidden = false;
}

applyTheme();
initLanguage();
if (cloudAlternatives) cloudAlternatives.hidden = !configured;

function resolveInitialTab() {
  const hashTab = location.hash.replace(/^#/, '').trim().toLowerCase();
  if (['signin', 'register', 'forgot'].includes(hashTab)) return hashTab;
  const queryTab = (new URLSearchParams(location.search).get('tab') || '').trim().toLowerCase();
  if (['signin', 'register', 'forgot'].includes(queryTab)) return queryTab;
  return 'signin';
}

setActiveTab(resolveInitialTab());
checkExistingSession();

window.addEventListener('hashchange', () => {
  const hashTab = location.hash.replace(/^#/, '').trim().toLowerCase();
  if (['signin', 'register', 'forgot'].includes(hashTab)) setActiveTab(hashTab);
});

document.addEventListener('click', async event => {
  const tabButton = event.target.closest('[data-auth-tab]');
  if (tabButton) {
    setActiveTab(tabButton.dataset.authTab);
    return;
  }
  const switchLink = event.target.closest('[data-switch-tab]');
  if (switchLink) {
    setActiveTab(switchLink.dataset.switchTab);
    return;
  }
  const modalButton = event.target.closest('[data-legal-modal]');
  if (modalButton) {
    event.preventDefault();
    openLegalModal(modalButton.dataset.legalModal);
    return;
  }
  if (event.target.closest('[data-action="close-dialog"]')) {
    closeLegalModal();
    return;
  }
  const toggleBtn = event.target.closest('[data-action="toggle-password"]');
  if (toggleBtn) {
    const input = document.getElementById(toggleBtn.dataset.target);
    if (input) {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      toggleBtn.setAttribute('aria-pressed', String(show));
      const labelKey = show ? 'hidePassword' : 'showPassword';
      toggleBtn.dataset.i18nAria = labelKey;
      const label = t(labelKey);
      toggleBtn.setAttribute('aria-label', label);
      toggleBtn.title = label;
    }
    return;
  }
  if (event.target.id === 'existingSignOut') {
    const user = await getPersistentSessionUser();
    if (user?.id) clearPinUnlocked(user.id);
    await signOutAccount();
    activeSessionBanner.hidden = true;
  }
});

document.addEventListener('keydown', event => {
  const currentTab = event.target.closest('[data-auth-tab]');
  if (!currentTab) return;
  const tabs = Array.from(document.querySelectorAll('[data-auth-tab]'));
  const idx = tabs.indexOf(currentTab);
  if (event.key === 'ArrowRight') {
    const next = tabs[(idx + 1) % tabs.length];
    setActiveTab(next.dataset.authTab);
    next.focus();
  } else if (event.key === 'ArrowLeft') {
    const prev = tabs[(idx - 1 + tabs.length) % tabs.length];
    setActiveTab(prev.dataset.authTab);
    prev.focus();
  }
});

legalDialog.addEventListener('click', event => {
  if (event.target === legalDialog) closeLegalModal();
});

document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-auth-form]');
  if (!form) return;
  event.preventDefault();

  const kind = form.dataset.authForm;
  const values = new FormData(form);
  const email = String(values.get('email') || '').trim();
  const password = String(values.get('password') || '');
  const confirmPassword = String(values.get('confirmPassword') || '');
  const fullName = String(values.get('fullName') || '').trim();
  const token = String(values.get('token') || '').trim();

  if (kind === 'register') {
    const agreed = Boolean(form.querySelector('input[name="acceptLegal"]')?.checked);
    if (!agreed) {
      setStatus(t('authAgreeRequired'), 'error');
      form.querySelector('input[name="acceptLegal"]')?.focus();
      return;
    }
    if (!form.reportValidity()) return;
    if (password.length < 8) {
      setStatus(t('authPasswordMin'), 'error');
      return;
    }
    if (password !== confirmPassword) {
      setStatus(t('authPasswordMismatch'), 'error');
      return;
    }
  } else if (!form.reportValidity()) {
    return;
  }

  setStatus(t('authWorking'));
  setBusy(true);
  try {
    if (kind === 'signin') {
      const user = await signInWithPassword(email, password);
      if (user?.id) markPinUnlocked(user.id);
      location.replace('./index.html?mode=private');
      return;
    }
    if (kind === 'register') {
      const result = await signUpWithPassword({
        email,
        password,
        fullName,
        acceptedLegalAt: new Date().toISOString()
      });
      if (result.needsEmailConfirmation) {
        setStatus(t('authRegisterCheckEmail'), 'success');
        form.reset();
      } else {
        if (result.user?.id) markPinUnlocked(result.user.id);
        setStatus(t('authRegisterSuccess'), 'success');
        location.replace('./index.html?mode=private');
      }
      return;
    }
    if (kind === 'forgot') {
      await requestPasswordReset(email);
      setStatus(t('authResetSent'), 'success');
      return;
    }
    if (kind === 'link') {
      await requestSignInLink(email);
      setStatus(t('signInSent'), 'success');
      return;
    }
    if (kind === 'code-send') {
      await requestEmailCode(email);
      setStatus(t('signInSent'), 'success');
      return;
    }
    if (kind === 'code-verify') {
      const user = await verifyEmailCode(email, token);
      if (user?.id) markPinUnlocked(user.id);
      location.replace('./index.html?mode=private');
    }
  } catch (error) {
    if (error?.code === 'ACCOUNT_EXISTS') setStatus(t('authAccountExists'), 'error');
    else if (error?.code === 'INVALID_CREDENTIALS') setStatus(t('authInvalidCredentials'), 'error');
    else if (error?.code === 'RESET_UNAVAILABLE_LOCAL') setStatus(t('authLocalResetUnavailable'), 'error');
    else setStatus(t('authFailed'), 'error');
  } finally {
    setBusy(false);
  }
});

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const registerSw = () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  if (document.readyState === 'complete') registerSw();
  else window.addEventListener('load', registerSw, { once: true });
}
