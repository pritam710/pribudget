import { canViewerSee, escapeHtml, formatINR, getTotals, iconSvg, itemAccess, itemDisplayName, loanRemaining, loanTimeLeft, monthlyIncome, sharingLabel, viewerLabel } from './access.js';
import { t, translateDom } from './i18n.js';
import { renderLegalPage } from './legal.js';
import { state } from './state.js';

const PAGES = [
  ['overview', 'navOverview', 'overview'], ['incomes', 'navIncome', 'income'],
  ['assets', 'navAssets', 'assets'], ['loans', 'navLoans', 'loans'],
  ['bills', 'navBills', 'bills'], ['people', 'navPeople', 'groups']
];

export function renderApp() {
  renderChrome();
  const root = document.getElementById('appContent');
  if (!root) return;
  const page = state.activePage || 'overview';
  const renderers = {
    overview: renderOverview, incomes: renderIncomes, assets: renderAssets,
    loans: renderLoans, bills: renderBills, people: renderPeople
  };
  root.innerHTML = page === 'legal' ? renderLegalPage(state.legalTab || 'privacy') : (renderers[page] || renderOverview)();
  translateDom(root);
}

export function renderChrome() {
  const currentPage = state.activePage === 'legal' ? 'people' : state.activePage;
  const pageMeta = {
    overview: ['overviewTitle', 'overviewIntro'], incomes: ['incomeTitle', 'incomeIntro'],
    assets: ['assetTitle', 'assetIntro'], loans: ['loanTitle', 'loanIntro'],
    bills: ['billsTitle', 'billsIntro'], people: ['peopleTitle', 'peopleIntro']
  };
  const [titleKey, descriptionKey] = pageMeta[currentPage] || pageMeta.overview;
  document.title = `${t('appName')} · ${t(titleKey)}`;
  const description = document.querySelector('meta[name="description"]');
  if (description) description.content = `${t(titleKey)}. ${t(descriptionKey)}`;
  const nav = document.getElementById('mainNav');
  nav.innerHTML = PAGES.map(([id, labelKey, icon]) => `
    <button class="nav-link ${currentPage === id ? 'is-active' : ''}" data-page="${id}" aria-current="${currentPage === id ? 'page' : 'false'}">
      ${iconSvg(icon, 'nav-icon')}<span>${escapeHtml(t(labelKey))}</span>
    </button>
  `).join('');
  const bottomNav = document.getElementById('bottomNav');
  if (bottomNav) bottomNav.innerHTML = PAGES.map(([id, labelKey, icon]) => `
    <button class="bottom-nav-link ${currentPage === id ? 'is-active' : ''}" data-page="${id}" aria-label="${escapeHtml(t(labelKey))}" aria-current="${currentPage === id ? 'page' : 'false'}">
      ${iconSvg(icon, 'nav-icon')}<small>${escapeHtml(t(labelKey))}</small>
    </button>
  `).join('');

  const viewer = document.getElementById('viewerSelect');
  if (viewer) {
    const groups = state.groups.map(group => `<option value="${escapeHtml(group.id)}">${escapeHtml(t('groupView'))}: ${escapeHtml(itemDisplayName(group))}</option>`).join('');
    const members = state.members.map(person => `<option value="${escapeHtml(person.id)}">${escapeHtml(t('personView'))}: ${escapeHtml(itemDisplayName(person))}</option>`).join('');
    viewer.innerHTML = `<option value="self">${escapeHtml(t('adminView'))}</option><optgroup label="${escapeHtml(t('groupView'))}">${groups}</optgroup><optgroup label="${escapeHtml(t('people'))}">${members}</optgroup>`;
    viewer.value = state.viewerRole || 'self';
  }

  document.querySelectorAll('[data-language]').forEach(button => button.classList.toggle('is-selected', button.dataset.language === state.language));
  document.querySelectorAll('[data-theme-choice]').forEach(button => button.classList.toggle('is-selected', button.dataset.themeChoice === state.theme));
  document.documentElement.dataset.theme = state.theme || 'beige';
  const themeColors = { beige: '#f4efe6', light: '#f5f7f8', dark: '#171a18' };
  const themeColorMeta = document.querySelector('meta[name="theme-color"]');
  if (themeColorMeta) themeColorMeta.content = themeColors[state.theme] || themeColors.beige;
  document.documentElement.classList.toggle('viewer-preview', state.viewerRole !== 'self');
  document.documentElement.classList.toggle('large-text', Boolean(state.largeText));
  document.getElementById('appFrame')?.classList.toggle('phone-preview', Boolean(state.phonePreview));
  const preview = document.getElementById('previewButton');
  if (preview) preview.textContent = t(state.phonePreview ? 'websitePreview' : 'phonePreview');
  const banner = document.getElementById('viewBanner');
  if (banner) {
    if (state.viewerRole === 'self') {
      banner.classList.add('hidden');
      banner.innerHTML = '';
    } else {
      const name = viewerLabel();
      banner.classList.remove('hidden');
      banner.innerHTML = `<span>${escapeHtml(t('previewBanner', { name }))}</span><button class="button button-quiet" data-action="admin-view">${escapeHtml(t('backToAdmin'))}</button>`;
    }
  }
  translateDom(document);
}

function heading(eyebrow, title, intro, action = '') {
  return `<div class="page-heading"><div><p class="eyebrow">${escapeHtml(t(eyebrow))}</p><h1>${escapeHtml(t(title))}</h1><p class="page-intro">${escapeHtml(t(intro))}</p></div>${action}</div>`;
}

function amountCard(titleKey, value, noteKey = '', extraClass = '') {
  return `<article class="metric-card ${extraClass}"><span>${escapeHtml(t(titleKey))}</span><strong class="money">${formatINR(value)}</strong>${noteKey ? `<small>${escapeHtml(t(noteKey))}</small>` : ''}</article>`;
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

function accessFooter(collection, item) {
  const label = sharingLabel(item, t);
  const edit = state.viewerRole === 'self' ? `<button class="text-button access-button" data-action="edit-access" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}">${escapeHtml(t('editAccess'))}</button>` : '';
  return `<div class="card-foot"><span class="share-label">${escapeHtml(label)}</span>${edit}</div>`;
}

function emptyState() {
  return `<div class="empty-state"><span aria-hidden="true">◌</span><p>${escapeHtml(t('noItems'))}</p></div>`;
}

function incomeBadge(type) {
  return type === 'lending' ? t('lendingType') : type === 'rental' ? t('rentalType') : t('directType');
}

function renderOverview() {
  const totals = getTotals();
  const incomes = totals.incomes.slice(0, 4);
  const loans = totals.loans.slice(0, 4);
  return `
    <section class="hero-card">
      <div class="hero-copy"><p class="eyebrow">${escapeHtml(t('overviewEyebrow'))}</p><h1>${escapeHtml(t('overviewTitle'))}</h1><p>${escapeHtml(t('overviewIntro'))}</p></div>
      <div class="net-worth-pill"><span>${escapeHtml(t('netWorth'))}</span><strong class="money">${formatINR(totals.combinedAssets)}</strong></div>
    </section>
    <section class="metric-grid" aria-label="Monthly summary" data-i18n-aria="monthlySummary">
      ${amountCard('monthlyInflow', totals.monthlyInflow, 'interestRentWork', 'metric-green')}
      ${amountCard('monthlyEmi', totals.monthlyEmi, 'housePersonalGadgets')}
      ${amountCard('homeBills', totals.householdBills, 'lightsGroceriesExtras')}
      ${amountCard('netBalance', totals.netSaved, 'afterEmisBills', totals.netSaved < 0 ? 'metric-negative' : 'metric-green')}
    </section>
    <section class="split-section">
      <div class="section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('incomeAtAGlance'))}</p><h2>${escapeHtml(t('navIncome'))}</h2></div><button class="text-button" data-page="incomes">${escapeHtml(t('viewAllIncome'))} →</button></div>
        <div class="preview-list">${incomes.length ? incomes.map(income => `<div class="preview-row"><span class="income-dot"></span><div class="preview-copy"><strong>${escapeHtml(itemDisplayName(income))}</strong><small>${escapeHtml(incomeBadge(income.type))}</small></div><b class="money">+${formatINR(monthlyIncome(income))}</b></div>`).join('') : emptyState()}</div>
      </div>
      <div class="section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('loansAtAGlance'))}</p><h2>${escapeHtml(t('navLoans'))}</h2></div><button class="text-button" data-page="loans">${escapeHtml(t('viewAllLoans'))} →</button></div>
        <div class="preview-list">${loans.length ? loans.map(loan => { const left = loanRemaining(loan); const percent = loan.totalNeeded > 0 ? Math.min(100, Math.round(loan.amountPaid / loan.totalNeeded * 100)) : 0; return `<div class="preview-row"><span class="loan-icon">${iconSvg(loan.icon)}</span><div class="preview-copy"><strong>${escapeHtml(itemDisplayName(loan))}</strong><small>${escapeHtml(t('loanSummary'))}: ${formatINR(loan.monthlyEmi)} · ${percent}% ${escapeHtml(t('paidOff'))}</small></div><b>${escapeHtml(loanTimeLeft(left, loan.monthlyEmi, t))}</b></div>`; }).join('') : emptyState()}</div>
      </div>
    </section>
  `;
}

function renderIncomes() {
  const incomes = getTotals().incomes;
  const add = `<button class="button button-primary" data-action="add-income">＋ ${escapeHtml(t('addIncome'))}</button>`;
  return `${heading('navIncome', 'incomeTitle', 'incomeIntro', add)}
    <section class="card-grid">${incomes.length ? incomes.map(income => {
      const total = monthlyIncome(income);
      const rate = income.type === 'lending' && income.principal > 0 ? (total / income.principal * 100).toFixed(2) : '';
      return `<article class="card income-card">
        <div class="card-top"><div><span class="type-badge">${escapeHtml(incomeBadge(income.type))}</span><h2>${escapeHtml(itemDisplayName(income))}</h2></div><button class="icon-button" data-action="delete-item" data-collection="incomes" data-id="${escapeHtml(income.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div>
        <div class="collection-total"><span>${escapeHtml(t('totalCollection'))}</span><strong class="money">+${formatINR(total)}<small>${escapeHtml(t('perMonth'))}</small></strong>${rate ? `<small class="rate-note">${escapeHtml(t('interestNote', { rate }))}</small>` : ''}</div>
        <div class="field-grid">
          ${income.type === 'lending' ? `${moneyStepper({ collection: 'incomes', id: income.id, field: 'principal', label: 'principalGiven', value: income.principal, step: 10000 })}${moneyStepper({ collection: 'incomes', id: income.id, field: 'monthlyAmount', label: 'monthlyReceived', value: income.monthlyAmount, step: 500 })}` : ''}
          ${income.type === 'rental' ? `${moneyStepper({ collection: 'incomes', id: income.id, field: 'baseRent', label: 'baseRent', value: income.baseRent, step: 500 })}${moneyStepper({ collection: 'incomes', id: income.id, field: 'tenantLightBill', label: 'tenantLight', value: income.tenantLightBill, step: 100 })}` : ''}
          ${income.type === 'direct' ? moneyStepper({ collection: 'incomes', id: income.id, field: 'monthlyAmount', label: 'monthlyAmount', value: income.monthlyAmount, step: 1000 }) : ''}
        </div>${income.type === 'rental' ? `<p class="calculation-note">${escapeHtml(t('rentCalculation', { rent: formatINR(income.baseRent), bill: formatINR(income.tenantLightBill) }))}</p>` : ''}
        ${accessFooter('incomes', income)}
      </article>`;
    }).join('') : emptyState()}</section>`;
}

function renderAssets() {
  const totals = getTotals();
  const properties = totals.properties;
  const lent = totals.incomes.filter(income => income.type === 'lending');
  const add = `<button class="button button-primary" data-action="add-property">＋ ${escapeHtml(t('addProperty'))}</button>`;
  return `${heading('navAssets', 'assetTitle', 'assetIntro', add)}
    <section class="asset-summary">${amountCard('propertyTotal', totals.propertyValue)}${amountCard('principalLent', totals.principalLent)}${amountCard('combinedAssets', totals.combinedAssets, '', 'metric-green')}</section>
    <section class="card-grid asset-grid">${properties.map(property => `<article class="card asset-card"><div class="card-top"><div class="asset-title"><span class="asset-icon">${iconSvg(property.icon)}</span><div><h2>${escapeHtml(itemDisplayName(property))}</h2><p>${escapeHtml(property.noteKey ? t(property.noteKey) : property.note || '')}</p></div></div><button class="icon-button" data-action="delete-item" data-collection="properties" data-id="${escapeHtml(property.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div>
      ${moneyStepper({ collection: 'properties', id: property.id, field: 'value', label: 'propertyValue', value: property.value, step: 10000 })}${accessFooter('properties', property)}</article>`).join('')}
      ${lent.map(income => `<article class="card lent-card"><div class="card-top"><div><span class="type-badge">${escapeHtml(t('lentAsset'))}</span><h2>${escapeHtml(itemDisplayName(income))}</h2></div><button class="text-button" data-page="incomes">${escapeHtml(t('navIncome'))} →</button></div><div class="lent-stats"><div><span>${escapeHtml(t('principalGiven'))}</span><strong class="money">${formatINR(income.principal)}</strong></div><div><span>${escapeHtml(t('monthlyReturn'))}</span><strong class="money">+${formatINR(monthlyIncome(income))}</strong></div></div>${accessFooter('incomes', income)}</article>`).join('')}
      ${properties.length || lent.length ? '' : emptyState()}</section>`;
}

function renderLoans() {
  const loans = getTotals().loans;
  const timelineItems = state.shortLoans.filter(canViewerSee).slice().sort((a, b) => {
    const settledOrder = Number(Boolean(a.settledAt)) - Number(Boolean(b.settledAt));
    return settledOrder || String(a.dueDate || '').localeCompare(String(b.dueDate || ''));
  });
  const add = `<button class="button button-primary" data-action="add-loan">＋ ${escapeHtml(t('add'))}</button>`;
  const loanCards = loans.length ? loans.map(loan => {
    const remaining = loanRemaining(loan);
    const percent = loan.totalNeeded > 0 ? Math.min(100, Math.round(loan.amountPaid / loan.totalNeeded * 100)) : 0;
    return `<article class="card loan-card"><div class="loan-head"><span class="loan-sticker">${iconSvg(loan.icon)}</span><div class="loan-heading"><h2>${escapeHtml(itemDisplayName(loan))}</h2><p>${escapeHtml(t('loanSummary'))}: <strong class="money">${formatINR(loan.monthlyEmi)}</strong> · ${percent}% ${escapeHtml(t('paidOff'))}</p></div><span class="loan-time">${escapeHtml(loanTimeLeft(remaining, loan.monthlyEmi, t))}</span></div>
      <progress class="progress-track" value="${percent}" max="100" aria-label="${escapeHtml(t('percentPaid', { percent }))}"></progress>
      <div class="loan-actions"><button class="button button-quiet" data-action="toggle-loan" data-id="${escapeHtml(loan.id)}">${escapeHtml(t(loan.open ? 'hideLoanDetails' : 'showLoanDetails'))} ${loan.open ? '⌃' : '⌄'}</button>${accessFooter('loans', loan)}</div>
      ${loan.open ? `<div class="loan-details"><div class="field-grid">${moneyStepper({ collection: 'loans', id: loan.id, field: 'totalNeeded', label: 'totalNeeded', value: loan.totalNeeded, step: 10000 })}${moneyStepper({ collection: 'loans', id: loan.id, field: 'amountPaid', label: 'amountPaid', value: loan.amountPaid, step: 1000 })}${moneyStepper({ collection: 'loans', id: loan.id, field: 'monthlyEmi', label: 'monthlyEmi', value: loan.monthlyEmi, step: 500 })}</div>
        <div class="remaining-box"><div><span>${escapeHtml(t('remainingBalance'))}</span><strong class="money">${formatINR(remaining)}</strong></div><button class="button button-primary" data-action="emi-paid" data-id="${escapeHtml(loan.id)}">${escapeHtml(t('addEmiPaid'))} (+${formatINR(loan.monthlyEmi)})</button></div>
        <button class="text-button danger-text" data-action="delete-item" data-collection="loans" data-id="${escapeHtml(loan.id)}">${escapeHtml(t('delete'))}</button></div>` : ''}</article>`;
  }).join('') : emptyState();
  const shortLoanCards = timelineItems.length ? timelineItems.map(item => {
    const due = new Date(`${item.dueDate}T00:00:00`);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const dueStatus = item.settledAt ? 'timeline-settled' : due.getTime() < today.getTime() ? 'timeline-overdue' : due.getTime() === today.getTime() ? 'timeline-today' : '';
    const statusText = item.settledAt ? t('timelineSettled') : dueStatus === 'timeline-overdue' ? t('timelineOverdue') : dueStatus === 'timeline-today' ? t('timelineDueToday') : '';
    const dateLabel = Number.isNaN(due.getTime()) ? item.dueDate : new Intl.DateTimeFormat(`${state.language || 'en'}-IN`, { day: 'numeric', month: 'short', year: 'numeric' }).format(due);
    const isGiven = item.direction === 'given';
    const statusBadge = statusText ? `<span class="timeline-status ${dueStatus}">${escapeHtml(statusText)}</span>` : '';
    const notes = item.notes ? `<p>${escapeHtml(item.notes)}</p>` : '';
    const settleButton = item.settledAt ? '' : `<button class="button button-primary compact-action" data-action="settle-short-loan" data-id="${escapeHtml(item.id)}">${escapeHtml(t('timelineMarkSettled'))}</button>`;
    return `<article class="timeline-item ${item.settledAt ? 'is-settled' : ''}">
      <span class="timeline-dot" aria-hidden="true"></span><div class="timeline-copy"><div class="timeline-meta"><span class="timeline-kind ${isGiven ? 'kind-given' : 'kind-borrowed'}">${escapeHtml(t(isGiven ? 'timelineGiven' : 'timelineBorrowed'))}</span>${statusBadge}</div><h3>${escapeHtml(item.personName)}</h3>${notes}<small class="timeline-date">${escapeHtml(t('timelineDueDate'))}: ${escapeHtml(dateLabel)}</small></div>
      <strong class="timeline-amount money ${isGiven ? 'amount-given' : 'amount-borrowed'}">${isGiven ? '+' : '−'}${formatINR(item.amount)}</strong><div class="timeline-actions">${settleButton}<button class="icon-button" data-action="delete-item" data-collection="shortLoans" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div>
    </article>`;
  }).join('') : `<p class="muted timeline-empty">${escapeHtml(t('timelineEmpty'))}</p>`;
  return `${heading('navLoans', 'loanTitle', 'loanIntro', add)}<section class="loan-list">${loanCards}</section>
    <section class="section-block section-card timeline-section"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('navLoans'))}</p><h2>${escapeHtml(t('timelineTitle'))}</h2><p class="muted">${escapeHtml(t('timelineIntro'))}</p></div></div>
      <form class="timeline-form" data-form="short-loan"><label class="field-group"><span>${escapeHtml(t('timelinePerson'))}</span><input class="input" name="personName" required autocomplete="off" /></label><label class="field-group"><span>${escapeHtml(t('timelineAmount'))}</span><input class="input" name="amount" type="number" min="1" step="1" inputmode="numeric" required placeholder="0" /></label><label class="field-group"><span>${escapeHtml(t('timelineDirection'))}</span><select class="input" name="direction"><option value="given">${escapeHtml(t('timelineGiven'))}</option><option value="borrowed">${escapeHtml(t('timelineBorrowed'))}</option></select></label><label class="field-group"><span>${escapeHtml(t('timelineDueDate'))}</span><input class="input" name="dueDate" type="date" required /></label><label class="field-group timeline-notes"><span>${escapeHtml(t('timelineNotes'))}</span><input class="input" name="notes" maxlength="240" /></label><button class="button button-primary timeline-add" type="submit">＋ ${escapeHtml(t('timelineAdd'))}</button></form>
      <div class="timeline-list">${shortLoanCards}</div>
    </section>`;
}

function renderBills() {
  const totals = getTotals();
  const householdBuckets = totals.buckets.filter(bucket => bucket.householdKey);
  const otherBuckets = totals.buckets.filter(bucket => !bucket.householdKey);
  const monthNow = new Date().toLocaleDateString(`${state.language || 'en'}-IN`, { month: 'long', year: 'numeric' });
  return `${heading('navBills', 'billsTitle', 'billsIntro', '')}
    <section class="bill-summary">${amountCard('afterEmis', totals.afterEmis)}${amountCard('fixedBills', totals.fixedBills)}${amountCard('smallExpenses', totals.smallTotal)}${amountCard('netSaved', totals.netSaved, '', totals.netSaved < 0 ? 'metric-negative' : 'metric-green')}</section>
    <section class="section-block"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('fixedBills'))}</p><h2>${escapeHtml(t('householdExpensesTitle'))}</h2></div></div><div class="card-grid bill-grid household-branches">
      ${householdBuckets.map(bucket => `<article class="card bill-card"><div class="bill-title"><span class="bill-icon">${iconSvg(bucket.icon)}</span><h3>${escapeHtml(itemDisplayName(bucket))}</h3></div>${moneyStepper({ collection: 'buckets', id: bucket.id, field: 'amount', label: 'amount', value: bucket.amount, step: 200 })}${bucket.householdKey === 'groceries' ? renderGroceryChecklist(bucket) : ''}${accessFooter('buckets', bucket)}</article>`).join('')}
    </div>${otherBuckets.length ? `<details class="other-bills"><summary>${escapeHtml(t('otherCategories'))} · ${otherBuckets.length}</summary><div class="card-grid bill-grid">${otherBuckets.map(bucket => `<article class="card bill-card"><div class="bill-title"><span class="bill-icon">${iconSvg(bucket.icon)}</span><h3>${escapeHtml(itemDisplayName(bucket))}</h3><button class="icon-button" data-action="delete-item" data-collection="buckets" data-id="${escapeHtml(bucket.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div>${moneyStepper({ collection: 'buckets', id: bucket.id, field: 'amount', label: 'amount', value: bucket.amount, step: 200 })}${accessFooter('buckets', bucket)}</article>`).join('')}</div></details>` : ''}</section>
    <section class="section-block section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('smallExpenses'))}</p><h2>${escapeHtml(t('smallExpenses'))}</h2><p class="muted">${escapeHtml(t('smallExpensesHelp'))}</p></div></div>
      <form class="quick-add" data-form="small-expense"><label class="field-group"><span>${escapeHtml(t('expenseName'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('expenseName'))}" /></label><label class="field-group"><span>${escapeHtml(t('expenseAmount'))}</span><input class="input money-input" name="amount" type="number" min="0" step="1" inputmode="numeric" required placeholder="0" /></label><button class="button button-primary" type="submit">＋ ${escapeHtml(t('addExpense'))}</button></form>
      <div class="expense-list">${totals.smallExpenses.map(expense => `<div class="expense-row"><span class="receipt-icon">${iconSvg('record')}</span><input class="input expense-name" ${state.viewerRole === 'self' ? '' : 'readonly'} value="${escapeHtml(itemDisplayName(expense))}" aria-label="${escapeHtml(t('expenseName'))}" data-action="edit-value" data-collection="smallExpenses" data-id="${escapeHtml(expense.id)}" data-field="name" /><div class="expense-amount">${moneyStepper({ collection: 'smallExpenses', id: expense.id, field: 'amount', label: 'expenseAmount', value: expense.amount, step: 100 })}</div>${state.viewerRole === 'self' ? accessFooter('smallExpenses', expense) + `<button class="icon-button" data-action="delete-item" data-collection="smallExpenses" data-id="${escapeHtml(expense.id)}" aria-label="${escapeHtml(t('delete'))}">×</button>` : ''}</div>`).join('') || emptyState()}</div>
    </section>
    <section class="section-block section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('monthlyHistory'))}</p><h2>${escapeHtml(t('monthlyHistory'))}</h2></div></div>
      <form class="history-add" data-form="history"><label class="field-group"><span>${escapeHtml(t('historyMonth'))}</span><input class="input" name="month" value="${escapeHtml(monthNow)}" /></label><button class="button button-primary" type="submit">${escapeHtml(t('saveSnapshot'))}</button></form>
      <div class="history-grid">${state.monthlyHistory.filter(canViewerSee).map(item => `<article class="history-card"><div class="history-heading"><h3>${escapeHtml(item.month)}</h3><button class="icon-button" data-action="delete-item" data-collection="monthlyHistory" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div><div class="history-values"><span>${escapeHtml(t('tenantRentLight'))}<b class="money">${formatINR(item.tenantRentPlusLight)}</b></span><span>${escapeHtml(t('homeLightBill'))}<b class="money">${formatINR(item.homeLightBill)}</b></span><span>${escapeHtml(t('homeGasBill'))}<b class="money">${formatINR(item.homeGasBill)}</b></span><span>${escapeHtml(t('netSaved'))}<b class="money">${formatINR(item.netSaved)}</b></span></div></article>`).join('') || `<p class="muted">${escapeHtml(t('noHistory'))}</p>`}</div>
    </section>`;
}

function renderGroceryChecklist(bucket) {
  const items = Array.isArray(bucket.items) ? bucket.items : [];
  return `<div class="grocery-checklist"><div class="checklist-heading"><h4>${escapeHtml(t('groceryListTitle'))}</h4><span>${items.filter(item => item.checked).length}/${items.length}</span></div>
    <form class="grocery-add" data-form="grocery-item"><label class="field-group"><span>${escapeHtml(t('groceryItem'))}</span><input class="input" name="text" maxlength="100" required /></label><label class="field-group"><span>${escapeHtml(t('groceryOffer'))}</span><input class="input" name="offer" maxlength="80" /></label><button class="button button-quiet" type="submit">＋ ${escapeHtml(t('addGroceryItem'))}</button></form>
    <ul class="grocery-items">${items.map(item => `<li class="grocery-row"><label><input type="checkbox" data-action="toggle-grocery-item" data-id="${escapeHtml(item.id)}" ${item.checked ? 'checked' : ''} /><span class="grocery-copy ${item.checked ? 'is-checked' : ''}">${escapeHtml(item.text)}</span></label>${item.offer ? `<small class="grocery-offer">${escapeHtml(item.offer)}</small>` : ''}<button class="icon-button" type="button" data-action="delete-grocery-item" data-id="${escapeHtml(item.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></li>`).join('') || `<li class="grocery-empty">${escapeHtml(t('groceryEmpty'))}</li>`}</ul>
  </div>`;
}

function renderPeople() {
  const allItems = [
    ...state.incomes.map(item => ['incomes', item]), ...state.properties.map(item => ['properties', item]),
    ...state.loans.map(item => ['loans', item]), ...state.shortLoans.map(item => ['shortLoans', item]), ...state.buckets.map(item => ['buckets', item]),
    ...state.smallExpenses.map(item => ['smallExpenses', item])
  ];
  return `${heading('navPeople', 'peopleTitle', 'peopleIntro', '')}<div class="people-layout">
    <div class="people-main"><section class="section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('customGroups'))}</p><h2>${escapeHtml(t('customGroups'))}</h2></div></div>
      <form class="inline-create" data-form="group"><label class="field-group"><span>${escapeHtml(t('groupName'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('groupExamples'))}" /></label><button class="button button-primary" type="submit">＋ ${escapeHtml(t('createGroup'))}</button></form>
      <div class="people-list">${state.groups.map(group => `<div class="person-row"><span class="person-icon">${iconSvg(group.icon)}</span><div class="person-copy"><strong>${escapeHtml(itemDisplayName(group))}</strong><small>${escapeHtml(t('groupPeopleCount', { count: state.members.filter(person => person.groupIds?.includes(group.id)).length }))}</small></div><button class="button button-quiet" data-action="preview-role" data-role="${escapeHtml(group.id)}">${escapeHtml(t('previewView'))}</button><button class="icon-button" data-action="delete-item" data-collection="groups" data-id="${escapeHtml(group.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div>`).join('')}</div>
    </section>
    <section class="section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('people'))}</p><h2>${escapeHtml(t('people'))}</h2></div></div>
      <form class="inline-create" data-form="member"><label class="field-group"><span>${escapeHtml(t('personName'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('personName'))}" /></label><label class="field-group"><span>${escapeHtml(t('memberGroup'))}</span><select class="input" name="groupId"><option value="">${escapeHtml(t('noGroup'))}</option>${state.groups.map(group => `<option value="${escapeHtml(group.id)}">${escapeHtml(itemDisplayName(group))}</option>`).join('')}</select></label><button class="button button-primary" type="submit">＋ ${escapeHtml(t('addPerson'))}</button></form>
      <div class="people-list">${state.members.map(person => `<div class="person-row"><span class="person-icon">${iconSvg(person.icon)}</span><div class="person-copy"><strong>${escapeHtml(itemDisplayName(person))}</strong><small>${escapeHtml((person.groupIds || []).map(id => { const group = state.groups.find(item => item.id === id); return group ? itemDisplayName(group) : ''; }).filter(Boolean).join(', ') || t('noGroup'))}</small></div><button class="button button-quiet" data-action="preview-role" data-role="${escapeHtml(person.id)}">${escapeHtml(t('previewView'))}</button><button class="icon-button" data-action="delete-item" data-collection="members" data-id="${escapeHtml(person.id)}" aria-label="${escapeHtml(t('delete'))}">×</button></div>`).join('')}</div>
    </section>
    <section class="section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('accessMatrix'))}</p><h2>${escapeHtml(t('accessMatrix'))}</h2></div></div><div class="sharing-list">${allItems.filter(([, item]) => canViewerSee(item)).map(([collection, item]) => `<div class="sharing-row"><span>${iconSvg(item.icon || 'record')} ${escapeHtml(itemDisplayName(item))}</span><span class="share-label">${escapeHtml(sharingLabel(item, t))}</span><button class="text-button" data-action="edit-access" data-collection="${escapeHtml(collection)}" data-id="${escapeHtml(item.id)}">${escapeHtml(t('editAccess'))}</button></div>`).join('')}</div></section>
    <section class="section-card"><div class="section-title-row"><div><p class="eyebrow">${escapeHtml(t('cloudSync'))}</p><h2>${escapeHtml(t('cloudSync'))}</h2></div></div><div id="cloudPanel"><p class="muted">${escapeHtml(t('cloudNotConfigured'))}</p></div></section>
    <section class="section-card backup-row"><button class="button button-quiet" data-action="backup"> ${escapeHtml(t('backupData'))}</button><button class="button button-quiet danger-text" data-action="reset">↺ ${escapeHtml(t('resetDemo'))}</button></section>
    <section class="section-card policy-card">${renderLegalPage(state.legalTab || 'privacy')}</section>
  </div><aside class="people-aside"><p class="eyebrow">${escapeHtml(t('navPeople'))}</p><h2>${escapeHtml(t('accessMatrix'))}</h2><p class="muted">${escapeHtml(t('peopleIntro'))}</p></aside></div>`;
}
