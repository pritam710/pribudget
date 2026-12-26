import {
  assetTypeLabel,
  billingCycleLabel,
  canViewerSee,
  compoundingLabel,
  escapeHtml,
  formatDurationMonths,
  formatINR,
  getTotals,
  iconSvg,
  insuranceTypeLabel,
  itemDisplayName,
  loanRemaining,
  loanTimeLeft,
  loanTypeLabel,
  monthlyIncome,
  propertySubtypeLabel,
  sharingLabel,
  vehicleTypeLabel,
  viewerLabel
} from './access.js';
import {
  GEMINI_MODELS,
  getAiProxyUrl,
  getAiRoutingMode,
  getBuiltInAiStatus,
  getGeminiApiKey,
  getGeminiModel,
  hasGeminiKey,
  isCloudAiAvailable
} from './ai.js';
import { SUPPORT_UPI_ID, SUPPORT_UPI_NAME, SUPPORT_UPI_URI } from './config.js';
import {
  calculateInsuranceMonthlyReserve,
  calculatePropertyValuation,
  calculateVehicleValuation,
  formatDateTimeDisplay,
  formatMonthLabel,
  formatPayoffDate,
  formatShortDateDisplay,
  getDueReminders,
  getMonthKey,
  getReminderStatus,
  getRenewalStatus,
  getShortLoanPaidTotal,
  getShortLoanRemaining,
  isLendingIncome,
  normalizeLoan,
  shouldShowMonthCloseReminder,
  simulateAmortization,
  simulatePrepayment
} from './finance.js';
import { t, translateDom } from './i18n.js';
import { hasBiometricEnabled, hasPinEnabled, saveThemePreference } from './security.js';
import { AVATAR_TONES, FINANCIAL_GOALS, getProfileInitials, normalizeProfile, state } from './state.js';

const PAGES = [
  ['overview', 'navOverview', 'navHomeShort', 'overview'],
  ['incomes', 'navIncome', 'navIncomeShort', 'income'],
  ['assets', 'navAssets', 'navAssetsShort', 'assets'],
  ['loans', 'navLoans', 'navLoansShort', 'loans'],
  ['bills', 'navBills', 'navBillsShort', 'bills']
];

const GOAL_LABEL_KEYS = {
  debt_free: 'goalDebtFree',
  wealth_building: 'goalWealthBuilding',
  home_purchase: 'goalHomePurchase',
  emergency_fund: 'goalEmergencyFund',
  retirement: 'goalRetirement'
};

const TONE_LABEL_KEYS = {
  forest: 'toneForest',
  emerald: 'toneEmerald',
  teal: 'toneTeal',
  slate: 'toneSlate',
  amber: 'toneAmber',
  plum: 'tonePlum'
};

export function renderApp(context = {}) {
  renderChrome(context);
  const root = document.getElementById('appContent');
  if (!root) return;
  const page = state.activePage || 'overview';
  const renderers = {
    overview: () => renderOverview(context),
    incomes: () => renderIncomes(context),
    assets: () => renderAssets(context),
    loans: () => renderLoans(context.simStateMap, context),
    bills: () => renderBills(context),
    profile: () => renderProfile(context),
    settings: () => renderSettings(context)
  };
  root.innerHTML = (renderers[page] || (() => renderOverview(context)))();
  translateDom(root);
}

export function renderChrome(context = {}) {
  const currentPage = state.activePage || 'overview';
  const pageMeta = {
    overview: ['overviewTitle', 'overviewIntro'],
    incomes: ['incomeTitle', 'incomeIntro'],
    assets: ['assetTitle', 'assetIntro'],
    loans: ['loanTitle', 'loanIntro'],
    bills: ['billsTitle', 'billsIntro'],
    profile: ['profileTitle', 'profileIntro'],
    settings: ['settingsTitle', 'settingsIntro']
  };
  const [titleKey, descriptionKey] = pageMeta[currentPage] || pageMeta.overview;
  document.title = `${t('appName')} · ${t(titleKey)}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = `${t(titleKey)}. ${t(descriptionKey)}`;

  const nav = document.getElementById('mainNav');
  if (nav) {
    nav.innerHTML = PAGES.map(([id, labelKey, , icon]) => `
      <button class="nav-link ${currentPage === id ? 'is-active' : ''}" type="button" data-page="${id}" aria-current="${currentPage === id ? 'page' : 'false'}">
        ${iconSvg(icon, 'nav-icon')}<span>${escapeHtml(t(labelKey))}</span>
      </button>
    `).join('');
  }

  const bottomNav = document.getElementById('bottomNav');
  if (bottomNav) {
    bottomNav.innerHTML = PAGES.map(([id, labelKey, shortKey, icon]) => `
      <button class="bottom-nav-link ${currentPage === id ? 'is-active' : ''}" type="button" data-page="${id}" aria-label="${escapeHtml(t(labelKey))}" aria-current="${currentPage === id ? 'page' : 'false'}">
        ${iconSvg(icon, 'nav-icon')}<span>${escapeHtml(t(shortKey))}</span>
      </button>
    `).join('');
  }

  const profile = normalizeProfile(state.profile);
  const profileButton = document.getElementById('profileButton');
  if (profileButton) {
    profileButton.classList.toggle('is-active', currentPage === 'profile');
    profileButton.setAttribute('aria-current', currentPage === 'profile' ? 'page' : 'false');
    profileButton.setAttribute('aria-label', t('navProfile'));
    profileButton.title = profile.fullName ? `${profile.fullName} · ${t('navProfile')}` : t('navProfile');
  }
  const avatarBadge = document.getElementById('headerAvatarBadge');
  if (avatarBadge) {
    avatarBadge.textContent = getProfileInitials(profile);
    avatarBadge.className = `profile-pill-avatar avatar-tone-${profile.avatarColor}`;
  }
  const profileLabel = document.getElementById('headerProfileLabel');
  if (profileLabel) {
    const firstName = profile.fullName ? profile.fullName.split(/\s+/)[0] : '';
    if (firstName) {
      delete profileLabel.dataset.i18n;
      profileLabel.textContent = firstName;
    } else {
      profileLabel.dataset.i18n = 'navProfile';
      profileLabel.textContent = t('navProfile');
    }
  }

  const guideButton = document.getElementById('guideButton');
  if (guideButton) {
    guideButton.setAttribute('aria-label', t('guideOpen'));
    guideButton.title = t('guideOpen');
  }

  const settingsButton = document.getElementById('settingsButton');
  if (settingsButton) {
    settingsButton.classList.toggle('is-active', currentPage === 'settings');
    settingsButton.setAttribute('aria-current', currentPage === 'settings' ? 'page' : 'false');
    settingsButton.setAttribute('aria-label', t('navSettings'));
    settingsButton.title = t('navSettings');
  }

  const viewer = document.getElementById('viewerSelect');
  if (viewer) {
    const groups = state.groups.map(group => `<option value="${escapeHtml(group.id)}">${escapeHtml(itemDisplayName(group))}</option>`).join('');
    const members = state.members.map(person => `<option value="${escapeHtml(person.id)}">${escapeHtml(itemDisplayName(person))}</option>`).join('');
    const groupsOpt = groups ? `<optgroup label="${escapeHtml(t('groupView'))}">${groups}</optgroup>` : '';
    const membersOpt = members ? `<optgroup label="${escapeHtml(t('people'))}">${members}</optgroup>` : '';
    viewer.innerHTML = `<option value="self">${escapeHtml(t('adminView'))}</option>${groupsOpt}${membersOpt}`;
    viewer.value = state.viewerRole || 'self';
  }

  document.documentElement.dataset.theme = state.theme || 'light';
  saveThemePreference(state.theme || 'light');
  const themeColors = { light: '#1F5E3B', dark: '#0b0e14', beige: '#1F5E3B' };
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.content = themeColors[state.theme] || themeColors.light;
  document.documentElement.classList.toggle('viewer-preview', state.viewerRole !== 'self');
  document.documentElement.classList.toggle('large-text', Boolean(state.largeText));

  const demoBanner = document.getElementById('demoBanner');
  if (demoBanner) {
    if (context.mode === 'demo') {
      demoBanner.hidden = false;
      demoBanner.innerHTML = `<div class="demo-banner-inner">
        <span class="demo-banner-text">${iconSvg('info')} <span>${escapeHtml(t('demoBannerText'))}</span></span>
        <a class="button button-primary compact-action demo-banner-cta" href="./login.html#register">${escapeHtml(t('demoBannerCta'))}</a>
      </div>`;
    } else {
      demoBanner.hidden = true;
      demoBanner.innerHTML = '';
    }
  }

  const banner = document.getElementById('viewBanner');
  if (banner) {
    if (state.viewerRole === 'self') {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    } else {
      const name = viewerLabel();
      banner.classList.remove('hidden');
      banner.innerHTML = `<span>${escapeHtml(t('previewBanner', { name }))}</span><button class="button button-quiet compact-action" type="button" data-action="admin-view">${escapeHtml(t('backToAdmin'))}</button>`;
    }
  }
  translateDom(document);
}

function heading(eyebrow, title, intro, action = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${escapeHtml(t(eyebrow))}</p><h1>${escapeHtml(t(title))}</h1><p class="page-intro">${escapeHtml(t(intro))}</p></div>${action}</div>`;
}

function amountCard(titleKey, value, noteText = '', extraClass = '') {
  return `<article class="metric-card ${extraClass}"><span class="metric-label">${escapeHtml(t(titleKey))}</span><strong class="money metric-value">${formatINR(value)}</strong>${noteText ? `<small class="metric-note">${escapeHtml(noteText)}</small>` : ''}</article>`;
}

function kpiCard({ titleKey, value, noteText, icon, page = '', tone = '' }) {
  const tag = page ? 'button' : 'article';
  const attrs = page ? `type="button" data-page="${escapeHtml(page)}"` : '';
  const chevron = page ? `<span class="kpi-chevron" aria-hidden="true">${iconSvg('chevronRight')}</span>` : '';
  return `<${tag} class="kpi-card ${tone}" ${attrs}>
    <div class="kpi-top">
      <div class="kpi-heading">
        <span class="kpi-label">${escapeHtml(t(titleKey))}</span>
        <strong class="money kpi-value">${formatINR(value)}</strong>
      </div>
      <span class="kpi-icon-badge" aria-hidden="true">${iconSvg(icon)}</span>
    </div>
    <div class="kpi-bottom">
      <small class="kpi-note">${escapeHtml(noteText)}</small>
      ${chevron}
    </div>
  </${tag}>`;
}

function moneyStepper({ collection, id, field, label, value, step = 100, hint = '' }) {
  const safeValue = Math.max(0, Number(value) || 0);
  const readonly = state.viewerRole === 'self' ? '' : 'readonly';
  const disabled = state.viewerRole === 'self' ? '' : 'disabled';
  return `<label class="field-group"><span>${escapeHtml(t(label))}${hint ? `<small>${escapeHtml(hint)}</small>` : ''}</span><div class="stepper">
    <button class="step-button" type="button" ${disabled} data-action="step-value" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(id)}" data-field="${escapeHtml(field)}" data-step="-${step}" aria-label="${escapeHtml(t('decrease'))} ${escapeHtml(t(label))}">−</button>
    <input class="input money-input" ${readonly} inputmode="numeric" type="number" min="0" step="1" value="${safeValue}" data-action="edit-value" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(id)}" data-field="${escapeHtml(field)}" aria-label="${escapeHtml(t(label))}" />
    <button class="step-button" type="button" ${disabled} data-action="step-value" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(id)}" data-field="${escapeHtml(field)}" data-step="${step}" aria-label="${escapeHtml(t('increase'))} ${escapeHtml(t(label))}">+</button>
  </div></label>`;
}

function itemActionButtons(collection, id, editAction) {
  if (state.viewerRole !== 'self') return '';
  return `<div class="card-icon-actions">
    <button class="icon-button" type="button" data-action="${escapeHtml(editAction)}" data-id="${escapeHtml(id)}" aria-label="${escapeHtml(t('edit'))}" title="${escapeHtml(t('edit'))}">${iconSvg('edit')}</button>
    <button class="icon-button icon-button-danger" type="button" data-action="delete-item" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(id)}" aria-label="${escapeHtml(t('delete'))}" title="${escapeHtml(t('delete'))}">${iconSvg('trash')}</button>
  </div>`;
}

function accessFooter(collection, item) {
  const label = sharingLabel(item, t);
  const edit = state.viewerRole === 'self' ? `<button class="text-button access-button" type="button" data-action="edit-access" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}">${escapeHtml(t('editAccess'))}</button>` : '';
  return `<div class="card-foot"><span class="share-label">${escapeHtml(label)}</span>${edit}</div>`;
}

function emptyState() {
  return `<div class="empty-state"><span aria-hidden="true">◌</span><p>${escapeHtml(t('noItems'))}</p></div>`;
}

function incomeBadge(type) {
  return type === 'lending' ? t('lendingType') : type === 'rental' ? t('rentalType') : t('directType');
}

function starterBadge(item) {
  if (!item?.isStarter) return '';
  return `<span class="starter-pill">${escapeHtml(t('starterBadge'))}</span>`;
}

function monthCloseReminderHtml() {
  const reminder = shouldShowMonthCloseReminder({
    monthlyHistory: state.monthlyHistory,
    transactions: state.transactions,
    dismissedMonth: state.reminderDismissedMonth
  });
  if (!reminder.show) return '';
  const monthLabel = formatMonthLabel(reminder.monthKey, state.language || 'en');
  return `<aside class="month-reminder-banner" role="status">
    <div class="month-reminder-copy">
      ${iconSvg('calendar')}
      <span>${escapeHtml(t('monthCloseReminderText', { month: monthLabel }))}</span>
    </div>
    <div class="month-reminder-actions">
      <button type="button" class="button button-primary compact-action" data-action="open-monthly-report" data-month-key="${escapeHtml(reminder.monthKey)}">${escapeHtml(t('monthCloseShareBtn'))}</button>
      <button type="button" class="helper-tip-close" data-action="dismiss-month-reminder" data-month-key="${escapeHtml(reminder.monthKey)}" aria-label="${escapeHtml(t('tipDismiss'))}">×</button>
    </div>
  </aside>`;
}

function reminderStatusBadgesHtml(collection, item) {
  const locale = state.language || 'en';
  const info = getReminderStatus(collection, item);
  const parts = [];
  if (info.status === 'due_today') {
    parts.push(`<span class="reminder-pill is-today">${iconSvg('bell')} ${escapeHtml(t('reminderBadgeDueToday'))}</span>`);
  } else if (info.status === 'overdue') {
    parts.push(`<span class="reminder-pill is-overdue">${iconSvg('clock')} ${escapeHtml(t('reminderBadgeOverdue'))}</span>`);
  } else if (info.status === 'scheduled' && info.nextDate) {
    parts.push(`<span class="reminder-pill is-scheduled">${iconSvg('bell')} ${escapeHtml(t('reminderBadgeNext', { when: formatDateTimeDisplay(info.nextDate, locale) }))}</span>`);
  }
  if (item?.lastRemindedAt) {
    parts.push(`<span class="reminder-pill is-muted">${iconSvg('send')} ${escapeHtml(t('reminderBadgeLast', { when: formatShortDateDisplay(item.lastRemindedAt, locale) }))}</span>`);
  }
  return parts.length ? `<div class="reminder-badges">${parts.join('')}</div>` : '';
}

function recordReminderActionsHtml(collection, item, { isSettled = false } = {}) {
  if (state.viewerRole !== 'self') return '';
  if (isSettled) return '';
  return `<div class="record-quick-actions">
    <button class="button button-quiet compact-action" type="button" data-action="open-reminder" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}">${iconSvg('bell')} ${escapeHtml(t('remindBtn'))}</button>
    <button class="button button-primary compact-action" type="button" data-action="open-payment" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}">${iconSvg('checkCircle')} ${escapeHtml(t('recordPaymentBtn'))}</button>
  </div>`;
}

function paymentHistoryHtml(collection, item) {
  const history = Array.isArray(item?.paymentHistory) ? item.paymentHistory : [];
  if (!history.length) return '';
  const locale = state.language || 'en';
  const canEdit = state.viewerRole === 'self';
  const rows = history.map(entry => {
    const when = formatDateTimeDisplay(entry.paidAt, locale);
    const noteHtml = entry.note ? `<small class="payment-log-note">${escapeHtml(entry.note)}</small>` : '';
    const deleteBtn = canEdit
      ? `<button class="icon-button icon-button-danger payment-log-delete" type="button" data-action="delete-payment" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}" data-payment-id="${escapeHtml(entry.id)}" aria-label="${escapeHtml(t('paymentUndoBtn'))}" title="${escapeHtml(t('paymentUndoBtn'))}">${iconSvg('trash')}</button>`
      : '';
    return `<li class="payment-log-item">
      <div class="payment-log-copy">
        <strong class="money">${formatINR(entry.amount)}</strong>
        <span class="payment-log-when">${escapeHtml(when)}</span>
        ${noteHtml}
      </div>
      ${deleteBtn}
    </li>`;
  }).join('');
  return `<details class="payment-history-accordion">
    <summary>${iconSvg('clock')} <span>${escapeHtml(t('paymentHistoryToggle', { count: history.length }))}</span></summary>
    <ul class="payment-log-list">${rows}</ul>
  </details>`;
}

function dueRemindersBannerHtml(context = {}) {
  if (context.dueRemindersDismissed) return '';
  const dueList = getDueReminders(state, canViewerSee);
  if (!dueList.length) return '';
  const locale = state.language || 'en';
  const rows = dueList.map(entry => {
    const badgeClass = entry.status === 'overdue' ? 'is-overdue' : 'is-today';
    const badgeText = t(entry.status === 'overdue' ? 'reminderBadgeOverdue' : 'reminderBadgeDueToday');
    const whenText = entry.scheduledDate ? formatDateTimeDisplay(entry.scheduledDate, locale) : '';
    const actions = state.viewerRole === 'self'
      ? `<div class="due-reminder-item-actions">
          <button type="button" class="button button-quiet compact-action" data-action="open-reminder" data-collection="${escapeHtml(entry.collection)}" data-id="${escapeHtml(entry.id)}">${iconSvg('bell')} ${escapeHtml(t('remindersDueSendBtn'))}</button>
          <button type="button" class="button button-primary compact-action" data-action="open-payment" data-collection="${escapeHtml(entry.collection)}" data-id="${escapeHtml(entry.id)}">${iconSvg('checkCircle')} ${escapeHtml(t('markPaidBtn'))}</button>
        </div>`
      : '';
    return `<div class="due-reminder-item">
      <div class="due-reminder-copy">
        <div class="due-reminder-head">
          <span class="reminder-pill ${badgeClass}">${escapeHtml(badgeText)}</span>
          <strong>${escapeHtml(itemDisplayName(entry.item))}</strong>
          <b class="money due-reminder-amt">${formatINR(entry.amount)}</b>
        </div>
        ${whenText ? `<small class="muted">${escapeHtml(whenText)}</small>` : ''}
      </div>
      ${actions}
    </div>`;
  }).join('');

  return `<aside class="due-reminders-banner" role="region" aria-label="${escapeHtml(t('remindersDueTitle'))}">
    <div class="due-reminders-top">
      <div class="due-reminders-title">
        ${iconSvg('bell')}
        <div>
          <strong>${escapeHtml(t('remindersDueTitle'))}</strong>
          <small>${escapeHtml(t('remindersDueSub', { count: dueList.length }))}</small>
        </div>
      </div>
      <button type="button" class="helper-tip-close" data-action="dismiss-due-reminders" aria-label="${escapeHtml(t('tipDismiss'))}">×</button>
    </div>
    <div class="due-reminders-list">${rows}</div>
  </aside>`;
}

function renderOverview(context = {}) {
  const totals = getTotals();
  const incomes = totals.incomes.slice(0, 4);
  const loans = totals.loans.slice(0, 4);
  const maxFlow = Math.max(totals.monthlyInflow, totals.actualOutflow, 1);
  const usagePercent = Math.min(100, Math.round((totals.actualOutflow / maxFlow) * 100));
  const netSavedPrefix = totals.netSaved > 0 ? '+' : '';
  const activeMonthLabel = formatMonthLabel(totals.monthKey, state.language || 'en');

  const foir = totals.foir;
  const foirDisplay = !foir.valid ? t('foirNoIncome') : `${foir.percent.toFixed(1)}%`;
  const foirStatusText = foir.status === 'healthy' ? t('foirHealthy') : foir.status === 'moderate' ? t('foirModerate') : t('foirHigh');
  const foirProgress = Math.min(100, Math.round(foir.percent));

  const billsAndInsOutflow = totals.paidBillsTotal + totals.paidInsurancesTotal + totals.dailyExpensesTotal;

  return `
    ${dueRemindersBannerHtml(context)}
    ${monthCloseReminderHtml()}
    <section class="home-summary-card" aria-label="${escapeHtml(t('monthlySummary'))}">
      <p class="eyebrow">${escapeHtml(t('overviewEyebrow'))} · ${escapeHtml(activeMonthLabel)}</p>
      <div class="summary-primary">
        <span class="summary-label">${escapeHtml(t('netWorth'))}</span>
        <strong class="money summary-figure ${totals.netWorth < 0 ? 'is-negative' : ''}">${formatINR(totals.netWorth)}</strong>
        <small class="summary-sub">${escapeHtml(t('netWorthSub', { assets: formatINR(totals.combinedAssets), debt: formatINR(totals.totalDebt) }))}</small>
      </div>

      <div class="summary-divider" role="presentation"></div>

      <div class="summary-ratios">
        <div class="summary-ratio-block">
          <div class="ratio-head">
            <div>
              <span class="summary-label">${escapeHtml(t('foirLabel'))}</span>
              <small class="summary-sub">${escapeHtml(t('foirSub'))}</small>
            </div>
            <div class="ratio-value-group">
              <strong class="money ratio-figure foir-text-${foir.status}">${escapeHtml(foirDisplay)}</strong>
              <span class="foir-pill foir-${foir.status}">${escapeHtml(foirStatusText)}</span>
            </div>
          </div>
          <progress class="progress-track foir-progress foir-bar-${foir.status}" value="${foirProgress}" max="100" aria-label="${escapeHtml(t('foirLabel'))}"></progress>
        </div>

        <div class="summary-secondary">
          <div class="summary-cashflow-head">
            <div>
              <span class="summary-label">${escapeHtml(t('monthlyCashflow'))}</span>
              <small class="summary-sub">${escapeHtml(t('overviewOutflowSub', { outflow: formatINR(totals.actualOutflow), planned: formatINR(totals.plannedOutflow) }))}</small>
            </div>
            <strong class="money summary-cashflow-figure ${totals.netSaved < 0 ? 'is-negative' : 'is-positive'}">${netSavedPrefix}${formatINR(totals.netSaved)}</strong>
          </div>
          <progress class="progress-track summary-progress" value="${usagePercent}" max="100" aria-label="${escapeHtml(t('cashflowUsageLabel'))}"></progress>
        </div>
      </div>
    </section>

    <section class="home-kpi-grid" aria-label="${escapeHtml(t('monthlySummary'))}">
      ${kpiCard({ titleKey: 'monthlyInflow', value: totals.monthlyInflow, noteText: t('interestRentWork'), icon: 'income', page: 'incomes', tone: 'kpi-positive' })}
      ${kpiCard({ titleKey: 'monthlyEmi', value: totals.monthlyEmi, noteText: t('overviewEmiSub', { paid: formatINR(totals.paidEmisTotal), debt: formatINR(totals.totalDebt) }), icon: 'loans', page: 'loans' })}
      ${kpiCard({ titleKey: 'overviewBillsIns', value: billsAndInsOutflow, noteText: t('overviewBillsInsSub', { budget: formatINR(totals.fixedBills), reserve: formatINR(totals.monthlyInsuranceReserve) }), icon: 'bills', page: 'bills' })}
      ${kpiCard({ titleKey: 'netBalance', value: totals.netSaved, noteText: t('overviewNetSavedSub', { rate: totals.savingsRate.toFixed(1) }), icon: 'wallet', page: 'bills', tone: totals.netSaved < 0 ? 'kpi-negative' : 'kpi-positive' })}
    </section>

    <section class="split-section home-glance-grid">
      <div class="section-card">
        <div class="section-title-row">
          <div>
            <p class="eyebrow">${escapeHtml(t('incomeAtAGlance'))}</p>
            <h2>${escapeHtml(t('navIncome'))}</h2>
          </div>
          <button class="text-button nowrap-action" type="button" data-page="incomes">${escapeHtml(t('viewAllIncome'))} →</button>
        </div>
        <div class="preview-list">
          ${incomes.length ? incomes.map(income => `
            <div class="preview-row">
              <span class="income-dot" aria-hidden="true">${iconSvg('income')}</span>
              <div class="preview-copy">
                <strong>${escapeHtml(itemDisplayName(income))}</strong>
                <small>${escapeHtml(incomeBadge(income.type))}</small>
              </div>
              <b class="money preview-amount is-positive">+${formatINR(monthlyIncome(income))}</b>
            </div>
          `).join('') : emptyState()}
        </div>
      </div>

      <div class="section-card">
        <div class="section-title-row">
          <div>
            <p class="eyebrow">${escapeHtml(t('loansAtAGlance'))}</p>
            <h2>${escapeHtml(t('navLoans'))}</h2>
          </div>
          <button class="text-button nowrap-action" type="button" data-page="loans">${escapeHtml(t('viewAllLoans'))} →</button>
        </div>
        <div class="preview-list">
          ${loans.length ? loans.map(loan => {
            const norm = normalizeLoan(loan);
            const sim = simulateAmortization(norm);
            const payoffLabel = sim.neverPaysOff ? t('emiTooLow') : `${sim.months > 0 ? formatPayoffDate(sim.months, state.language || 'en') : t('loanComplete')}`;
            return `
              <div class="preview-row">
                <span class="loan-icon" aria-hidden="true">${iconSvg(norm.icon)}</span>
                <div class="preview-copy">
                  <strong>${escapeHtml(itemDisplayName(norm))}</strong>
                  <small>${norm.annualRate.toFixed(2)}% ${escapeHtml(t('perAnnumShort'))} · ${escapeHtml(loanTypeLabel(norm.loanType))}</small>
                </div>
                <div class="preview-right">
                  <b class="money preview-amount">${formatINR(norm.monthlyEmi)}</b>
                  <small class="preview-status">${escapeHtml(payoffLabel)}</small>
                </div>
              </div>
            `;
          }).join('') : emptyState()}
        </div>
      </div>
    </section>
  `;
}

function helperTipHtml(tipKey, textKey, context = {}) {
  const dismissed = context.dismissedTips || [];
  if (dismissed.includes(tipKey)) return '';
  return `<aside class="helper-tip" role="note">
    <div class="helper-tip-copy">${iconSvg('info')}<span>${escapeHtml(t(textKey))}</span></div>
    <button type="button" class="helper-tip-close" data-action="dismiss-tip" data-tip="${escapeHtml(tipKey)}" aria-label="${escapeHtml(t('tipDismiss'))}" title="${escapeHtml(t('tipDismiss'))}">×</button>
  </aside>`;
}

function pinFieldHtml(id, name, labelKey) {
  return `<div class="field-group">
    <label for="${escapeHtml(id)}">${escapeHtml(t(labelKey))}</label>
    <div class="password-field">
      <input class="input money-input" id="${escapeHtml(id)}" name="${escapeHtml(name)}" type="password" inputmode="numeric" pattern="[0-9]{4}" maxlength="4" autocomplete="off" required placeholder="••••" />
      <button type="button" class="password-toggle" data-action="toggle-password" data-target="${escapeHtml(id)}" aria-pressed="false" aria-label="${escapeHtml(t('showPin'))}" title="${escapeHtml(t('showPin'))}">
        <span class="eye-icon-show">${iconSvg('eye')}</span>
        <span class="eye-icon-hide">${iconSvg('eyeOff')}</span>
      </button>
    </div>
  </div>`;
}

function renderIncomes(context = {}) {
  const incomes = getTotals().incomes;
  const add = `<button class="button button-primary" type="button" data-action="add-income">＋ ${escapeHtml(t('addIncome'))}</button>`;
  return `${heading('navIncome', 'incomeTitle', 'incomeIntro', add)}
    ${dueRemindersBannerHtml(context)}
    ${helperTipHtml('incomes', 'tipIncome', context)}
    <section class="card-grid">${incomes.length ? incomes.map(income => {
      const total = monthlyIncome(income);
      const isLending = isLendingIncome(income);
      const rate = isLending && income.principal > 0 ? (total / income.principal * 100).toFixed(2) : '';
      return `<article class="card income-card ${income.isStarter ? 'is-starter' : ''}">
        <div class="card-top">
          <div>
            <div class="badge-row">
              <span class="type-badge">${escapeHtml(incomeBadge(income.type))}</span>
              ${starterBadge(income)}
            </div>
            <h2>${escapeHtml(itemDisplayName(income))}</h2>
            ${income.notes ? `<p class="card-subtitle">${escapeHtml(income.notes)}</p>` : ''}
            ${isLending ? reminderStatusBadgesHtml('incomes', income) : ''}
          </div>
          ${itemActionButtons('incomes', income.id, 'edit-income')}
        </div>
        <div class="collection-total"><span>${escapeHtml(t('totalCollection'))}</span><strong class="money is-positive">+${formatINR(total)}<small>${escapeHtml(t('perMonth'))}</small></strong>${rate ? `<small class="rate-note">${escapeHtml(t('interestNote', { rate }))}</small>` : ''}</div>
        <div class="field-grid">
          ${income.type === 'lending' ? `${moneyStepper({ collection: 'incomes', id: income.id, field: 'principal', label: 'principalGiven', value: income.principal, step: 10000 })}${moneyStepper({ collection: 'incomes', id: income.id, field: 'monthlyAmount', label: 'monthlyReceived', value: income.monthlyAmount, step: 500 })}` : ''}
          ${income.type === 'rental' ? `${moneyStepper({ collection: 'incomes', id: income.id, field: 'baseRent', label: 'baseRent', value: income.baseRent, step: 500 })}${moneyStepper({ collection: 'incomes', id: income.id, field: 'tenantLightBill', label: 'tenantLight', value: income.tenantLightBill, step: 100 })}` : ''}
          ${income.type === 'direct' ? moneyStepper({ collection: 'incomes', id: income.id, field: 'monthlyAmount', label: 'monthlyAmount', value: income.monthlyAmount, step: 1000 }) : ''}
        </div>${income.type === 'rental' ? `<p class="calculation-note">${escapeHtml(t('rentCalculation', { rent: formatINR(income.baseRent), bill: formatINR(income.tenantLightBill) }))}</p>` : ''}
        ${isLending ? `${recordReminderActionsHtml('incomes', income)}${paymentHistoryHtml('incomes', income)}` : ''}
        ${accessFooter('incomes', income)}
      </article>`;
    }).join('') : emptyState()}</section>`;
}

function renderPropertyCard(property, loans) {
  const linkedLoan = property.linkedLoanId
    ? loans.find(l => String(l.id) === String(property.linkedLoanId)) || null
    : null;
  const val = calculatePropertyValuation(property, new Date().getFullYear(), linkedLoan);
  const subtype = propertySubtypeLabel(property.propertySubtype);
  const appSign = val.appreciationPercent > 0 ? '+' : '';
  const appTone = val.appreciationPercent >= 0 ? 'is-positive' : 'is-negative';
  const metaParts = [
    property.locality ? `${property.locality}` : '',
    property.areaSqft > 0 ? `${property.areaSqft.toLocaleString('en-IN')} sq.ft.` : ''
  ].filter(Boolean).join(' · ');

  return `<article class="card asset-card asset-card-deep ${property.isStarter ? 'is-starter' : ''}">
    <div class="card-top">
      <div class="asset-title">
        <span class="asset-icon">${iconSvg(property.icon || 'home')}</span>
        <div>
          <div class="badge-row">
            <span class="type-badge asset-type-badge">${escapeHtml(subtype)}</span>
            ${val.isLoanFree ? `<span class="equity-pill is-free">${iconSvg('check')} ${escapeHtml(t('assetLoanFree'))}</span>` : `<span class="equity-pill is-linked">${escapeHtml(t('assetLoanLinked'))}</span>`}
            ${starterBadge(property)}
          </div>
          <h2>${escapeHtml(itemDisplayName(property))}</h2>
          ${metaParts ? `<p class="asset-meta-line">${iconSvg('mapPin')} <span>${escapeHtml(metaParts)}</span></p>` : (property.noteKey ? `<p>${escapeHtml(t(property.noteKey))}</p>` : (property.note ? `<p>${escapeHtml(property.note)}</p>` : ''))}
        </div>
      </div>
      ${itemActionButtons('properties', property.id, 'edit-property')}
    </div>

    <div class="valuation-grid">
      <div class="valuation-stat">
        <span>${escapeHtml(t(val.hasManualOverride ? 'assetManualValueLabel' : 'assetEstValueLabel'))}</span>
        <strong class="money">${formatINR(val.currentValue)}</strong>
        ${val.purchasePrice > 0 ? `<small class="${appTone}">${appSign}${val.appreciationPercent.toFixed(1)}% · ${escapeHtml(t('assetSinceYear', { year: val.purchaseYear }))}</small>` : `<small>${escapeHtml(t('assetTapReviewHint'))}</small>`}
        ${property.lastEstimatedAt ? `<small class="ai-est-stamp">${iconSvg('sparkles')} ${escapeHtml(t('assetLastEstimatedOn', { date: property.lastEstimatedAt }))}</small>` : ''}
      </div>
      <div class="valuation-stat">
        <span>${escapeHtml(t('assetNetEquityLabel'))}</span>
        <strong class="money ${val.netEquity < 0 ? 'is-negative' : 'is-positive'}">${formatINR(val.netEquity)}</strong>
        <small>${val.isLoanFree ? escapeHtml(t('assetNoLinkedDebt')) : `${escapeHtml(itemDisplayName(linkedLoan))}: ${formatINR(val.linkedLoanBalance)}`}</small>
      </div>
    </div>

    ${state.viewerRole === 'self' ? `
      <div class="asset-card-actions">
        <button class="button button-quiet compact-action" type="button" data-action="review-value" data-id="${escapeHtml(property.id)}">
          ${iconSvg('sliders')} ${escapeHtml(t('assetReviewValueBtn'))}
        </button>
      </div>
    ` : ''}
    ${accessFooter('properties', property)}
  </article>`;
}

function renderVehicleCard(vehicle) {
  const val = calculateVehicleValuation(vehicle, new Date().getFullYear());
  const vtype = vehicleTypeLabel(vehicle.vehicleType);
  const depTone = val.depreciationPercent < 0 ? 'is-negative' : 'is-positive';
  const depSign = val.depreciationPercent > 0 ? '+' : '';

  return `<article class="card asset-card asset-card-deep ${vehicle.isStarter ? 'is-starter' : ''}">
    <div class="card-top">
      <div class="asset-title">
        <span class="asset-icon">${iconSvg('vehicle')}</span>
        <div>
          <div class="badge-row">
            <span class="type-badge asset-type-badge">${escapeHtml(vtype)}</span>
            ${starterBadge(vehicle)}
          </div>
          <h2>${escapeHtml(itemDisplayName(vehicle))}</h2>
          <p class="asset-meta-line">${escapeHtml(vehicle.modelName || (vehicle.noteKey ? t(vehicle.noteKey) : vehicle.note || ''))}</p>
        </div>
      </div>
      ${itemActionButtons('properties', vehicle.id, 'edit-property')}
    </div>

    <div class="valuation-grid">
      <div class="valuation-stat">
        <span>${escapeHtml(t(val.hasManualOverride ? 'assetManualValueLabel' : 'assetResaleEstLabel'))}</span>
        <strong class="money">${formatINR(val.currentValue)}</strong>
        ${val.purchasePrice > 0 ? `<small class="${depTone}">${depSign}${val.depreciationPercent.toFixed(1)}% · ${escapeHtml(t('assetSinceYear', { year: val.purchaseYear }))}</small>` : `<small>${escapeHtml(t('assetTapReviewHint'))}</small>`}
        ${vehicle.lastEstimatedAt ? `<small class="ai-est-stamp">${iconSvg('sparkles')} ${escapeHtml(t('assetLastEstimatedOn', { date: vehicle.lastEstimatedAt }))}</small>` : ''}
      </div>
      <div class="valuation-stat">
        <span>${escapeHtml(t('assetPurchasePriceLabel'))}</span>
        <strong class="money">${formatINR(val.purchasePrice || vehicle.value || 0)}</strong>
        <small>${val.yearsOwned > 0 ? escapeHtml(t('assetAgeYears', { years: val.yearsOwned })) : escapeHtml(t('assetNewThisYear'))}</small>
      </div>
    </div>

    ${state.viewerRole === 'self' ? `
      <div class="asset-card-actions">
        <button class="button button-quiet compact-action" type="button" data-action="review-value" data-id="${escapeHtml(vehicle.id)}">
          ${iconSvg('sliders')} ${escapeHtml(t('assetReviewValueBtn'))}
        </button>
      </div>
    ` : ''}
    ${accessFooter('properties', vehicle)}
  </article>`;
}

function renderAssets(context = {}) {
  const totals = getTotals();
  const properties = totals.properties;
  const lent = totals.incomes.filter(income => income.type === 'lending');
  const add = `<button class="button button-primary" type="button" data-action="add-property">＋ ${escapeHtml(t('addProperty'))}</button>`;
  return `${heading('navAssets', 'assetTitle', 'assetIntro', add)}
    ${helperTipHtml('assets', 'tipAssets', context)}
    <section class="bill-summary assets-summary-row">
      ${amountCard('propertyTotal', totals.combinedAssets, `${t('principalLent')}: ${formatINR(totals.principalLent)}`)}
      ${amountCard('totalDebt', totals.totalDebt, '', totals.totalDebt > 0 ? 'metric-negative' : '')}
      ${amountCard('netWorth', totals.netWorth, t('netWorthSub', { assets: formatINR(totals.combinedAssets), debt: formatINR(totals.totalDebt) }), totals.netWorth < 0 ? 'metric-negative' : 'metric-green')}
    </section>
    <section class="card-grid asset-grid">
      ${properties.map(property => {
        if (property.assetType === 'real_estate') return renderPropertyCard(property, state.loans);
        if (property.assetType === 'vehicle') return renderVehicleCard(property);
        return `<article class="card asset-card ${property.isStarter ? 'is-starter' : ''}">
          <div class="card-top">
            <div class="asset-title">
              <span class="asset-icon">${iconSvg(property.icon)}</span>
              <div>
                <div class="badge-row">
                  <span class="type-badge asset-type-badge">${escapeHtml(assetTypeLabel(property.assetType))}</span>
                  ${starterBadge(property)}
                </div>
                <h2>${escapeHtml(itemDisplayName(property))}</h2>
                <p>${escapeHtml(property.noteKey ? t(property.noteKey) : property.note || '')}</p>
              </div>
            </div>
            ${itemActionButtons('properties', property.id, 'edit-property')}
          </div>
          ${moneyStepper({ collection: 'properties', id: property.id, field: 'value', label: 'propertyValue', value: property.value, step: 10000 })}
          ${accessFooter('properties', property)}
        </article>`;
      }).join('')}
      ${lent.map(income => `<article class="card lent-card"><div class="card-top"><div><span class="type-badge">${escapeHtml(t('lentAsset'))}</span><h2>${escapeHtml(itemDisplayName(income))}</h2></div><button class="text-button" type="button" data-page="incomes">${escapeHtml(t('navIncome'))} →</button></div><div class="lent-stats"><div><span>${escapeHtml(t('principalGiven'))}</span><strong class="money">${formatINR(income.principal)}</strong></div><div><span>${escapeHtml(t('monthlyReturn'))}</span><strong class="money">+${formatINR(monthlyIncome(income))}</strong></div></div>${accessFooter('incomes', income)}</article>`).join('')}
      ${properties.length || lent.length ? '' : emptyState()}
    </section>`;
}

export function renderScheduleRowsHtml(schedule = []) {
  if (!schedule.length) {
    return `<tr><td colspan="4" class="schedule-empty">${escapeHtml(t('loanComplete'))}</td></tr>`;
  }
  return schedule.map(row => `
    <tr>
      <td>${row.year}</td>
      <td class="money">${formatINR(row.principalPaid)}</td>
      <td class="money">${formatINR(row.interestPaid)}</td>
      <td class="money">${formatINR(row.closingBalance)}</td>
    </tr>
  `).join('');
}

export function renderSimulatorResultsHtml(simResult, loan) {
  const isRecast = simResult.mode === 'reduce_emi' && loan.loanType === 'reducing';
  const locale = state.language || 'en';
  const payoffDate = simResult.simulated.neverPaysOff
    ? t('emiTooLow')
    : formatPayoffDate(simResult.simulated.months, locale);
  const timeSavedText = simResult.monthsSaved > 0 ? formatDurationMonths(simResult.monthsSaved, t) : '—';

  if (isRecast) {
    const simInterestText = simResult.simulated.neverPaysOff ? '—' : formatINR(simResult.simulated.totalInterest);
    return `
      <div class="sim-metric">
        <span>${escapeHtml(t('prepayNewEmi'))}</span>
        <strong class="money is-positive">${formatINR(simResult.newMonthlyEmi)}</strong>
        <small>${escapeHtml(simResult.emiReduction > 0 ? t('prepayEmiDrop', { amount: formatINR(simResult.emiReduction) }) : '—')}</small>
      </div>
      <div class="sim-metric">
        <span>${escapeHtml(t('prepayNewPayoff'))}</span>
        <strong>${escapeHtml(payoffDate)}</strong>
        <small>${escapeHtml(formatDurationMonths(simResult.simulated.months, t))}</small>
      </div>
      <div class="sim-metric sim-metric-accent">
        <span>${escapeHtml(t('prepayInterestSaved'))}</span>
        <strong class="money is-positive">${simResult.simulated.neverPaysOff ? '—' : formatINR(simResult.interestSaved)}</strong>
        <small>${escapeHtml(t('futureInterestLabel'))}: ${simInterestText}</small>
      </div>
    `;
  }

  const simInterestText = simResult.simulated.neverPaysOff ? '—' : formatINR(simResult.simulated.totalInterest);
  return `
    <div class="sim-metric">
      <span>${escapeHtml(t('prepayMonthsSaved'))}</span>
      <strong class="is-positive">${escapeHtml(timeSavedText)}</strong>
      <small>${escapeHtml(simResult.simulated.neverPaysOff ? t('emiTooLow') : formatDurationMonths(simResult.simulated.months, t))}</small>
    </div>
    <div class="sim-metric">
      <span>${escapeHtml(t('prepayNewPayoff'))}</span>
      <strong>${escapeHtml(payoffDate)}</strong>
      <small>${escapeHtml(t('payoffShort'))}</small>
    </div>
    <div class="sim-metric sim-metric-accent">
      <span>${escapeHtml(t('prepayInterestSaved'))}</span>
      <strong class="money is-positive">${simResult.simulated.neverPaysOff ? '—' : formatINR(simResult.interestSaved)}</strong>
      <small>${escapeHtml(t('futureInterestLabel'))}: ${simInterestText}</small>
    </div>
  `;
}

function renderLoans(simStateMap, context = {}) {
  const totals = getTotals();
  const loans = totals.loans;
  const timelineItems = state.shortLoans.filter(canViewerSee).slice().sort((a, b) => {
    const settledOrder = Number(Boolean(a.settledAt)) - Number(Boolean(b.settledAt));
    return settledOrder || String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
  });
  const add = `<button class="button button-primary" type="button" data-action="add-loan">＋ ${escapeHtml(t('addLoan'))}</button>`;

  const loanCards = loans.length ? loans.map(rawLoan => {
    const loan = normalizeLoan(rawLoan);
    const simState = simStateMap?.get(String(loan.id)) || { extraMonthly: 0, mode: 'tenure' };
    const effectiveMode = loan.loanType === 'reducing' ? simState.mode : 'tenure';
    const simResult = simulatePrepayment(loan, { extraMonthly: simState.extraMonthly, mode: effectiveMode });
    const baseSim = simResult.baseline;
    const paidOffAmount = Math.max(0, loan.originalPrincipal - loan.outstandingBalance);
    const percent = loan.originalPrincipal > 0 ? Math.min(100, Math.round((paidOffAmount / loan.originalPrincipal) * 100)) : 0;
    const maxSlider = Math.max(50000, Math.ceil((loan.monthlyEmi * 2 || 20000) / 5000) * 5000);
    const remainingText = baseSim.neverPaysOff
      ? t('emiTooLow')
      : baseSim.months <= 0
        ? t('loanComplete')
        : `${formatDurationMonths(baseSim.months, t)} · ${t('payoffShort')}: ${formatPayoffDate(baseSim.months, state.language || 'en')}`;

    const simNote = loan.loanType === 'interest_only'
      ? t('prepayBulletNote')
      : loan.loanType === 'flat'
        ? t('prepayFlatNote')
        : effectiveMode === 'reduce_emi' && simState.extraMonthly > 0
          ? t('prepayRecastBasis', { lump: formatINR(simResult.lumpSumEquivalent) })
          : '';

    const isEmiPaidThisMonth = totals.paidEmiIds?.has(String(loan.id));
    const isLoanSettled = loan.originalPrincipal > 0 && loan.outstandingBalance <= 0;
    return `<article class="card loan-card ${loan.isStarter ? 'is-starter' : ''}" data-loan-card="${escapeHtml(loan.id)}">
      <div class="loan-head">
        <span class="loan-sticker">${iconSvg(loan.icon)}</span>
        <div class="loan-heading">
          <div class="loan-badges">
            <span class="type-badge">${escapeHtml(loanTypeLabel(loan.loanType))}</span>
            ${loan.lender ? `<span class="lender-chip">${escapeHtml(loan.lender)}</span>` : ''}
            ${isEmiPaidThisMonth ? `<span class="paid-pill is-paid">${iconSvg('check')} ${escapeHtml(t('paidThisMonth'))}</span>` : ''}
            ${starterBadge(loan)}
          </div>
          <h2>${escapeHtml(itemDisplayName(loan))}</h2>
          ${reminderStatusBadgesHtml('loans', loan)}
        </div>
        ${itemActionButtons('loans', loan.id, 'edit-loan')}
      </div>

      <div class="loan-stats-grid">
        <div class="loan-stat">
          <span>${escapeHtml(t('remainingBalance'))}</span>
          <strong class="money">${formatINR(loan.outstandingBalance)}</strong>
          <small>${escapeHtml(t('originalPrincipal'))}: ${formatINR(loan.originalPrincipal)}</small>
        </div>
        <div class="loan-stat">
          <span>${escapeHtml(t('loanSummary'))}</span>
          <strong class="money">${formatINR(loan.monthlyEmi)}</strong>
          <small>${escapeHtml(compoundingLabel(loan.compounding))}</small>
        </div>
        <div class="loan-stat">
          <span>${escapeHtml(t('interestRateLabel'))}</span>
          <strong class="money">${loan.annualRate.toFixed(2)}% ${escapeHtml(t('perAnnumShort'))}</strong>
          ${loan.loanType === 'flat' ? `<small class="apr-note">${escapeHtml(t('effectiveAprNote', { rate: baseSim.effectiveApr.toFixed(1) }))}</small>` : `<small>${percent}% ${escapeHtml(t('paidOff'))}</small>`}
        </div>
        <div class="loan-stat">
          <span>${escapeHtml(t('futureInterestLabel'))}</span>
          <strong class="money ${!baseSim.neverPaysOff && baseSim.totalInterest > 0 ? 'is-negative' : ''}">${baseSim.neverPaysOff ? '—' : formatINR(baseSim.totalInterest)}</strong>
          <small>${escapeHtml(remainingText)}</small>
        </div>
      </div>

      <progress class="progress-track" value="${percent}" max="100" aria-label="${escapeHtml(t('percentPaid', { percent }))}"></progress>

      ${recordReminderActionsHtml('loans', loan, { isSettled: isLoanSettled })}
      ${paymentHistoryHtml('loans', loan)}

      <div class="loan-actions">
        <button class="button button-quiet" type="button" data-action="toggle-loan" data-id="${escapeHtml(loan.id)}">
          ${iconSvg('sliders')} ${escapeHtml(t(loan.open ? 'hideLoanDetails' : 'showLoanDetails'))} ${loan.open ? '⌃' : '⌄'}
        </button>
        ${accessFooter('loans', loan)}
      </div>

      ${loan.open ? `
        <div class="loan-details">
          ${loan.notes ? `<p class="loan-notes">${escapeHtml(loan.notes)}</p>` : ''}

          <div class="loan-drawer-actions">
            ${state.viewerRole === 'self' ? `
              <button class="button button-primary compact-action" type="button" data-action="emi-paid" data-id="${escapeHtml(loan.id)}">${escapeHtml(t('addEmiPaid'))} (${formatINR(loan.monthlyEmi)})</button>
              <button class="button button-quiet compact-action" type="button" data-action="part-payment" data-id="${escapeHtml(loan.id)}">${escapeHtml(t('partPaymentBtn'))}</button>
              <button class="button button-quiet compact-action" type="button" data-action="edit-loan" data-id="${escapeHtml(loan.id)}">${iconSvg('edit')} ${escapeHtml(t('editLoan'))}</button>
            ` : ''}
          </div>

          <section class="sim-panel" aria-label="${escapeHtml(t('prepayTitle'))}">
            <div class="sim-head">
              <div>
                <p class="eyebrow">${escapeHtml(t('prepayTitle'))}</p>
                <h3>${escapeHtml(t('prepaySliderLabel'))}: <span class="money is-positive" data-sim-readout="${escapeHtml(loan.id)}">+${formatINR(simState.extraMonthly)}${escapeHtml(t('perMonthShort'))}</span></h3>
              </div>
              ${loan.loanType === 'reducing' ? `
                <div class="segmented" role="group" aria-label="${escapeHtml(t('prepayTitle'))}">
                  <button class="segment ${effectiveMode === 'tenure' ? 'is-selected' : ''}" type="button" data-action="sim-mode" data-id="${escapeHtml(loan.id)}" data-mode="tenure">${escapeHtml(t('prepayModeTenure'))}</button>
                  <button class="segment ${effectiveMode === 'reduce_emi' ? 'is-selected' : ''}" type="button" data-action="sim-mode" data-id="${escapeHtml(loan.id)}" data-mode="reduce_emi">${escapeHtml(t('prepayModeEmi'))}</button>
                </div>
              ` : ''}
            </div>

            <input class="sim-range" type="range" min="0" max="${maxSlider}" step="500" value="${Math.min(simState.extraMonthly, maxSlider)}" data-sim-slider="${escapeHtml(loan.id)}" aria-label="${escapeHtml(t('prepaySliderLabel'))}" />

            <div class="sim-results-grid" data-sim-results="${escapeHtml(loan.id)}">
              ${renderSimulatorResultsHtml(simResult, loan)}
            </div>
            <p class="muted sim-note" data-sim-note="${escapeHtml(loan.id)}" ${simNote ? '' : 'hidden'}>${escapeHtml(simNote)}</p>
          </section>

          <details class="other-bills schedule-accordion">
            <summary>${escapeHtml(t('scheduleToggle'))}</summary>
            <div class="schedule-scroll">
              <table class="schedule-table">
                <thead>
                  <tr>
                    <th>${escapeHtml(t('scheduleYear'))}</th>
                    <th>${escapeHtml(t('schedulePrincipal'))}</th>
                    <th>${escapeHtml(t('scheduleInterest'))}</th>
                    <th>${escapeHtml(t('scheduleClosing'))}</th>
                  </tr>
                </thead>
                <tbody data-sim-schedule="${escapeHtml(loan.id)}">
                  ${renderScheduleRowsHtml(simResult.simulated.schedule)}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      ` : ''}
    </article>`;
  }).join('') : emptyState();

  const shortLoanCards = timelineItems.length ? timelineItems.map(item => {
    const due = new Date(`${item.dueDate}T00:00:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dueStatus = item.settledAt ? 'timeline-settled' : due.getTime() < today.getTime() ? 'timeline-overdue' : due.getTime() === today.getTime() ? 'timeline-today' : '';
    const statusText = item.settledAt ? t('timelineSettled') : dueStatus === 'timeline-overdue' ? t('timelineOverdue') : dueStatus === 'timeline-today' ? t('timelineDueToday') : '';
    const dateLabel = Number.isNaN(due.getTime()) ? item.dueDate : new Intl.DateTimeFormat(`${state.language || 'en'}-IN`, { day: 'numeric', month: 'short', year: 'numeric' }).format(due);
    const isGiven = item.direction === 'given';
    const paidTotal = getShortLoanPaidTotal(item);
    const remaining = getShortLoanRemaining(item);
    const statusBadge = statusText ? `<span class="timeline-status ${dueStatus}">${escapeHtml(statusText)}</span>` : '';
    const notes = item.notes ? `<p>${escapeHtml(item.notes)}</p>` : '';
    const partialLine = paidTotal > 0 && !item.settledAt
      ? `<small class="timeline-remaining">${escapeHtml(t('remainingAfterPayments', { amount: formatINR(remaining), paid: formatINR(paidTotal) }))}</small>`
      : '';
    const remindButton = !item.settledAt && state.viewerRole === 'self'
      ? `<button class="button button-quiet compact-action" type="button" data-action="open-reminder" data-collection="shortLoans" data-id="${escapeHtml(item.id)}">${iconSvg('bell')} ${escapeHtml(t('remindBtn'))}</button>`
      : '';
    const payButton = !item.settledAt && state.viewerRole === 'self'
      ? `<button class="button button-primary compact-action" type="button" data-action="open-payment" data-collection="shortLoans" data-id="${escapeHtml(item.id)}">${iconSvg('checkCircle')} ${escapeHtml(t('recordPaymentBtn'))}</button>`
      : '';
    return `<article class="timeline-item ${item.settledAt ? 'is-settled' : ''}" data-short-loan-card="${escapeHtml(item.id)}">
      <span class="timeline-dot" aria-hidden="true"></span>
      <div class="timeline-copy">
        <div class="timeline-meta"><span class="timeline-kind ${isGiven ? 'kind-given' : 'kind-borrowed'}">${escapeHtml(t(isGiven ? 'timelineGiven' : 'timelineBorrowed'))}</span>${statusBadge}</div>
        <h3>${escapeHtml(item.personName)}</h3>${notes}<small class="timeline-date">${escapeHtml(t('timelineDueDate'))}: ${escapeHtml(dateLabel)}</small>${partialLine}
        ${reminderStatusBadgesHtml('shortLoans', item)}
        ${paymentHistoryHtml('shortLoans', item)}
      </div>
      <strong class="timeline-amount money ${isGiven ? 'amount-given' : 'amount-borrowed'}">${isGiven ? '+' : '−'}${formatINR(remaining > 0 ? remaining : item.amount)}</strong>
      <div class="timeline-actions">${remindButton}${payButton}<button class="icon-button icon-button-danger" type="button" data-action="delete-item" data-collection="shortLoans" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('delete'))}">${iconSvg('trash')}</button></div>
    </article>`;
  }).join('') : `<p class="muted timeline-empty">${escapeHtml(t('timelineEmpty'))}</p>`;

  return `${heading('navLoans', 'loanTitle', 'loanIntro', add)}
    ${dueRemindersBannerHtml(context)}
    ${helperTipHtml('loans', 'tipLoans', context)}
    <section class="bill-summary">
      ${amountCard('totalDebt', totals.totalDebt, '', totals.totalDebt > 0 ? 'metric-negative' : '')}
      ${amountCard('monthlyEmi', totals.monthlyEmi, `${t('foirLabel')}: ${totals.foir.valid ? `${totals.foir.percent.toFixed(1)}%` : t('foirNoIncome')}`)}
      ${amountCard('futureInterestLabel', totals.totalFutureInterest, '')}
    </section>
    <section class="loan-list">${loanCards}</section>
    <section class="section-block section-card timeline-section">
      <div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('navLoans'))}</p><h2>${escapeHtml(t('timelineTitle'))}</h2><p class="muted">${escapeHtml(t('timelineIntro'))}</p></div></div>
      <form class="timeline-form" data-form="short-loan">
        <label class="field-group"><span>${escapeHtml(t('timelinePerson'))}</span><input class="input" name="personName" required autocomplete="off" /></label>
        <label class="field-group"><span>${escapeHtml(t('timelineAmount'))}</span><input class="input" name="amount" type="number" min="1" step="1" inputmode="numeric" required placeholder="0" /></label>
        <label class="field-group"><span>${escapeHtml(t('timelineDirection'))}</span><select class="input" name="direction"><option value="given">${escapeHtml(t('timelineGiven'))}</option><option value="borrowed">${escapeHtml(t('timelineBorrowed'))}</option></select></label>
        <label class="field-group"><span>${escapeHtml(t('timelineDueDate'))}</span><input class="input" name="dueDate" type="date" required /></label>
        <label class="field-group timeline-notes"><span>${escapeHtml(t('timelineNotes'))}</span><input class="input" name="notes" maxlength="240" /></label>
        <button class="button button-primary timeline-add" type="submit">＋ ${escapeHtml(t('timelineAdd'))}</button>
      </form>
      <div class="timeline-list">${shortLoanCards}</div>
    </section>`;
}

function renderBillsFixedTab(totals) {
  const buckets = totals.buckets;
  return `<section class="section-block">
    <div class="section-title-row">
      <div>
        <p class="eyebrow">${escapeHtml(t('fixedBills'))}</p>
        <h2>${escapeHtml(t('householdExpensesTitle'))}</h2>
      </div>
      ${state.viewerRole === 'self' ? `<button class="button button-primary compact-action" type="button" data-action="add-bill">＋ ${escapeHtml(t('addBill'))}</button>` : ''}
    </div>
    <div class="card-grid bill-grid household-branches">
      ${buckets.length ? buckets.map(bucket => {
        const isPaid = totals.paidBillIds.has(String(bucket.id));
        const budgetAmt = Math.max(0, Number(bucket.amount) || 0);
        const catSpent = Math.max(0, Number(totals.categoryTotals[String(bucket.id)]) || 0);
        const pct = budgetAmt > 0 ? Math.min(100, Math.round((catSpent / budgetAmt) * 100)) : 0;
        const overBudget = budgetAmt > 0 && catSpent > budgetAmt;
        return `<article class="card bill-card ${isPaid ? 'is-paid-card' : ''}">
          <div class="bill-title">
            <span class="bill-icon">${iconSvg(bucket.icon)}</span>
            <div class="bill-heading-copy">
              <div class="badge-row">
                <span class="paid-pill ${isPaid ? 'is-paid' : 'is-unpaid'}">${escapeHtml(t(isPaid ? 'statusPaid' : 'statusUnpaid'))}</span>
              </div>
              <h3>${escapeHtml(itemDisplayName(bucket))}</h3>
            </div>
            ${itemActionButtons('buckets', bucket.id, 'edit-bill')}
          </div>
          ${bucket.notes ? `<p class="card-subtitle bill-note">${escapeHtml(bucket.notes)}</p>` : ''}
          ${moneyStepper({ collection: 'buckets', id: bucket.id, field: 'amount', label: 'amount', value: bucket.amount, step: 200 })}
          ${budgetAmt > 0 ? `
            <div class="category-budget-box">
              <div class="category-budget-head">
                <span>${escapeHtml(t('dailySpentLabel'))}: <strong class="money ${overBudget ? 'is-negative' : ''}">${formatINR(catSpent)}</strong></span>
                <small class="${overBudget ? 'is-negative' : 'muted'}">${pct}%</small>
              </div>
              <progress class="progress-track category-budget-bar ${overBudget ? 'is-over' : ''}" value="${pct}" max="100" aria-label="${escapeHtml(t('dailySpentLabel'))}"></progress>
            </div>
          ` : ''}
          ${state.viewerRole === 'self' ? `
            <div class="mark-paid-row">
              <button type="button" class="button ${isPaid ? 'button-quiet' : 'button-primary'} compact-action mark-paid-btn" data-action="toggle-bill-paid" data-id="${escapeHtml(bucket.id)}">
                ${isPaid ? `${iconSvg('undo')} ${escapeHtml(t('undoPaidBtn'))}` : `${iconSvg('checkCircle')} ${escapeHtml(t('markPaidBtn'))}`}
              </button>
            </div>
          ` : ''}
          ${bucket.householdKey === 'groceries' ? renderGroceryChecklist(bucket) : ''}
          ${accessFooter('buckets', bucket)}
        </article>`;
      }).join('') : emptyState()}
    </div>
  </section>`;
}

function renderRenewalPill(renewalDate) {
  const info = getRenewalStatus(renewalDate);
  if (info.status === 'none') return '';
  if (info.status === 'overdue') {
    return `<span class="renewal-pill is-overdue">${iconSvg('clock')} ${escapeHtml(t('renewalOverdueDays', { days: Math.abs(info.days) }))}</span>`;
  }
  if (info.status === 'today') {
    return `<span class="renewal-pill is-overdue">${iconSvg('clock')} ${escapeHtml(t('renewalDueToday'))}</span>`;
  }
  if (info.status === 'soon') {
    return `<span class="renewal-pill is-soon">${iconSvg('clock')} ${escapeHtml(t('renewalDueInDays', { days: info.days }))}</span>`;
  }
  return `<span class="renewal-pill is-upcoming">${iconSvg('calendar')} ${escapeHtml(t('renewalDueInDays', { days: info.days }))}</span>`;
}

function renderInsurancesTab(totals) {
  const policies = totals.insurances || [];
  const totalSumAssured = policies.reduce((sum, p) => sum + (Number(p.sumAssured) || 0), 0);
  const reserve = totals.monthlyInsuranceReserve;
  return `<section class="section-block">
    <div class="section-title-row">
      <div>
        <p class="eyebrow">${escapeHtml(t('tabInsurances'))}</p>
        <h2>${escapeHtml(t('insuranceTitle'))}</h2>
        <p class="muted">${escapeHtml(t('insuranceIntro'))}</p>
      </div>
      ${state.viewerRole === 'self' ? `<button class="button button-primary compact-action" type="button" data-action="add-insurance">＋ ${escapeHtml(t('addInsurance'))}</button>` : ''}
    </div>

    <section class="bill-summary insurance-summary">
      <article class="metric-card"><span class="metric-label">${escapeHtml(t('insTotalPolicies'))}</span><strong class="money metric-value">${policies.length}</strong></article>
      <article class="metric-card"><span class="metric-label">${escapeHtml(t('insTotalCover'))}</span><strong class="money metric-value">${formatINR(totalSumAssured)}</strong></article>
      <article class="metric-card metric-green"><span class="metric-label">${escapeHtml(t('insMonthlyReserve'))}</span><strong class="money metric-value">${formatINR(reserve)}</strong><small class="metric-note">${escapeHtml(t('insPaidThisMonth', { amount: formatINR(totals.paidInsurancesTotal) }))}</small></article>
    </section>

    <div class="card-grid insurance-grid">
      ${policies.length ? policies.map(policy => {
        const isPaid = totals.paidInsuranceIds.has(String(policy.id));
        const monthlyRes = calculateInsuranceMonthlyReserve(policy);
        const typeIcon = policy.policyType === 'health' ? 'medical' : policy.policyType === 'vehicle' ? 'vehicle' : policy.policyType === 'life' ? 'shield' : 'record';
        return `<article class="card insurance-card ${isPaid ? 'is-paid-card' : ''} ${policy.isStarter ? 'is-starter' : ''}">
          <div class="card-top">
            <div class="asset-title">
              <span class="bill-icon">${iconSvg(typeIcon)}</span>
              <div>
                <div class="badge-row">
                  <span class="type-badge">${escapeHtml(insuranceTypeLabel(policy.policyType))}</span>
                  <span class="paid-pill ${isPaid ? 'is-paid' : 'is-unpaid'}">${escapeHtml(t(isPaid ? 'statusPaid' : 'statusUnpaid'))}</span>
                  ${starterBadge(policy)}
                </div>
                <h3>${escapeHtml(itemDisplayName(policy))}</h3>
                ${policy.insurer ? `<p class="card-subtitle">${escapeHtml(policy.insurer)}</p>` : ''}
              </div>
            </div>
            ${itemActionButtons('insurances', policy.id, 'edit-insurance')}
          </div>

          <div class="insurance-meta-row">
            ${renderRenewalPill(policy.renewalDate)}
            ${policy.renewalDate ? `<small class="muted">${escapeHtml(t('insRenewalDate'))}: ${escapeHtml(policy.renewalDate)}</small>` : ''}
          </div>

          <div class="insurance-stats-grid">
            <div class="valuation-stat">
              <span>${escapeHtml(t('insSumAssured'))}</span>
              <strong class="money">${formatINR(policy.sumAssured)}</strong>
            </div>
            <div class="valuation-stat">
              <span>${escapeHtml(t('insPremiumLabel'))}</span>
              <strong class="money">${formatINR(policy.premiumAmount)}</strong>
              <small>${escapeHtml(billingCycleLabel(policy.billingCycle))}</small>
            </div>
            <div class="valuation-stat">
              <span>${escapeHtml(t('insMonthlyReserve'))}</span>
              <strong class="money is-positive">${formatINR(monthlyRes)}</strong>
              <small>${escapeHtml(t('perMonthShort'))}</small>
            </div>
          </div>

          ${policy.notes ? `<p class="card-subtitle bill-note">${escapeHtml(policy.notes)}</p>` : ''}

          ${state.viewerRole === 'self' ? `
            <div class="mark-paid-row">
              <button type="button" class="button ${isPaid ? 'button-quiet' : 'button-primary'} compact-action mark-paid-btn" data-action="toggle-insurance-paid" data-id="${escapeHtml(policy.id)}">
                ${isPaid ? `${iconSvg('undo')} ${escapeHtml(t('undoPaidBtn'))}` : `${iconSvg('checkCircle')} ${escapeHtml(t('markReservePaidBtn'))} (${formatINR(monthlyRes)})`}
              </button>
            </div>
          ` : ''}
          ${accessFooter('insurances', policy)}
        </article>`;
      }).join('') : emptyState()}
    </div>
  </section>`;
}

function renderDailyExpensesTab(totals) {
  const expenses = totals.dailyExpenses || [];
  const todayIso = new Date().toISOString().slice(0, 10);
  const bucketOptions = totals.buckets.map(b => `<option value="${escapeHtml(b.id)}">${escapeHtml(itemDisplayName(b))}</option>`).join('');
  const bucketMap = new Map(totals.buckets.map(b => [String(b.id), itemDisplayName(b)]));

  return `<section class="section-block section-card">
    <div class="section-title-row">
      <div>
        <p class="eyebrow">${escapeHtml(t('smallExpenses'))} · ${escapeHtml(formatMonthLabel(totals.monthKey, state.language || 'en'))}</p>
        <h2>${escapeHtml(t('smallExpenses'))}</h2>
        <p class="muted">${escapeHtml(t('smallExpensesHelp'))}</p>
      </div>
      <strong class="money preview-amount">${formatINR(totals.dailyExpensesTotal)}</strong>
    </div>
    ${state.viewerRole === 'self' ? `
      <form class="quick-add expense-quick-add" data-form="small-expense">
        <label class="field-group"><span>${escapeHtml(t('expenseName'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('expenseName'))}" /></label>
        <label class="field-group"><span>${escapeHtml(t('expenseAmount'))}</span><input class="input money-input" name="amount" type="number" min="1" step="1" inputmode="numeric" required placeholder="0" /></label>
        <label class="field-group"><span>${escapeHtml(t('expenseCategory'))}</span><select class="input" name="categoryId"><option value="">${escapeHtml(t('expenseCategoryOther'))}</option>${bucketOptions}</select></label>
        <label class="field-group"><span>${escapeHtml(t('expenseDate'))}</span><input class="input" name="date" type="date" value="${escapeHtml(todayIso)}" required /></label>
        <button class="button button-primary expense-add-btn" type="submit">＋ ${escapeHtml(t('addExpense'))}</button>
      </form>
    ` : ''}
    <div class="expense-list">
      ${expenses.length ? expenses.map(expense => {
        const catLabel = expense.categoryId ? (bucketMap.get(String(expense.categoryId)) || t('expenseCategoryOther')) : t('expenseCategoryOther');
        const label = expense.nameKey ? t(expense.nameKey) : (expense.title || expense.name || '');
        return `<article class="expense-tx-row">
          <span class="receipt-icon">${iconSvg('record')}</span>
          <div class="expense-tx-copy">
            <strong>${escapeHtml(label)}</strong>
            <div class="badge-row">
              <span class="category-chip">${escapeHtml(catLabel)}</span>
              ${expense.date ? `<small class="muted">${escapeHtml(expense.date)}</small>` : ''}
            </div>
          </div>
          <strong class="money expense-tx-amount">−${formatINR(expense.amount)}</strong>
          ${state.viewerRole === 'self' ? itemActionButtons('transactions', expense.id, 'edit-expense') : ''}
        </article>`;
      }).join('') : emptyState()}
    </div>
  </section>`;
}

function renderMonthlyHistoryTab(totals) {
  const activeMonthLabel = formatMonthLabel(totals.monthKey, state.language || 'en');
  const bucketMap = new Map(totals.buckets.map(b => [String(b.id), itemDisplayName(b)]));
  const categoryBreakdown = Object.entries(totals.categoryTotals || {})
    .map(([catId, amount]) => ({
      label: catId === 'uncategorized' ? t('expenseCategoryOther') : (bucketMap.get(catId) || t('expenseCategoryOther')),
      amount
    }))
    .sort((a, b) => b.amount - a.amount);

  const archived = (state.monthlyHistory || []).filter(canViewerSee);

  return `<section class="section-block">
    ${monthCloseReminderHtml()}
    <article class="section-card live-month-card">
      <div class="section-title-row">
        <div>
          <div class="badge-row">
            <span class="equity-pill is-free">${escapeHtml(t('historyLiveBadge'))}</span>
          </div>
          <h2>${escapeHtml(activeMonthLabel)}</h2>
          <p class="muted">${escapeHtml(t('historyLiveSub'))}</p>
        </div>
        <button class="button button-primary compact-action nowrap-action" type="button" data-action="open-monthly-report" data-month-key="${escapeHtml(totals.monthKey)}">
          ${iconSvg('share')} ${escapeHtml(t('closeAndShareBtn'))}
        </button>
      </div>

      <div class="history-live-grid">
        <div class="profile-stat-box">
          <span>${escapeHtml(t('monthlyInflow'))}</span>
          <strong class="money is-positive">${formatINR(totals.monthlyInflow)}</strong>
        </div>
        <div class="profile-stat-box">
          <span>${escapeHtml(t('historyEmisPaid'))}</span>
          <strong class="money">${formatINR(totals.paidEmisTotal)}</strong>
          <small>${escapeHtml(t('historyScheduledSub', { amount: formatINR(totals.monthlyEmi) }))}</small>
        </div>
        <div class="profile-stat-box">
          <span>${escapeHtml(t('historyBillsPaid'))}</span>
          <strong class="money">${formatINR(totals.paidBillsTotal)}</strong>
          <small>${escapeHtml(t('historyBudgetSub', { amount: formatINR(totals.fixedBills) }))}</small>
        </div>
        <div class="profile-stat-box">
          <span>${escapeHtml(t('historyInsurancesPaid'))}</span>
          <strong class="money">${formatINR(totals.paidInsurancesTotal)}</strong>
          <small>${escapeHtml(t('historyReserveSub', { amount: formatINR(totals.monthlyInsuranceReserve) }))}</small>
        </div>
        <div class="profile-stat-box">
          <span>${escapeHtml(t('smallExpenses'))}</span>
          <strong class="money">${formatINR(totals.dailyExpensesTotal)}</strong>
        </div>
        <div class="profile-stat-box">
          <span>${escapeHtml(t('netSaved'))}</span>
          <strong class="money ${totals.netSaved < 0 ? 'is-negative' : 'is-positive'}">${formatINR(totals.netSaved)}</strong>
          <small>${totals.savingsRate.toFixed(1)}%</small>
        </div>
      </div>

      ${categoryBreakdown.length ? `
        <div class="history-cat-row">
          <span class="muted">${escapeHtml(t('historyDailyBreakdown'))}:</span>
          ${categoryBreakdown.map(c => `<span class="category-chip">${escapeHtml(c.label)}: <strong class="money">${formatINR(c.amount)}</strong></span>`).join('')}
        </div>
      ` : ''}
    </article>

    <div class="section-card archived-history-section">
      <div class="section-title-row">
        <div>
          <p class="eyebrow">${escapeHtml(t('monthlyHistory'))}</p>
          <h2>${escapeHtml(t('historyArchivedTitle'))}</h2>
        </div>
      </div>
      <div class="history-grid">
        ${archived.length ? archived.map(item => {
          const monthTitle = item.monthKey ? formatMonthLabel(item.monthKey, state.language || 'en') : item.month;
          const totalOut = item.totalOutflow ?? ((Number(item.emisPaid) || 0) + (Number(item.billsPaid) || 0) + (Number(item.insurancesPaid) || 0) + (Number(item.dailyExpenses) || 0));
          return `<article class="history-card">
            <div class="history-heading">
              <h3>${escapeHtml(monthTitle)}</h3>
              <div class="card-icon-actions">
                ${item.monthKey ? `<button class="button button-quiet compact-action" type="button" data-action="open-monthly-report" data-month-key="${escapeHtml(item.monthKey)}" data-archived="1">${iconSvg('share')} ${escapeHtml(t('reportShareShort'))}</button>` : ''}
                ${state.viewerRole === 'self' ? `<button class="icon-button icon-button-danger" type="button" data-action="delete-item" data-collection="monthlyHistory" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('delete'))}">${iconSvg('trash')}</button>` : ''}
              </div>
            </div>
            <div class="history-values">
              ${item.income !== undefined ? `<span>${escapeHtml(t('monthlyInflow'))}<b class="money is-positive">${formatINR(item.income)}</b></span>` : ''}
              ${item.emisPaid !== undefined ? `<span>${escapeHtml(t('historyEmisPaid'))}<b class="money">${formatINR(item.emisPaid)}</b></span>` : ''}
              ${item.billsPaid !== undefined ? `<span>${escapeHtml(t('historyBillsPaid'))}<b class="money">${formatINR(item.billsPaid)}</b></span>` : ''}
              ${item.insurancesPaid !== undefined ? `<span>${escapeHtml(t('historyInsurancesPaid'))}<b class="money">${formatINR(item.insurancesPaid)}</b></span>` : ''}
              ${item.dailyExpenses !== undefined ? `<span>${escapeHtml(t('smallExpenses'))}<b class="money">${formatINR(item.dailyExpenses)}</b></span>` : ''}
              ${item.tenantRentPlusLight !== undefined && item.income === undefined ? `<span>${escapeHtml(t('tenantRentLight'))}<b class="money">${formatINR(item.tenantRentPlusLight)}</b></span>` : ''}
              ${item.homeLightBill !== undefined && item.billsPaid === undefined ? `<span>${escapeHtml(t('homeLightBill'))}<b class="money">${formatINR(item.homeLightBill)}</b></span>` : ''}
              ${item.homeGasBill !== undefined && item.billsPaid === undefined ? `<span>${escapeHtml(t('homeGasBill'))}<b class="money">${formatINR(item.homeGasBill)}</b></span>` : ''}
              ${totalOut > 0 && item.income !== undefined ? `<span>${escapeHtml(t('reportTotalOutflow'))}<b class="money">${formatINR(totalOut)}</b></span>` : ''}
              <span>${escapeHtml(t('netSaved'))}<b class="money ${Number(item.netSaved) < 0 ? 'is-negative' : 'is-positive'}">${formatINR(item.netSaved)}</b></span>
              ${item.netWorth !== undefined ? `<span>${escapeHtml(t('netWorth'))}<b class="money">${formatINR(item.netWorth)}</b></span>` : ''}
            </div>
          </article>`;
        }).join('') : `<p class="muted">${escapeHtml(t('noHistory'))}</p>`}
      </div>
    </div>
  </section>`;
}

function renderBills(context = {}) {
  const totals = getTotals();
  const activeTab = ['fixed', 'insurances', 'expenses', 'history'].includes(context.billsTab)
    ? context.billsTab
    : 'fixed';

  const tabs = [
    ['fixed', 'tabFixedBills', 'bills'],
    ['insurances', 'tabInsurances', 'shield'],
    ['expenses', 'tabDailyExpenses', 'record'],
    ['history', 'tabMonthlyHistory', 'calendar']
  ];

  const tabContent = activeTab === 'insurances'
    ? renderInsurancesTab(totals)
    : activeTab === 'expenses'
      ? renderDailyExpensesTab(totals)
      : activeTab === 'history'
        ? renderMonthlyHistoryTab(totals)
        : renderBillsFixedTab(totals);

  return `${heading('navBills', 'billsTitle', 'billsIntro', '')}
    ${helperTipHtml('bills', 'tipBills', context)}
    <section class="bill-summary bill-summary-live">
      ${amountCard('monthlyInflow', totals.monthlyInflow)}
      ${amountCard('reportTotalOutflow', totals.actualOutflow, t('overviewOutflowSub', { outflow: formatINR(totals.actualOutflow), planned: formatINR(totals.plannedOutflow) }))}
      ${amountCard('insMonthlyReserve', totals.monthlyInsuranceReserve)}
      ${amountCard('netSaved', totals.netSaved, `${totals.savingsRate.toFixed(1)}%`, totals.netSaved < 0 ? 'metric-negative' : 'metric-green')}
    </section>

    <nav class="bills-subnav" role="tablist" aria-label="${escapeHtml(t('navBills'))}">
      ${tabs.map(([id, labelKey, icon]) => `
        <button type="button" role="tab" aria-selected="${activeTab === id}" class="bills-subtab ${activeTab === id ? 'is-active' : ''}" data-bills-tab="${id}">
          ${iconSvg(icon)} <span>${escapeHtml(t(labelKey))}</span>
        </button>
      `).join('')}
    </nav>

    <div class="bills-tabpanel" role="tabpanel">${tabContent}</div>`;
}

export function renderMonthlyReportHtml({ monthKey, summary, buckets = [], archivedEntry = null, isArchivedView = false }) {
  const monthLabel = formatMonthLabel(monthKey, state.language || 'en');
  const income = archivedEntry ? (Number(archivedEntry.income) || 0) : summary.monthlyInflow;
  const emisPaid = archivedEntry ? (Number(archivedEntry.emisPaid) || 0) : summary.paidEmisTotal;
  const billsPaid = archivedEntry ? (Number(archivedEntry.billsPaid) || 0) : summary.paidBillsTotal;
  const insurancesPaid = archivedEntry ? (Number(archivedEntry.insurancesPaid) || 0) : summary.paidInsurancesTotal;
  const dailyExpenses = archivedEntry ? (Number(archivedEntry.dailyExpenses) || 0) : summary.dailyExpensesTotal;
  const totalOutflow = archivedEntry ? (Number(archivedEntry.totalOutflow) || (emisPaid + billsPaid + insurancesPaid + dailyExpenses)) : summary.actualOutflow;
  const netSaved = archivedEntry ? (Number(archivedEntry.netSaved) || 0) : summary.netSaved;
  const netWorth = archivedEntry ? (Number(archivedEntry.netWorth) || 0) : summary.netWorth;

  const bucketMap = new Map(buckets.map(b => [String(b.id), itemDisplayName(b)]));
  const categories = archivedEntry && Array.isArray(archivedEntry.categories)
    ? archivedEntry.categories
    : Object.entries(summary.categoryTotals || {}).map(([catId, amount]) => ({
        label: catId === 'uncategorized' ? t('expenseCategoryOther') : (bucketMap.get(catId) || t('expenseCategoryOther')),
        amount
      })).sort((a, b) => b.amount - a.amount);

  return `<div class="dialog-body report-dialog-body">
    <div class="dialog-head no-print">
      <div>
        <p class="eyebrow">${escapeHtml(t('appName'))}</p>
        <h2>${escapeHtml(t('reportTitle', { month: monthLabel }))}</h2>
      </div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button>
    </div>

    <div class="statement-sheet" id="printableStatement">
      <div class="statement-brand-row">
        <div>
          <p class="eyebrow">${escapeHtml(t('appName'))}</p>
          <h3>${escapeHtml(t('reportTitle', { month: monthLabel }))}</h3>
          ${state.profile?.fullName ? `<small class="muted">${escapeHtml(state.profile.fullName)}${state.profile?.city ? ` · ${escapeHtml(state.profile.city)}` : ''}</small>` : ''}
        </div>
        <span class="equity-pill is-free">${escapeHtml(monthKey)}</span>
      </div>

      <div class="statement-rows">
        <div class="statement-row"><span>${escapeHtml(t('monthlyInflow'))}</span><strong class="money is-positive">+${formatINR(income)}</strong></div>
        <div class="statement-row"><span>${escapeHtml(t('historyEmisPaid'))}</span><strong class="money">−${formatINR(emisPaid)}</strong></div>
        <div class="statement-row"><span>${escapeHtml(t('historyBillsPaid'))}</span><strong class="money">−${formatINR(billsPaid)}</strong></div>
        <div class="statement-row"><span>${escapeHtml(t('historyInsurancesPaid'))}</span><strong class="money">−${formatINR(insurancesPaid)}</strong></div>
        <div class="statement-row"><span>${escapeHtml(t('smallExpenses'))}</span><strong class="money">−${formatINR(dailyExpenses)}</strong></div>
        <div class="statement-row statement-total"><span>${escapeHtml(t('reportTotalOutflow'))}</span><strong class="money">${formatINR(totalOutflow)}</strong></div>
        <div class="statement-row statement-highlight"><span>${escapeHtml(t('netSaved'))}</span><strong class="money ${netSaved < 0 ? 'is-negative' : 'is-positive'}">${formatINR(netSaved)}</strong></div>
        <div class="statement-row"><span>${escapeHtml(t('netWorth'))}</span><strong class="money">${formatINR(netWorth)}</strong></div>
      </div>

      ${categories.length ? `
        <div class="statement-categories">
          <h4>${escapeHtml(t('historyDailyBreakdown'))}</h4>
          ${categories.map(c => `<div class="statement-cat-item"><span>${escapeHtml(c.label)}</span><strong class="money">${formatINR(c.amount)}</strong></div>`).join('')}
        </div>
      ` : ''}
    </div>

    <div class="report-share-row no-print">
      <button type="button" class="button button-primary" data-action="share-monthly-report" data-month-key="${escapeHtml(monthKey)}">${iconSvg('share')} ${escapeHtml(t('reportShareBtn'))}</button>
      <button type="button" class="button button-quiet" data-action="copy-monthly-report" data-month-key="${escapeHtml(monthKey)}">${iconSvg('copy')} ${escapeHtml(t('reportCopyBtn'))}</button>
      <button type="button" class="button button-quiet" data-action="print-monthly-report">${iconSvg('printer')} ${escapeHtml(t('reportPrintBtn'))}</button>
    </div>

    ${!isArchivedView && state.viewerRole === 'self' ? `
      <form class="report-archive-form no-print" data-form="archive-month">
        <input type="hidden" name="monthKey" value="${escapeHtml(monthKey)}" />
        <label class="check-row compact-check-row">
          <span>${escapeHtml(t('reportClearExpensesOption'))}</span>
          <input type="checkbox" name="clearExpenses" id="clearExpensesCheckbox" />
        </label>
        <div class="dialog-actions">
          <button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button>
          <button class="button button-primary" type="submit">${iconSvg('check')} ${escapeHtml(t('reportArchiveBtn'))}</button>
        </div>
      </form>
    ` : `
      <div class="dialog-actions no-print">
        <button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('closeModal'))}</button>
      </div>
    `}
  </div>`;
}

function renderGroceryChecklist(bucket) {
  const items = Array.isArray(bucket.items) ? bucket.items : [];
  return `<div class="grocery-checklist"><div class="checklist-heading"><h4>${escapeHtml(t('groceryListTitle'))}</h4><span>${items.filter(item => item.checked).length}/${items.length}</span></div>
    <form class="grocery-add" data-form="grocery-item"><label class="field-group"><span>${escapeHtml(t('groceryItem'))}</span><input class="input" name="text" maxlength="100" required /></label><label class="field-group"><span>${escapeHtml(t('groceryOffer'))}</span><input class="input" name="offer" maxlength="80" /></label><button class="button button-quiet" type="submit">＋ ${escapeHtml(t('addGroceryItem'))}</button></form>
    <ul class="grocery-items">${items.map(item => `<li class="grocery-row"><label><input type="checkbox" data-action="toggle-grocery-item" data-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} /><span class="grocery-copy ${item.checked ? 'is-checked' : ''}">${escapeHtml(item.text)}</span></label>${item.offer ? `<small class="grocery-offer">${escapeHtml(item.offer)}</small>` : ''}<button class="icon-button" type="button" data-action="delete-grocery-item" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></li>`).join('') || `<li class="grocery-empty">${escapeHtml(t('groceryEmpty'))}</li>`}</ul>
  </div>`;
}

function pageBackBar() {
  return `<div class="page-back-row">
    <button type="button" class="page-back-btn" data-action="go-back" aria-label="${escapeHtml(t('backBtn'))}">
      ${iconSvg('arrowLeft')}
      <span>${escapeHtml(t('backBtn'))}</span>
    </button>
  </div>`;
}

function renderProfile() {
  const profile = normalizeProfile(state.profile);
  const totals = getTotals();
  const initials = getProfileInitials(profile);
  const displayName = profile.fullName || t('profileDefaultName');
  const roleParts = [profile.occupation, profile.organization].filter(Boolean);
  const roleLine = roleParts.join(' · ');
  const goalLabel = t(GOAL_LABEL_KEYS[profile.financialGoal] || 'goalWealthBuilding');

  const hasIncome = totals.monthlyInflow > 0;
  const savingsRate = hasIncome ? (totals.netSaved / totals.monthlyInflow) * 100 : 0;
  const targetPct = profile.savingsTargetPercent;
  const rateDiff = savingsRate - targetPct;
  const rateStatusClass = !hasIncome ? '' : rateDiff >= 0 ? 'is-positive' : 'is-negative';
  const rateNote = !hasIncome
    ? t('profileStatNoIncome')
    : rateDiff >= 0
      ? t('profileStatTargetMet', { diff: rateDiff.toFixed(1) })
      : t('profileStatTargetGap', { diff: Math.abs(rateDiff).toFixed(1) });
  const rateProgress = hasIncome ? Math.max(0, Math.min(100, Math.round(savingsRate))) : 0;

  const foir = totals.foir;
  const foirDisplay = !foir.valid ? t('foirNoIncome') : `${foir.percent.toFixed(1)}%`;
  const foirStatusText = foir.status === 'healthy' ? t('foirHealthy') : foir.status === 'moderate' ? t('foirModerate') : t('foirHigh');

  const goalOptions = FINANCIAL_GOALS.map(goal => `
    <option value="${escapeHtml(goal)}" ${profile.financialGoal === goal ? 'selected' : ''}>${escapeHtml(t(GOAL_LABEL_KEYS[goal] || 'goalWealthBuilding'))}</option>
  `).join('');

  const toneSwatches = AVATAR_TONES.map(tone => `
    <label class="avatar-tone-choice ${profile.avatarColor === tone ? 'is-selected' : ''}">
      <input type="radio" name="avatarColor" value="${escapeHtml(tone)}" ${profile.avatarColor === tone ? 'checked' : ''} />
      <span class="avatar-tone-dot avatar-tone-${escapeHtml(tone)}" aria-hidden="true"></span>
      <span>${escapeHtml(t(TONE_LABEL_KEYS[tone] || 'toneForest'))}</span>
    </label>
  `).join('');

  return `
    ${pageBackBar()}
    ${heading('navProfile', 'profileTitle', 'profileIntro', '')}
    <div class="profile-stack">
      <section class="profile-hero-card" aria-label="${escapeHtml(displayName)}">
        <div class="profile-identity">
          <div class="profile-avatar-lg avatar-tone-${escapeHtml(profile.avatarColor)}" aria-hidden="true">${escapeHtml(initials)}</div>
          <div class="profile-identity-copy">
            <h2>${escapeHtml(displayName)}</h2>
            ${roleLine ? `<p class="profile-meta-line">${escapeHtml(roleLine)}</p>` : ''}
            <div class="profile-badges-row">
              <span class="profile-goal-pill">${iconSvg('target')} ${escapeHtml(goalLabel)}</span>
              ${profile.city ? `<span class="profile-city-pill">${iconSvg('mapPin')} ${escapeHtml(profile.city)}</span>` : ''}
            </div>
          </div>
        </div>

        <div class="profile-stats-grid">
          <div class="profile-stat-box">
            <span>${escapeHtml(t('profileStatNetWorth'))}</span>
            <strong class="money ${totals.netWorth < 0 ? 'is-negative' : ''}">${formatINR(totals.netWorth)}</strong>
            <small>${escapeHtml(t('netWorthSub', { assets: formatINR(totals.combinedAssets), debt: formatINR(totals.totalDebt) }))}</small>
          </div>
          <div class="profile-stat-box">
            <span>${escapeHtml(t('profileStatSavingsRate'))}</span>
            <strong class="money ${rateStatusClass}">${hasIncome ? `${savingsRate.toFixed(1)}% / ${targetPct}%` : `— / ${targetPct}%`}</strong>
            <progress class="progress-track profile-savings-bar" value="${rateProgress}" max="100" aria-label="${escapeHtml(t('profileStatSavingsRate'))}"></progress>
            <small>${escapeHtml(rateNote)}</small>
          </div>
          <div class="profile-stat-box">
            <span>${escapeHtml(t('foirLabel'))}</span>
            <strong class="money foir-text-${foir.status}">${escapeHtml(foirDisplay)}</strong>
            <small><span class="foir-pill foir-${foir.status}">${escapeHtml(foirStatusText)}</span></small>
          </div>
        </div>
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('edit')}</span>
          <div>
            <h2>${escapeHtml(t('profileEditHeading'))}</h2>
            <p class="muted settings-sub">${escapeHtml(t('profileEditSub'))}</p>
          </div>
        </div>
        <form class="profile-form" data-form="profile">
          <div class="field-grid">
            <label class="field-group">
              <span>${escapeHtml(t('profileFullName'))}</span>
              <input class="input" name="fullName" type="text" maxlength="80" autocomplete="name" value="${escapeHtml(profile.fullName)}" placeholder="${escapeHtml(t('profileFullNamePlaceholder'))}" />
            </label>
            <label class="field-group">
              <span>${escapeHtml(t('profileOccupation'))}</span>
              <input class="input" name="occupation" type="text" maxlength="80" value="${escapeHtml(profile.occupation)}" placeholder="${escapeHtml(t('profileOccupationPlaceholder'))}" />
            </label>
          </div>
          <div class="field-grid">
            <label class="field-group">
              <span>${escapeHtml(t('profileOrganization'))}</span>
              <input class="input" name="organization" type="text" maxlength="80" autocomplete="organization" value="${escapeHtml(profile.organization)}" placeholder="${escapeHtml(t('profileOrganizationPlaceholder'))}" />
            </label>
            <label class="field-group">
              <span>${escapeHtml(t('profileCity'))}</span>
              <input class="input" name="city" type="text" maxlength="80" value="${escapeHtml(profile.city)}" placeholder="${escapeHtml(t('profileCityPlaceholder'))}" />
            </label>
          </div>
          <div class="field-grid">
            <label class="field-group">
              <span>${escapeHtml(t('profileGoal'))}</span>
              <select class="input" name="financialGoal">${goalOptions}</select>
            </label>
            <label class="field-group">
              <span>${escapeHtml(t('profileSavingsTarget'))}<small>${escapeHtml(t('profileSavingsTargetHint'))}</small></span>
              <input class="input money-input" name="savingsTargetPercent" type="number" min="0" max="100" step="1" inputmode="numeric" value="${targetPct}" />
            </label>
          </div>
          <div class="field-group">
            <span>${escapeHtml(t('profileAvatarInitials'))}<small>${escapeHtml(t('profileAvatarInitialsHint'))}</small></span>
            <input class="input" name="avatarInitials" type="text" maxlength="3" value="${escapeHtml(profile.avatarInitials)}" placeholder="${escapeHtml(initials)}" />
          </div>
          <div class="field-group">
            <span>${escapeHtml(t('profileAvatarColor'))}</span>
            <div class="avatar-tone-grid" role="radiogroup" aria-label="${escapeHtml(t('profileAvatarColor'))}">${toneSwatches}</div>
          </div>
          <div class="profile-actions-row">
            <button class="button button-primary" type="submit">${iconSvg('check')} ${escapeHtml(t('profileSaveBtn'))}</button>
          </div>
        </form>
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('groups')}</span>
          <div><h2>${escapeHtml(t('profileQuickLinks'))}</h2></div>
        </div>
        <div class="profile-quick-links">
          <button class="settings-link-row" type="button" data-action="go-manage-circles">
            <span>${iconSvg('groups')} ${escapeHtml(t('profileManageCircles'))}</span>
            ${iconSvg('chevronRight')}
          </button>
          <button class="settings-link-row" type="button" data-page="settings">
            <span>${iconSvg('settings')} ${escapeHtml(t('profileOpenSettings'))}</span>
            ${iconSvg('chevronRight')}
          </button>
        </div>
      </section>
    </div>
  `;
}

function renderSettings(context = {}) {
  const pinScope = context.pinScope || 'demo';
  const pinEnabled = hasPinEnabled(pinScope);
  const allItems = [
    ...state.incomes.map(item => ['incomes', item]),
    ...state.properties.map(item => ['properties', item]),
    ...state.loans.map(item => ['loans', item]),
    ...state.shortLoans.map(item => ['shortLoans', item]),
    ...state.buckets.map(item => ['buckets', item]),
    ...state.smallExpenses.map(item => ['smallExpenses', item])
  ];

  const themeOptions = [
    ['light', 'themeLight', 'swatch-light'],
    ['dark', 'themeDark', 'swatch-dark'],
    ['beige', 'themeWarm', 'swatch-beige']
  ];
  const langOptions = [
    ['en', 'English', 'EN'],
    ['hi', 'हिन्दी', 'हिं'],
    ['mr', 'मराठी', 'मरा']
  ];

  return `
    ${pageBackBar()}
    ${heading('navSettings', 'settingsTitle', 'settingsIntro', '')}
    <div class="settings-stack">
      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('person')}</span>
          <div><h2>${escapeHtml(t('settingsAccount'))}</h2></div>
        </div>
        <div id="cloudPanel"><p class="muted">${escapeHtml(t('demoSessionNote'))}</p></div>
        <div class="settings-link-list">
          <button class="settings-link-row" type="button" data-page="profile">
            <span>${iconSvg('person')} ${escapeHtml(t('settingsProfileLink'))}</span>
            ${iconSvg('chevronRight')}
          </button>
        </div>
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('overview')}</span>
          <div><h2>${escapeHtml(t('settingsAppearance'))}</h2></div>
        </div>
        <div class="settings-block">
          <span class="settings-label">${escapeHtml(t('colorThemeGroupLabel'))}</span>
          <div class="theme-card-grid" role="group" aria-label="${escapeHtml(t('colorThemeGroupLabel'))}">
            ${themeOptions.map(([id, key, swatch]) => `
              <button class="theme-option-card ${state.theme === id ? 'is-selected' : ''}" type="button" data-theme-choice="${id}" aria-pressed="${state.theme === id}">
                <span class="theme-swatch-lg ${swatch}" aria-hidden="true"></span>
                <strong>${escapeHtml(t(key))}</strong>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="settings-block">
          <span class="settings-label">${escapeHtml(t('languageGroupLabel'))}</span>
          <div class="lang-card-grid" role="group" aria-label="${escapeHtml(t('languageGroupLabel'))}">
            ${langOptions.map(([code, nativeLabel, badge]) => `
              <button class="lang-option-card ${state.language === code ? 'is-selected' : ''}" type="button" data-language="${code}" aria-pressed="${state.language === code}">
                <span class="lang-badge">${escapeHtml(badge)}</span>
                <strong>${escapeHtml(nativeLabel)}</strong>
              </button>
            `).join('')}
          </div>
        </div>
        <div class="settings-row">
          <div>
            <strong>${escapeHtml(t('fontSizeLabel'))}</strong>
            <small class="muted">${escapeHtml(t('fontSizeHint'))}</small>
          </div>
          <button class="button ${state.largeText ? 'button-primary' : 'button-quiet'}" type="button" data-action="text-size" aria-pressed="${Boolean(state.largeText)}">
            ${escapeHtml(state.largeText ? t('largerText') : t('standardText'))}
          </button>
        </div>
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('lock')}</span>
          <div><h2>${escapeHtml(t('settingsSecurity'))}</h2><p class="muted settings-sub">${escapeHtml(t('pinSubtitle'))}</p></div>
        </div>
        <div class="pin-status-row">
          <span class="pin-status-pill ${pinEnabled ? 'is-enabled' : ''}">${escapeHtml(t(pinEnabled ? 'pinStatusOn' : 'pinStatusOff'))}</span>
          ${pinEnabled ? `<button class="button button-quiet compact-action" type="button" data-action="lock-now">${iconSvg('lock')} ${escapeHtml(t('pinLockNow'))}</button>` : ''}
        </div>
        ${pinEnabled ? `
          <form class="settings-pin-form" data-form="pin-change">
            <div class="field-grid">
              ${pinFieldHtml('pinCurrentInput', 'currentPin', 'pinCurrent')}
              ${pinFieldHtml('pinChangeNewInput', 'newPin', 'pinEnterNew')}
              ${pinFieldHtml('pinChangeConfirmInput', 'confirmPin', 'pinConfirmNew')}
            </div>
            <div class="settings-actions-row">
              <button class="button button-primary" type="submit">${escapeHtml(t('pinChange'))}</button>
              <button class="button button-quiet danger-text" type="button" data-action="remove-pin">${escapeHtml(t('pinRemove'))}</button>
            </div>
          </form>
          <div class="biometric-settings-box" id="biometricSettingsBox">
            <div class="biometric-row-head">
              <div class="biometric-row-copy">
                <strong>${iconSvg('fingerprint')} ${escapeHtml(t('biometricTitle'))}</strong>
                <small>${escapeHtml(context.biometricSupported ? t('biometricSubtitle') : t('biometricUnsupportedNote'))}</small>
              </div>
              ${context.biometricSupported ? `
                <button class="button ${hasBiometricEnabled(pinScope) ? 'button-quiet danger-text' : 'button-primary'} compact-action" type="button" data-action="toggle-biometric" aria-pressed="${hasBiometricEnabled(pinScope)}">
                  ${iconSvg('fingerprint')} ${escapeHtml(t(hasBiometricEnabled(pinScope) ? 'biometricDisableBtn' : 'biometricEnableBtn'))}
                </button>
              ` : ''}
            </div>
            ${context.biometricSupported && hasBiometricEnabled(pinScope) ? `<span class="pin-status-pill is-enabled">${escapeHtml(t('biometricStatusOn'))}</span>` : ''}
          </div>
        ` : `
          <form class="settings-pin-form" data-form="pin-enable">
            <div class="field-grid">
              ${pinFieldHtml('pinEnableNewInput', 'newPin', 'pinEnterNew')}
              ${pinFieldHtml('pinEnableConfirmInput', 'confirmPin', 'pinConfirmNew')}
            </div>
            <div class="settings-actions-row">
              <button class="button button-primary" type="submit">${escapeHtml(t('pinSave'))}</button>
            </div>
          </form>
          <p class="muted settings-footnote">${escapeHtml(t('biometricRequiresPin'))}</p>
        `}
        <p class="muted settings-footnote">${escapeHtml(t('pinDeviceNote'))}</p>
      </section>

      <section class="section-card settings-card" id="settingsGroupsSection">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('groups')}</span>
          <div><h2>${escapeHtml(t('settingsGroups'))}</h2><p class="muted settings-sub">${escapeHtml(t('peopleIntro'))}</p></div>
        </div>
        <div class="settings-block">
          <h3>${escapeHtml(t('customGroups'))}</h3>
          <form class="inline-create" data-form="group">
            <label class="field-group"><span>${escapeHtml(t('groupName'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('groupExamples'))}" /></label>
            <button class="button button-primary" type="submit">＋ ${escapeHtml(t('createGroup'))}</button>
          </form>
          <div class="people-list">
            ${state.groups.map(group => `
              <div class="person-row">
                <span class="person-icon">${iconSvg(group.icon)}</span>
                <div class="person-copy"><strong>${escapeHtml(itemDisplayName(group))}</strong><small>${escapeHtml(t('groupPeopleCount', { count: state.members.filter(person => person.groupIds?.includes(group.id)).length }))}</small></div>
                <button class="button button-quiet compact-action" type="button" data-action="preview-role" data-role="${escapeHtml(group.id)}">${escapeHtml(t('previewView'))}</button>
                <button class="icon-button icon-button-danger" type="button" data-action="delete-item" data-collection="groups" data-id="${escapeHtml(group.id)}" aria-label="${escapeHtml(t('delete'))}">${iconSvg('trash')}</button>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="settings-block">
          <h3>${escapeHtml(t('people'))}</h3>
          <form class="inline-create" data-form="member">
            <label class="field-group"><span>${escapeHtml(t('personName'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('personName'))}" /></label>
            <label class="field-group"><span>${escapeHtml(t('memberGroup'))}</span><select class="input" name="groupId"><option value="">${escapeHtml(t('noGroup'))}</option>${state.groups.map(group => `<option value="${escapeHtml(group.id)}">${escapeHtml(itemDisplayName(group))}</option>`).join('')}</select></label>
            <button class="button button-primary" type="submit">＋ ${escapeHtml(t('addPerson'))}</button>
          </form>
          <div class="people-list">
            ${state.members.length ? state.members.map(person => `
              <div class="person-row">
                <span class="person-icon">${iconSvg(person.icon)}</span>
                <div class="person-copy"><strong>${escapeHtml(itemDisplayName(person))}</strong><small>${escapeHtml((person.groupIds || []).map(id => { const group = state.groups.find(item => item.id === id); return group ? itemDisplayName(group) : ''; }).filter(Boolean).join(', ') || t('noGroup'))}</small></div>
                <button class="button button-quiet compact-action" type="button" data-action="preview-role" data-role="${escapeHtml(person.id)}">${escapeHtml(t('previewView'))}</button>
                <button class="icon-button icon-button-danger" type="button" data-action="delete-item" data-collection="members" data-id="${escapeHtml(person.id)}" aria-label="${escapeHtml(t('delete'))}">${iconSvg('trash')}</button>
              </div>
            `).join('') : `<p class="muted">${escapeHtml(t('noItems'))}</p>`}
          </div>
        </div>
        <details class="other-bills access-accordion">
          <summary>${escapeHtml(t('accessMatrixToggle'))}</summary>
          <div class="sharing-list sharing-list-padded">
            ${allItems.filter(([, item]) => canViewerSee(item)).map(([collection, item]) => `
              <div class="sharing-row">
                <span>${iconSvg(item.icon || 'record')} ${escapeHtml(itemDisplayName(item))}</span>
                <span class="share-label">${escapeHtml(sharingLabel(item, t))}</span>
                <button class="text-button" type="button" data-action="edit-access" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}">${escapeHtml(t('editAccess'))}</button>
              </div>
            `).join('') || `<p class="muted">${escapeHtml(t('noItems'))}</p>`}
          </div>
        </details>
      </section>

      <section class="section-card settings-card" id="settingsAiSection">
        ${(() => {
          const routingMode = getAiRoutingMode();
          const builtIn = getBuiltInAiStatus();
          const pillClass = routingMode === 'offline' ? '' : 'is-enabled';
          const pillText = routingMode === 'personal'
            ? t('aiPersonalKeyActivePill')
            : routingMode === 'builtin'
              ? t('aiBuiltInActivePill')
              : t('aiKeyStatusEmpty');
          const expandAdvanced = routingMode !== 'builtin';
          return `
            <div class="settings-card-head">
              <span class="settings-icon" aria-hidden="true">${iconSvg('sparkles')}</span>
              <div>
                <h2>${escapeHtml(t('aiKeySection'))}</h2>
                <p class="muted settings-sub">${escapeHtml(routingMode === 'builtin' ? t('aiBuiltInSubtitle') : t('aiSubtitle'))}</p>
              </div>
            </div>
            <div class="pin-status-row">
              <span class="pin-status-pill ${pillClass}" id="settingsAiStatusPill">${escapeHtml(pillText)}</span>
              <button class="button button-quiet compact-action" type="button" data-action="open-ai">${iconSvg('sparkles')} ${escapeHtml(t('aiTitle'))}</button>
            </div>
            ${routingMode === 'builtin' ? `<p class="muted settings-footnote ai-builtin-note">${escapeHtml(t('aiBuiltInReadyNote'))}</p>` : ''}
            <details class="other-bills access-accordion ai-advanced-details" ${expandAdvanced ? 'open' : ''}>
              <summary>${escapeHtml(t('aiAdvancedToggle'))}</summary>
              <div class="ai-advanced-body">
                <form class="settings-pin-form" data-form="gemini-key">
                  <label class="field-group">
                    <span>${escapeHtml(t('aiKeyLabel'))}</span>
                    <input class="input" name="apiKey" id="geminiKeyInput" type="password" autocomplete="off" spellcheck="false" value="${escapeHtml(getGeminiApiKey())}" placeholder="${escapeHtml(t('aiKeyPlaceholder'))}" />
                  </label>
                  <label class="field-group">
                    <span>${escapeHtml(t('aiModelLabel'))}</span>
                    <select class="input" name="model" id="geminiModelSelect">
                      ${GEMINI_MODELS.map(m => `<option value="${escapeHtml(m.id)}" ${getGeminiModel() === m.id ? 'selected' : ''}>${escapeHtml(m.label)}</option>`).join('')}
                    </select>
                  </label>
                  <div class="settings-actions-row">
                    <button class="button button-primary" type="submit">${escapeHtml(t('aiSaveKey'))}</button>
                    <button class="button button-quiet" type="button" data-action="test-gemini-key">${escapeHtml(t('aiTestKey'))}</button>
                    ${hasGeminiKey() ? `<button class="button button-quiet danger-text" type="button" data-action="clear-gemini-key">${escapeHtml(t('aiClearKey'))}</button>` : ''}
                  </div>
                </form>
                <p id="geminiTestStatus" class="settings-test-status" role="status" aria-live="polite" hidden></p>
                <p class="muted settings-footnote">${escapeHtml(t('aiGetKeyText'))} <a class="inline-link" href="https://aistudio.google.com/apikey" target="_blank" rel="noopener noreferrer">${escapeHtml(t('aiGetKeyLink'))}</a> · ${escapeHtml(t('aiPrivacyNote'))}</p>

                <form class="settings-pin-form ai-proxy-form" data-form="ai-proxy-url">
                  <label class="field-group">
                    <span>${escapeHtml(t('aiProxyUrlLabel'))}<small>${escapeHtml(t('aiProxyUrlHint'))}</small></span>
                    <input class="input" name="proxyUrl" id="aiProxyUrlInput" type="url" autocomplete="off" spellcheck="false" value="${escapeHtml(getAiProxyUrl())}" placeholder="${escapeHtml(t('aiProxyUrlPlaceholder'))}" />
                  </label>
                  <div class="settings-actions-row">
                    <button class="button button-quiet" type="submit">${escapeHtml(t('aiSaveProxyBtn'))}</button>
                    <button class="button button-quiet" type="button" data-action="test-ai-proxy">${escapeHtml(t('aiTestProxyBtn'))}</button>
                    ${getAiProxyUrl() ? `<button class="button button-quiet danger-text" type="button" data-action="clear-ai-proxy">${escapeHtml(t('aiClearProxyBtn'))}</button>` : ''}
                  </div>
                </form>
                <p id="aiProxyTestStatus" class="settings-test-status" role="status" aria-live="polite" hidden></p>
                ${builtIn.checked && builtIn.available ? `<p class="muted settings-footnote">${escapeHtml(t('aiProxyDetectedAt', { endpoint: builtIn.endpoint }))}</p>` : ''}
              </div>
            </details>
          `;
        })()}
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('download')}</span>
          <div><h2>${escapeHtml(t('settingsData'))}</h2></div>
        </div>
        <div class="settings-actions-row">
          <button class="button button-quiet" type="button" data-action="backup">${iconSvg('download')} ${escapeHtml(t('backupData'))}</button>
          <button class="button button-quiet" type="button" data-action="export-csv">${iconSvg('sheet')} ${escapeHtml(t('exportCsv'))}</button>
          <button class="button button-quiet" type="button" data-action="trigger-json-import">${iconSvg('upload')} ${escapeHtml(t('importJson'))}</button>
          <input type="file" id="jsonImportInput" class="hidden" accept=".json,application/json" />
          <button class="button button-quiet danger-text" type="button" data-action="reset">${escapeHtml(t(context.mode === 'private' ? 'resetPrivate' : 'resetDemo'))}</button>
        </div>
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('smartphone')}</span>
          <div>
            <h2>${escapeHtml(t('pwaSection'))}</h2>
            <p class="muted settings-sub">${escapeHtml(t('pwaSubtitle'))}</p>
          </div>
        </div>
        <div class="settings-actions-row">
          <button class="button button-primary" type="button" data-action="install-pwa">${iconSvg('smartphone')} ${escapeHtml(t('pwaInstallBtn'))}</button>
          <button class="button button-quiet" type="button" data-action="check-sw-update">${iconSvg('refresh')} ${escapeHtml(t('swCheckUpdates'))}</button>
        </div>
        <p class="muted settings-footnote">${escapeHtml(context.pwaHint || '')}</p>
      </section>

      <section class="section-card settings-card">
        <div class="settings-card-head">
          <span class="settings-icon" aria-hidden="true">${iconSvg('shield')}</span>
          <div><h2>${escapeHtml(t('settingsLegal'))}</h2></div>
        </div>
        <div class="settings-link-list">
          <button class="settings-link-row" type="button" data-action="open-guide"><span>${iconSvg('help')} ${escapeHtml(t('guideReplay'))}</span>${iconSvg('chevronRight')}</button>
          <button class="settings-link-row" type="button" data-action="legal-modal" data-legal="terms"><span>${escapeHtml(t('terms'))}</span>${iconSvg('chevronRight')}</button>
          <button class="settings-link-row" type="button" data-action="legal-modal" data-legal="privacy"><span>${escapeHtml(t('privacyPolicy'))}</span>${iconSvg('chevronRight')}</button>
          <button class="settings-link-row" type="button" data-action="legal-modal" data-legal="cookies"><span>${escapeHtml(t('cookies'))}</span>${iconSvg('chevronRight')}</button>
        </div>
      </section>

      <section class="section-card settings-card support-card" id="settingsAboutSection" aria-labelledby="settingsAboutTitle">
        <div class="settings-card-head">
          <span class="settings-icon support-icon" aria-hidden="true">${iconSvg('coffee')}</span>
          <div>
            <h2 id="settingsAboutTitle">${escapeHtml(t('supportTitle'))}</h2>
            <p class="muted settings-sub">${escapeHtml(t('settingsAbout'))}</p>
          </div>
        </div>
        <div class="support-body">
          <div class="support-qr-frame">
            <img class="support-qr-img" src="./assets/upi-qr.svg" width="160" height="160" alt="${escapeHtml(t('supportQrAlt', { name: SUPPORT_UPI_NAME, upi: SUPPORT_UPI_ID }))}" decoding="async" />
          </div>
          <div class="support-copy">
            <p class="support-desc">${escapeHtml(t('supportDesc'))}</p>
            <div class="support-upi-meta">
              <span class="support-upi-label">${escapeHtml(t('supportUpiLabel'))}</span>
              <code class="support-upi-code" id="settingsSupportUpiId">${escapeHtml(SUPPORT_UPI_ID)}</code>
            </div>
            <div class="settings-actions-row support-actions">
              <a class="button button-primary compact-action" href="${escapeHtml(SUPPORT_UPI_URI)}">${iconSvg('coffee')} ${escapeHtml(t('supportPayBtn'))}</a>
              <button class="button button-quiet compact-action" type="button" data-action="copy-upi-id" data-upi-id="${escapeHtml(SUPPORT_UPI_ID)}">${iconSvg('copy')} ${escapeHtml(t('supportCopyBtn'))}</button>
            </div>
            <p id="supportCopyStatus" class="support-copy-status" role="status" aria-live="polite" hidden></p>
          </div>
        </div>
      </section>
    </div>
  `;
}

function actionBadgeLabel(action) {
  const labels = {
    add_loan: 'ADD LOAN',
    edit_loan: 'EDIT LOAN',
    delete_loan: 'DELETE LOAN',
    add_income: 'ADD INCOME',
    add_asset: 'ADD ASSET',
    add_bill: 'ADD BILL',
    edit_bill: 'EDIT BILL',
    add_insurance: 'ADD INSURANCE',
    add_expense: 'LOG EXPENSE',
    log_emi: 'LOG EMI',
    log_part_payment: 'PART-PAYMENT'
  };
  return labels[action] || action.toUpperCase();
}

function renderActionFieldsHtml(proposal) {
  const fields = proposal.fields || {};
  const rows = [];
  const push = (label, val) => {
    if (val === undefined || val === null || val === '') return;
    rows.push(`<div class="ai-field-row"><span>${escapeHtml(label)}</span><strong class="money">${escapeHtml(String(val))}</strong></div>`);
  };
  if (proposal.matchName) push(t('name'), proposal.matchName);
  if (fields.title) push(t('loanName'), fields.title);
  if (fields.name && fields.name !== proposal.matchName) push(t('name'), fields.name);
  if (fields.policyName) push(t('insPolicyNameLabel'), fields.policyName);
  if (fields.insurer) push(t('insInsurerLabel'), fields.insurer);
  if (fields.policyType) push(t('insPolicyTypeLabel'), insuranceTypeLabel(fields.policyType));
  if (fields.sumAssured !== undefined) push(t('insSumAssured'), formatINR(fields.sumAssured));
  if (fields.premiumAmount !== undefined) push(t('insPremiumLabel'), formatINR(fields.premiumAmount));
  if (fields.billingCycle) push(t('insBillingCycleLabel'), billingCycleLabel(fields.billingCycle));
  if (fields.renewalDate) push(t('insRenewalDate'), fields.renewalDate);
  if (fields.lender) push(t('lenderName'), fields.lender);
  if (fields.loanType) push(t('loanType'), loanTypeLabel(fields.loanType));
  if (fields.assetType) push(t('assetType'), assetTypeLabel(fields.assetType));
  if (fields.incomeType) push(t('type'), fields.incomeType);
  if (fields.originalPrincipal !== undefined) push(t('originalPrincipal'), formatINR(fields.originalPrincipal));
  if (fields.outstandingBalance !== undefined) push(t('outstandingBalance'), formatINR(fields.outstandingBalance));
  if (fields.annualRate !== undefined) push(t('annualRate'), `${fields.annualRate}% ${t('perAnnumShort')}`);
  if (fields.tenureMonths !== undefined) push(t('tenureMonths'), `${fields.tenureMonths} mos`);
  if (fields.monthlyEmi !== undefined) push(t('loanSummary'), formatINR(fields.monthlyEmi));
  if (fields.amount !== undefined) push(t('amount'), formatINR(fields.amount));
  if (fields.monthlyAmount !== undefined) push(t('monthlyAmount'), formatINR(fields.monthlyAmount));
  if (fields.value !== undefined) push(t('propertyValue'), formatINR(fields.value));
  if (fields.principal !== undefined) push(t('principalGiven'), formatINR(fields.principal));
  if (fields.baseRent !== undefined) push(t('baseRent'), formatINR(fields.baseRent));
  if (fields.tenantLightBill !== undefined) push(t('tenantLight'), formatINR(fields.tenantLightBill));
  if (fields.startDate) push(t('startDate'), fields.startDate);
  if (fields.note || fields.notes) push(t('notesLabel'), fields.note || fields.notes);
  return rows.join('');
}

export function renderAiMessagesHtml(messages = []) {
  if (!messages.length) {
    return `
      <div class="ai-welcome-box">
        <p>${escapeHtml(t('aiWelcome'))}</p>
        <div class="ai-example-chips">
          <button type="button" class="ai-chip" data-action="ai-prompt-chip" data-prompt="${escapeHtml(t('aiExample1'))}">${escapeHtml(t('aiExample1'))}</button>
          <button type="button" class="ai-chip" data-action="ai-prompt-chip" data-prompt="${escapeHtml(t('aiExample2'))}">${escapeHtml(t('aiExample2'))}</button>
          <button type="button" class="ai-chip" data-action="ai-prompt-chip" data-prompt="${escapeHtml(t('aiExample3'))}">${escapeHtml(t('aiExample3'))}</button>
        </div>
      </div>
    `;
  }

  return messages.map((msg, idx) => {
    if (msg.role === 'user') {
      return `<div class="ai-bubble ai-bubble-user"><p>${escapeHtml(msg.text)}</p></div>`;
    }
    const proposal = msg.proposal || {};
    const sourceBadge = msg.source === 'gemini'
      ? t('aiSourceGemini')
      : msg.source === 'builtin'
        ? t('aiSourceBuiltin')
        : t('aiSourceOffline');
    if (proposal.action === 'answer_question') {
      return `<div class="ai-bubble ai-bubble-assistant">
        <span class="ai-source-badge">${escapeHtml(sourceBadge)}</span>
        <p>${escapeHtml(proposal.answer || proposal.summary || '')}</p>
      </div>`;
    }
    const isDanger = proposal.action === 'delete_loan';
    const status = msg.status || 'pending';
    return `<div class="ai-confirm-card ${isDanger ? 'is-danger' : ''} ${status !== 'pending' ? 'is-resolved' : ''}">
      <div class="ai-confirm-head">
        <span class="ai-action-badge ${isDanger ? 'is-danger' : ''}">${escapeHtml(actionBadgeLabel(proposal.action))}</span>
        <span class="ai-source-badge">${escapeHtml(sourceBadge)}</span>
      </div>
      <h3>${escapeHtml(proposal.summary || t('aiConfirmTitle'))}</h3>
      <div class="ai-field-list">${renderActionFieldsHtml(proposal)}</div>
      <div class="ai-confirm-actions">
        ${status === 'pending' ? `
          <button class="button ${isDanger ? 'button-danger' : 'button-primary'} compact-action" type="button" data-action="ai-confirm" data-index="${idx}">${escapeHtml(t('aiConfirmApply'))}</button>
          <button class="button button-quiet compact-action" type="button" data-action="ai-cancel" data-index="${idx}">${escapeHtml(t('aiCancel'))}</button>
        ` : `<span class="ai-resolved-pill ${status === 'applied' ? 'is-applied' : ''}">${escapeHtml(t(status === 'applied' ? 'aiApplied' : 'aiCancelled'))}</span>`}
      </div>
    </div>`;
  }).join('');
}

export function renderAiImportPreviewHtml(items = []) {
  if (!items.length) {
    return `<p class="muted ai-empty-import">${escapeHtml(t('aiNoParsed'))}</p>`;
  }
  const selectedCount = items.filter(i => i.selected).length;

  return `
    <div class="ai-import-toolbar">
      <span class="ai-parsed-count">${escapeHtml(t('aiParsedCount', { count: items.length }))}</span>
      <div class="ai-toolbar-btns">
        <button class="text-button" type="button" data-action="ai-import-select-all">${escapeHtml(t('aiSelectAll'))}</button>
        <button class="text-button" type="button" data-action="ai-import-clear-all">${escapeHtml(t('aiClearAll'))}</button>
      </div>
    </div>
    <div class="ai-import-list">
      ${items.map((item, idx) => {
        const showLoanSelect = item.target === 'emi' || item.target === 'part_payment';
        const showBillSelect = item.target === 'bill';
        const loanOpts = state.loans.map(l => `<option value="${escapeHtml(l.id)}" ${String(item.matchId) === String(l.id) ? 'selected' : ''}>${escapeHtml(itemDisplayName(l))}</option>`).join('');
        const billOpts = state.buckets.map(b => `<option value="${escapeHtml(b.id)}" ${String(item.matchId) === String(b.id) ? 'selected' : ''}>${escapeHtml(itemDisplayName(b))}</option>`).join('');
        return `<article class="ai-import-row ${item.selected ? 'is-selected' : ''}">
          <label class="ai-import-check">
            <input type="checkbox" data-import-toggle="${idx}" ${item.selected ? 'checked' : ''} />
            <span class="ai-dir-pill ${item.direction === 'credit' ? 'is-credit' : 'is-debit'}">${escapeHtml(t(item.direction === 'credit' ? 'aiCredit' : 'aiDebit'))}</span>
            <small class="muted">${escapeHtml(item.date)}</small>
            <strong class="money ai-import-amt ${item.direction === 'credit' ? 'is-positive' : ''}">${item.direction === 'credit' ? '+' : '−'}${formatINR(item.amount)}</strong>
          </label>
          <p class="ai-import-merchant">${escapeHtml(item.merchant)}</p>
          <div class="ai-import-controls">
            <select class="input compact-select" data-import-target="${idx}" aria-label="Destination">
              <option value="expense" ${item.target === 'expense' ? 'selected' : ''}>${escapeHtml(t('aiTargetExpense'))}</option>
              <option value="bill" ${item.target === 'bill' ? 'selected' : ''}>${escapeHtml(t('aiTargetBill'))}</option>
              <option value="income" ${item.target === 'income' ? 'selected' : ''}>${escapeHtml(t('aiTargetIncome'))}</option>
              <option value="emi" ${item.target === 'emi' ? 'selected' : ''}>${escapeHtml(t('aiTargetEmi'))}</option>
              <option value="part_payment" ${item.target === 'part_payment' ? 'selected' : ''}>${escapeHtml(t('aiTargetPartPay'))}</option>
            </select>
            ${showLoanSelect ? `<select class="input compact-select" data-import-match="${idx}" aria-label="Loan">${loanOpts || `<option value="">${escapeHtml(t('noItems'))}</option>`}</select>` : ''}
            ${showBillSelect ? `<select class="input compact-select" data-import-match="${idx}" aria-label="Bill"><option value="">${escapeHtml(t('aiNoMatch'))}</option>${billOpts}</select>` : ''}
          </div>
        </article>`;
      }).join('')}
    </div>
    <button class="button button-primary ai-import-submit" type="button" data-action="ai-import-commit" ${selectedCount === 0 ? 'disabled' : ''}>
      ${iconSvg('upload')} ${escapeHtml(t('aiImportBtn', { count: selectedCount }))}
    </button>
  `;
}

export function renderAiDrawerHtml({ tab = 'chat', messages = [], importItems = [], hasSearchedImport = false, smsDraft = '', enhanceWithGemini = false } = {}) {
  const routingMode = getAiRoutingMode();
  const connected = isCloudAiAvailable();
  const hasPersonalKey = hasGeminiKey();
  const modeLabel = routingMode === 'personal'
    ? t('aiModeGemini')
    : routingMode === 'builtin'
      ? t('aiModeBuiltin')
      : t('aiModeOffline');
  return `
    <div class="dialog-body ai-dialog-body">
      <div class="dialog-head">
        <div>
          <div class="ai-head-badges">
            <p class="eyebrow">${escapeHtml(t('appName'))}</p>
            <span class="ai-mode-pill ${connected ? 'is-connected' : ''}" id="aiDrawerModePill">${escapeHtml(modeLabel)}</span>
          </div>
          <h2>${escapeHtml(t('aiTitle'))}</h2>
        </div>
        <button class="icon-button" type="button" data-action="close-ai" aria-label="${escapeHtml(t('closeModal'))}">×</button>
      </div>

      <div class="auth-tabs ai-tabs" role="tablist">
        <button class="auth-tab ${tab === 'chat' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${tab === 'chat'}" data-action="ai-tab" data-tab="chat">${escapeHtml(t('aiTabChat'))}</button>
        <button class="auth-tab ${tab === 'import' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${tab === 'import'}" data-action="ai-tab" data-tab="import">${escapeHtml(t('aiTabImport'))}</button>
      </div>

      ${tab === 'chat' ? `
        <div class="ai-chat-scroll" id="aiMessages">${renderAiMessagesHtml(messages)}</div>
        ${!connected ? `<div class="ai-key-cta"><button type="button" class="text-button" data-action="ai-go-settings">${escapeHtml(t('aiAddKeyLink'))} →</button></div>` : ''}
        <form class="ai-prompt-form" data-form="ai-prompt">
          <textarea class="input ai-prompt-input" id="aiPromptInput" name="prompt" rows="2" placeholder="${escapeHtml(t('aiPromptPlaceholder'))}" required></textarea>
          <button class="button button-primary ai-send-btn" type="submit" aria-label="${escapeHtml(t('aiSend'))}">${iconSvg('send')} <span>${escapeHtml(t('aiSend'))}</span></button>
        </form>
      ` : `
        <div class="ai-import-scroll">
          <label class="field-group">
            <span>${escapeHtml(t('aiSmsTitle'))}</span>
            <textarea class="input ai-sms-input" id="aiSmsInput" rows="4" placeholder="${escapeHtml(t('aiSmsPlaceholder'))}">${escapeHtml(smsDraft)}</textarea>
          </label>
          <div class="ai-import-actions-row">
            <button class="button button-primary compact-action" type="button" data-action="ai-parse-sms">${escapeHtml(t('aiParseSms'))}</button>
            <button class="button button-quiet compact-action" type="button" data-action="ai-sample-sms">${escapeHtml(t('aiSampleSms'))}</button>
            <button class="button button-quiet compact-action" type="button" data-action="ai-trigger-csv">${iconSvg('sheet')} ${escapeHtml(t('aiCsvUpload'))}</button>
            <input type="file" id="aiCsvInput" class="hidden" accept=".csv,text/csv" />
          </div>
          ${hasPersonalKey ? `
            <label class="check-row compact-check-row ai-enhance-row">
              <span>${escapeHtml(t('aiEnhanceGemini'))}</span>
              <input type="checkbox" id="aiEnhanceToggle" ${enhanceWithGemini ? 'checked' : ''} />
            </label>
          ` : ''}
          <div id="aiImportPreview">${hasSearchedImport ? renderAiImportPreviewHtml(importItems) : ''}</div>
        </div>
      `}
    </div>
  `;
}

export function renderGuideDialogHtml(step = 0) {
  const steps = [
    {
      icon: 'income',
      titleKey: 'guideStep1Title',
      bodyKey: 'guideStep1Body',
      tipKey: 'guideStep1Tip',
      targetPage: 'incomes'
    },
    {
      icon: 'loans',
      titleKey: 'guideStep2Title',
      bodyKey: 'guideStep2Body',
      tipKey: 'guideStep2Tip',
      targetPage: 'loans'
    },
    {
      icon: 'assets',
      titleKey: 'guideStep3Title',
      bodyKey: 'guideStep3Body',
      tipKey: 'guideStep3Tip',
      targetPage: 'assets'
    }
  ];
  const current = Math.max(0, Math.min(steps.length - 1, Number(step) || 0));
  const data = steps[current];
  const isFirst = current === 0;
  const isLast = current === steps.length - 1;

  return `
    <div class="dialog-body guide-dialog-body">
      <div class="dialog-head">
        <div>
          <p class="guide-step-counter">${escapeHtml(t('guideStepOf', { current: current + 1, total: steps.length }))}</p>
          <h2 id="guideDialogTitle">${escapeHtml(t('guideModalTitle'))}</h2>
        </div>
        <button class="icon-button" type="button" data-action="close-guide" aria-label="${escapeHtml(t('closeModal'))}">×</button>
      </div>

      <div class="guide-progress-row" aria-hidden="true">
        ${steps.map((_, idx) => `<span class="guide-step-bar ${idx < current ? 'is-done' : idx === current ? 'is-active' : ''}"></span>`).join('')}
      </div>

      <div class="guide-content">
        <span class="guide-hero-icon" aria-hidden="true">${iconSvg(data.icon)}</span>
        <h3>${escapeHtml(t(data.titleKey))}</h3>
        <p>${escapeHtml(t(data.bodyKey))}</p>
        <div class="guide-tip-pill">${iconSvg('sparkles')} <span>${escapeHtml(t(data.tipKey))}</span></div>
        <div class="guide-jump-row">
          <button type="button" class="button button-secondary compact-action" data-action="guide-jump" data-page-target="${escapeHtml(data.targetPage)}">
            ${escapeHtml(t('guideTakeMeThere'))} →
          </button>
        </div>
      </div>

      <div class="guide-footer">
        <button type="button" class="text-button" data-action="close-guide">${escapeHtml(t('guideSkip'))}</button>
        <div class="guide-nav-btns">
          ${isFirst ? '' : `<button type="button" class="button button-quiet compact-action" data-action="guide-prev">${escapeHtml(t('guideBack'))}</button>`}
          <button type="button" class="button button-primary compact-action" data-action="${isLast ? 'close-guide' : 'guide-next'}" autofocus>
            ${escapeHtml(t(isLast ? 'guideDone' : 'guideNext'))}
          </button>
        </div>
      </div>
    </div>
  `;
}
