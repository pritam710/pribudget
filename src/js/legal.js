import { escapeHtml } from './access.js';
import { t } from './i18n.js';

const POLICY_SECTIONS = {
  privacy: [
    ['legalPrivacy1Title', 'legalPrivacy1'],
    ['legalPrivacy2Title', 'legalPrivacy2'],
    ['legalPrivacy3Title', 'legalPrivacy3'],
    ['legalPrivacy4Title', 'legalPrivacy4'],
    ['legalPrivacy5Title', 'legalPrivacy5'],
    ['legalPrivacy6Title', 'legalPrivacy6'],
    ['legalPrivacy7Title', 'legalPrivacy7']
  ],
  terms: [
    ['legalTerms1Title', 'legalTerms1'],
    ['legalTerms2Title', 'legalTerms2'],
    ['legalTerms3Title', 'legalTerms3'],
    ['legalTerms4Title', 'legalTerms4'],
    ['legalTerms5Title', 'legalTerms5']
  ],
  cookies: [
    ['legalCookies1Title', 'legalCookies1'],
    ['legalCookies2Title', 'legalCookies2'],
    ['legalCookies3Title', 'legalCookies3']
  ]
};

export function legalHeadingKey(selected = 'privacy') {
  return selected === 'privacy' ? 'legalPrivacyHeading' : selected === 'terms' ? 'legalTermsHeading' : 'legalCookiesHeading';
}

export function renderLegalContent(selected = 'privacy') {
  const key = POLICY_SECTIONS[selected] ? selected : 'privacy';
  const introKey = key === 'privacy' ? 'legalPrivacyLead' : key === 'terms' ? 'legalTermsLead' : 'legalCookiesLead';
  const sections = POLICY_SECTIONS[key].map(([titleKey, bodyKey]) => `
    <section class="policy-section">
      <h3>${escapeHtml(t(titleKey))}</h3>
      <p>${escapeHtml(t(bodyKey))}</p>
    </section>
  `).join('');
  const officialSources = key === 'privacy'
    ? `<p class="official-sources">${escapeHtml(t('officialActSource'))}: <a href="https://www.indiacode.nic.in/indiacode/handle/123456789/22037?view_type=browse" target="_blank" rel="noopener noreferrer">India Code</a> · ${escapeHtml(t('officialRulesSource'))}: <a href="https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025" target="_blank" rel="noopener noreferrer">MeitY</a></p>`
    : '';
  const operatorContact = key === 'privacy'
    ? `<section class="policy-section"><h3>${escapeHtml(t('operatorContactLabel'))}</h3><p>${escapeHtml(t('operatorContactIntro'))}</p><p><strong>${escapeHtml(t('operatorName'))}</strong><br>${escapeHtml(t('operatorLocation'))}</p></section>`
    : '';
  return `
    <p class="policy-date">${escapeHtml(t('effectiveDate'))}</p>
    <p class="policy-lead">${escapeHtml(t(introKey))}</p>
    ${sections}
    ${operatorContact}
    ${officialSources}
    <p class="muted policy-note">${escapeHtml(t('legalTemplateNote'))}</p>
  `;
}

export function renderLegalDialog(selected = 'privacy') {
  const heading = t(legalHeadingKey(selected));
  return `
    <div class="dialog-body legal-dialog-body">
      <div class="dialog-head">
        <div>
          <p class="eyebrow">${escapeHtml(t('appName'))}</p>
          <h2>${escapeHtml(heading)}</h2>
        </div>
        <button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('closeModal'))}">×</button>
      </div>
      <div class="legal-dialog-scroll">${renderLegalContent(selected)}</div>
      <div class="dialog-actions">
        <button class="button button-primary" type="button" data-action="close-dialog">${escapeHtml(t('understandClose'))}</button>
      </div>
    </div>
  `;
}

export function renderLegalPage(selected = 'privacy') {
  const tabs = [['privacy', 'privacyPolicy'], ['terms', 'terms'], ['cookies', 'cookies']];
  const tabButtons = tabs.map(([id, key]) => `<button class="tab-button ${selected === id ? 'is-active' : ''}" type="button" data-action="legal-tab" data-tab="${id}" aria-pressed="${selected === id}">${escapeHtml(t(key))}</button>`).join('');
  return `
    <div class="policy-layout">
      <div class="tab-row" role="tablist">${tabButtons}</div>
      <article class="card policy-card">${renderLegalContent(selected)}</article>
    </div>
  `;
}
