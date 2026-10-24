import { escapeHtml } from './access.js';
import { t } from './i18n.js';

const POLICY_SECTIONS = {
  privacy: [
    ['legalPrivacy1Title', 'legalPrivacy1'], ['legalPrivacy2Title', 'legalPrivacy2'],
    ['legalPrivacy3Title', 'legalPrivacy3'], ['legalPrivacy4Title', 'legalPrivacy4'],
    ['legalPrivacy5Title', 'legalPrivacy5'], ['legalPrivacy6Title', 'legalPrivacy6'],
    ['legalPrivacy7Title', 'legalPrivacy7']
  ],
  terms: [
    ['legalTerms1Title', 'legalTerms1'], ['legalTerms2Title', 'legalTerms2'],
    ['legalTerms3Title', 'legalTerms3'], ['legalTerms4Title', 'legalTerms4']
  ],
  cookies: [
    ['legalCookies1Title', 'legalCookies1'], ['legalCookies2Title', 'legalCookies2'],
    ['legalCookies3Title', 'legalCookies3']
  ]
};

export function renderLegalPage(selected = 'privacy') {
  const tabs = [
    ['privacy', 'privacyPolicy'], ['terms', 'terms'], ['cookies', 'cookies']
  ];
  const tabButtons = tabs.map(([id, key]) => `<button class="tab-button ${selected === id ? 'is-active' : ''}" data-action="legal-tab" data-tab="${id}" aria-pressed="${selected === id}">${escapeHtml(t(key))}</button>`).join('');
  const introKey = selected === 'privacy' ? 'legalPrivacyLead' : selected === 'terms' ? 'legalTermsLead' : 'legalCookiesLead';
  const headingKey = selected === 'privacy' ? 'legalPrivacyHeading' : selected === 'terms' ? 'legalTermsHeading' : 'legalCookiesHeading';
  const sections = (POLICY_SECTIONS[selected] || POLICY_SECTIONS.privacy).map(([titleKey, bodyKey]) => `
    <section class="policy-section"><h3>${escapeHtml(t(titleKey))}</h3><p>${escapeHtml(t(bodyKey))}</p></section>
  `).join('');
  const officialSources = selected === 'privacy' ? `<p class="official-sources">${escapeHtml(t('officialActSource'))}: <a href="https://www.indiacode.nic.in/indiacode/handle/123456789/22037?view_type=browse" target="_blank" rel="noopener noreferrer">India Code</a> · ${escapeHtml(t('officialRulesSource'))}: <a href="https://www.meity.gov.in/documents/act-and-policies/digital-personal-data-protection-rules-2025-gDOxUjMtQWa?pageTitle=Digital-Personal-Data-Protection-Rules-2025" target="_blank" rel="noopener noreferrer">MeitY</a></p>` : '';
  const operatorContact = selected === 'privacy' ? `<section class="policy-section"><h3>${escapeHtml(t('operatorContactLabel'))}</h3><p>${escapeHtml(t('operatorContactIntro'))}</p><p><strong>${escapeHtml(t('operatorName'))}</strong><br>${escapeHtml(t('operatorLocation'))}</p></section>` : '';
  return `
    <div class="page-heading"><div><p class="eyebrow">${escapeHtml(t('peopleTitle'))}</p><h1>${escapeHtml(t(headingKey))}</h1></div></div>
    <div class="policy-layout">
      <div class="tab-row" role="tablist">${tabButtons}</div>
      <article class="card policy-card">
        <p class="policy-date">${escapeHtml(t('effectiveDate'))}</p>
        <p class="policy-lead">${escapeHtml(t(introKey))}</p>
        ${sections}
        ${operatorContact}
        ${officialSources}
      </article>
      <p class="muted policy-note">${escapeHtml(t('legalTemplateNote'))}</p>
    </div>
  `;
}
