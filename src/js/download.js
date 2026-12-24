import { SUPPORT_UPI_ID, SUPPORT_UPI_URI } from './config.js';
import { setLanguage, t, translateDom } from './i18n.js';
import { renderLegalDialog } from './legal.js';
import { getSavedLanguage, getSavedTheme, saveLanguagePreference } from './security.js';

const SHARE_URL = 'https://pribudget.vercel.app/download.html';
const installBtn = document.getElementById('installAppBtn');
const installBtnLabel = document.getElementById('installAppBtnLabel');
const installFeedback = document.getElementById('installFeedback');
const copyBtn = document.getElementById('copyShareLinkBtn');
const shareInput = document.getElementById('shareLinkInput');
const copyStatus = document.getElementById('copyLinkStatus');
const copyUpiBtn = document.getElementById('copyUpiIdBtn');
const copyUpiStatus = document.getElementById('copyUpiStatus');
const payUpiLink = document.getElementById('payUpiAppLink');
const legalDialog = document.getElementById('legalDialog');
const legalDialogContent = document.getElementById('legalDialogContent');
if (payUpiLink) payUpiLink.href = SUPPORT_UPI_URI;

let deferredPrompt = null;

function applyTheme() {
  const theme = getSavedTheme();
  document.documentElement.dataset.theme = theme;
  const themeColors = { light: '#1F5E3B', dark: '#0b0e14', beige: '#1F5E3B' };
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = themeColors[theme] || themeColors.light;
}

function isStandaloneMode() {
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
}

function detectPlatform() {
  const ua = navigator.userAgent || '';
  if (/iphone|ipad|ipod/i.test(ua)) return 'ios';
  if (/android/i.test(ua)) return 'android';
  return 'desktop';
}

function highlightPlatformGuide() {
  const platform = detectPlatform();
  document.querySelectorAll('[data-platform-card]').forEach(card => {
    card.classList.toggle('is-recommended', card.dataset.platformCard === platform);
  });
  document.querySelectorAll('[data-platform-badge]').forEach(badge => {
    badge.hidden = badge.dataset.platformBadge !== platform;
  });
}

function updateInstallButtonState() {
  if (!installBtn || !installBtnLabel) return;
  if (isStandaloneMode()) {
    installBtn.disabled = true;
    installBtnLabel.dataset.i18n = 'dlInstalledBtn';
    installBtnLabel.textContent = t('dlInstalledBtn');
  } else {
    installBtn.disabled = false;
    installBtnLabel.dataset.i18n = 'dlInstallBtn';
    installBtnLabel.textContent = t('dlInstallBtn');
  }
}

function updateMetadata() {
  document.title = `${t('appName')} · ${t('dlPageTitle')}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = t('dlHeroSubtitle');
}

function initLanguage() {
  const saved = getSavedLanguage();
  setLanguage(saved);
  updateMetadata();
  translateDom(document);
  document.querySelectorAll('[data-language]').forEach(button => {
    button.classList.toggle('is-selected', button.dataset.language === saved);
    button.addEventListener('click', () => {
      const lang = button.dataset.language;
      saveLanguagePreference(lang);
      setLanguage(lang);
      updateMetadata();
      translateDom(document);
      updateInstallButtonState();
      document.querySelectorAll('[data-language]').forEach(item => {
        item.classList.toggle('is-selected', item === button);
      });
    });
  });
}

function showFeedback(el, message, isError = false) {
  if (!el) return;
  el.textContent = message;
  el.classList.toggle('is-error', isError);
  el.hidden = false;
}

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredPrompt = event;
  updateInstallButtonState();
});

window.addEventListener('appinstalled', () => {
  deferredPrompt = null;
  updateInstallButtonState();
  showFeedback(installFeedback, t('pwaInstalled'));
});

installBtn?.addEventListener('click', async () => {
  if (isStandaloneMode()) {
    showFeedback(installFeedback, t('pwaInstalled'));
    return;
  }
  if (deferredPrompt) {
    deferredPrompt.prompt();
    try {
      await deferredPrompt.userChoice;
    } finally {
      deferredPrompt = null;
      updateInstallButtonState();
    }
    return;
  }
  const platform = detectPlatform();
  const targetCard = document.querySelector(`[data-platform-card="${platform}"]`);
  showFeedback(installFeedback, t('dlPromptUnavailable'));
  targetCard?.scrollIntoView({ behavior: 'smooth', block: 'center' });
  targetCard?.classList.add('is-pulsed');
  setTimeout(() => targetCard?.classList.remove('is-pulsed'), 1400);
});

copyBtn?.addEventListener('click', async () => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(SHARE_URL);
      showFeedback(copyStatus, t('dlCopiedMsg'));
      return;
    }
    throw new Error('Clipboard API unavailable');
  } catch {
    if (shareInput) {
      shareInput.focus();
      shareInput.select();
      try {
        const ok = document.execCommand('copy');
        if (ok) {
          showFeedback(copyStatus, t('dlCopiedMsg'));
          return;
        }
      } catch {
        // Fallback message below.
      }
    }
    showFeedback(copyStatus, t('dlCopyFailMsg'), true);
  }
});

copyUpiBtn?.addEventListener('click', async () => {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(SUPPORT_UPI_ID);
      showFeedback(copyUpiStatus, t('supportCopiedMsg'));
      return;
    }
    throw new Error('Clipboard API unavailable');
  } catch {
    const previousFocus = document.activeElement;
    const field = document.createElement('textarea');
    field.value = SUPPORT_UPI_ID;
    field.setAttribute('readonly', '');
    field.className = 'visually-hidden-copy';
    document.body.append(field);
    field.select();
    try {
      const ok = document.execCommand('copy');
      if (ok) {
        showFeedback(copyUpiStatus, t('supportCopiedMsg'));
        return;
      }
    } catch {
      // Fallback message below.
    } finally {
      field.remove();
      previousFocus?.focus?.({ preventScroll: true });
    }
    showFeedback(copyUpiStatus, t('supportCopyFailMsg'), true);
  }
});

document.addEventListener('click', event => {
  const legalBtn = event.target.closest('[data-legal-modal]');
  if (legalBtn && legalDialog && legalDialogContent) {
    event.preventDefault();
    legalDialogContent.innerHTML = renderLegalDialog(legalBtn.dataset.legalModal);
    translateDom(legalDialogContent);
    if (!legalDialog.open) legalDialog.showModal();
    return;
  }
  if (event.target.closest('[data-action="close-dialog"]') && legalDialog?.open) {
    legalDialog.close();
  }
});

legalDialog?.addEventListener('click', event => {
  if (event.target === legalDialog) legalDialog.close();
});

applyTheme();
initLanguage();
highlightPlatformGuide();
updateInstallButtonState();

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  const registerSw = () => navigator.serviceWorker.register('./sw.js', { scope: './' }).catch(() => {});
  if (document.readyState === 'complete') registerSw();
  else window.addEventListener('load', registerSw, { once: true });
}
