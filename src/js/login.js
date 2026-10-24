import { isCloudConfigured, requestEmailCode, requestSignInLink, signInWithPassword, verifyEmailCode } from './db.js';
import { setLanguage, t } from './i18n.js';

const status = document.getElementById('authStatus');
const configMessage = document.getElementById('authConfigMessage');
const configured = isCloudConfigured();

function updateLoginMetadata() {
  document.title = `${t('appName')} · ${t('loginTitle')}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = t('loginIntro');
}

function setStatus(message, error = false) {
  status.textContent = message;
  status.classList.toggle('is-error', error);
}

const savedLanguage = localStorage.getItem('arthanote_language');
setLanguage(['en', 'hi', 'mr'].includes(savedLanguage) ? savedLanguage : 'en');
updateLoginMetadata();
document.querySelectorAll('[data-language]').forEach(button => {
  button.classList.toggle('is-selected', button.dataset.language === (savedLanguage || 'en'));
  button.addEventListener('click', () => {
    const language = button.dataset.language;
    setLanguage(language);
    updateLoginMetadata();
    localStorage.setItem('arthanote_language', language);
    document.querySelectorAll('[data-language]').forEach(item => item.classList.toggle('is-selected', item === button));
  });
});

if (!configured) configMessage.textContent = t('authConfigNeeded');
else configMessage.textContent = t('authOfflineNote');
document.querySelectorAll('[data-auth-form] button').forEach(button => { button.disabled = !configured; });

document.getElementById('demoButton').addEventListener('click', () => location.replace('./index.html?mode=demo'));

document.addEventListener('submit', async event => {
  const form = event.target.closest('[data-auth-form]');
  if (!form) return;
  event.preventDefault();
  if (!form.reportValidity()) return;
  const values = new FormData(form);
  const email = String(values.get('email') || '').trim();
  const password = String(values.get('password') || '');
  const token = String(values.get('token') || '').trim();
  setStatus(t('authWorking'));
  document.querySelectorAll('[data-auth-form] button').forEach(button => { button.disabled = true; });
  try {
    switch (form.dataset.authForm) {
      case 'password':
        await signInWithPassword(email, password);
        location.replace('./index.html?mode=private');
        return;
      case 'link':
        await requestSignInLink(email);
        setStatus(t('signInSent'));
        break;
      case 'code-send':
        await requestEmailCode(email);
        setStatus(t('signInSent'));
        break;
      case 'code-verify':
        await verifyEmailCode(email, token);
        location.replace('./index.html?mode=private');
        return;
    }
  } catch {
    setStatus(t('authFailed'), true);
  } finally {
    document.querySelectorAll('[data-auth-form] button').forEach(button => { button.disabled = !configured; });
  }
});
