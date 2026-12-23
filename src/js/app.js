import { escapeHtml, formatINR, getTotals, iconSvg, itemAccess, itemDisplayName, monthlyIncome } from './access.js';
import {
  getAuthMode,
  getCloudUser,
  getPersistentSessionUser,
  initializeSession,
  isCloudConfigured,
  readLocalState,
  saveLocalState,
  saveState,
  signOutAccount,
  syncCloudNow
} from './db.js';
import {
  applyOneEmiPayment,
  calculateAutoEmi,
  estimateEffectiveAprFromFlat,
  normalizeLoan,
  simulatePrepayment
} from './finance.js';
import { setLanguage, t, translateDom } from './i18n.js';
import { renderLegalDialog } from './legal.js';
import { renderApp, renderScheduleRowsHtml, renderSimulatorResultsHtml } from './render.js';
import {
  clearPinUnlocked,
  getSavedLanguage,
  getSavedTheme,
  hasPinEnabled,
  isPinUnlocked,
  isValidPin,
  removePinForScope,
  saveLanguagePreference,
  saveThemePreference,
  setPinForScope,
  verifyPinForScope
} from './security.js';
import { createPrivateStarterState, DEFAULT_STATE, hydrateState, state, stateSnapshot } from './state.js';

const dialog = document.getElementById('appDialog');
const dialogContent = document.getElementById('dialogContent');
const pinOverlay = document.getElementById('pinLockOverlay');
const pinDots = document.getElementById('pinDots');
const pinUnlockError = document.getElementById('pinUnlockError');

let activeDialog = null;
let accessDraft = null;
let toastTimeout;
let pinEntryBuffer = '';
let pinVerifying = false;
const loanSimState = new Map();

const cloud = { configured: isCloudConfigured(), status: 'local', user: null, detail: '', mode: 'boot', authType: 'demo' };

const ASSET_ICON_MAP = {
  real_estate: 'home',
  fd_rd: 'bank',
  equity: 'chart',
  gold: 'gold',
  cash_bank: 'wallet',
  other: 'record'
};

function getPinScope() {
  return cloud.user?.id || 'demo';
}

function renderContext() {
  return { mode: cloud.mode, authType: cloud.authType, user: cloud.user, pinScope: getPinScope(), simStateMap: loanSimState };
}

function updatePinDots() {
  if (!pinDots) return;
  pinDots.querySelectorAll('.pin-dot').forEach((dot, idx) => {
    dot.classList.toggle('is-filled', idx < pinEntryBuffer.length);
  });
}

function showPinLock() {
  pinEntryBuffer = '';
  pinUnlockError.hidden = true;
  pinUnlockError.textContent = '';
  updatePinDots();
  document.getElementById('authBoot').hidden = true;
  document.getElementById('appFrame').hidden = true;
  pinOverlay.hidden = false;
  translateDom(pinOverlay);
}

function hidePinLock() {
  pinOverlay.hidden = true;
  document.getElementById('appFrame').hidden = false;
}

function activateApp(mode, authType = 'demo') {
  cloud.mode = mode;
  cloud.authType = authType;
  document.getElementById('authBoot').hidden = true;
  const scope = getPinScope();
  if (hasPinEnabled(scope) && !isPinUnlocked(scope)) {
    refresh();
    showPinLock();
    return;
  }
  hidePinLock();
  refresh();
}

function validateHydratedState() {
  if (!['en', 'hi', 'mr'].includes(state.language)) state.language = getSavedLanguage();
  if (!['beige', 'light', 'dark'].includes(state.theme)) state.theme = getSavedTheme();
  setLanguage(state.language);
  document.documentElement.dataset.theme = state.theme;
}

function persist() {
  state.updatedAt = new Date().toISOString();
  saveState(stateSnapshot());
  renderApp(renderContext());
  renderCloudPanel();
  if (activeDialog && activeDialog.type === 'access') drawDialog();
}

function showToast(message, isError = false) {
  const toast = document.getElementById('toast');
  toast.textContent = message;
  toast.classList.toggle('error', isError);
  toast.classList.add('is-visible');
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => toast.classList.remove('is-visible'), 2800);
}

function findItem(collection, id) {
  return (state[collection] || []).find(item => String(item.id) === String(id));
}

function formatDateLabel(date = new Date()) {
  return date.toLocaleDateString(`${state.language || 'en'}-IN`, { month: 'long', year: 'numeric' });
}

function openDialog(type, context = {}) {
  activeDialog = { type, ...context };
  drawDialog();
  if (!dialog.open) dialog.showModal();
  if (type === 'loan') syncLoanDialogPreview();
}

function closeDialog() {
  if (dialog.open) dialog.close();
  activeDialog = null;
  accessDraft = null;
}

function drawDialog() {
  if (!activeDialog) return;
  const { type } = activeDialog;
  if (type === 'income') dialogContent.innerHTML = renderIncomeDialog(activeDialog.item);
  else if (type === 'property') dialogContent.innerHTML = renderPropertyDialog(activeDialog.item);
  else if (type === 'loan') dialogContent.innerHTML = renderLoanDialog(activeDialog.item);
  else if (type === 'bill') dialogContent.innerHTML = renderBillDialog(activeDialog.item);
  else if (type === 'expense') dialogContent.innerHTML = renderExpenseDialog(activeDialog.item);
  else if (type === 'part-payment') dialogContent.innerHTML = renderPartPaymentDialog(activeDialog.item);
  else if (type === 'confirm-delete') dialogContent.innerHTML = renderConfirmDeleteDialog();
  else if (type === 'access') dialogContent.innerHTML = renderAccessDialog();
  else if (type === 'legal') dialogContent.innerHTML = renderLegalDialog(activeDialog.legal || 'privacy');
  else return;
  translateDom(dialogContent);
}

function dialogShell(title, fields, formName, submitLabel = '') {
  return `<div class="dialog-body"><div class="dialog-head"><div><p class="eyebrow">${escapeHtml(t('appName'))}</p><h2>${escapeHtml(title)}</h2></div><button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button></div>
    <form class="dialog-form" data-form="${formName}">${fields}<div class="dialog-actions"><button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button><button class="button button-primary" type="submit">${escapeHtml(submitLabel || t('save'))}</button></div></form></div>`;
}

function renderIncomeDialog(existing = null) {
  const isEdit = Boolean(existing);
  const selectedType = existing?.type || 'direct';
  const nameVal = existing ? itemDisplayName(existing) : '';
  return dialogShell(t(isEdit ? 'editIncome' : 'addIncome'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="name" required value="${escapeHtml(nameVal)}" placeholder="${escapeHtml(t('name'))}" /></label>
    <label class="field-group"><span>${escapeHtml(t('type'))}</span><select class="input" name="type" id="incomeType">
      <option value="direct" ${selectedType === 'direct' ? 'selected' : ''}>${escapeHtml(t('typeDirect'))}</option>
      <option value="rental" ${selectedType === 'rental' ? 'selected' : ''}>${escapeHtml(t('typeRental'))}</option>
      <option value="lending" ${selectedType === 'lending' ? 'selected' : ''}>${escapeHtml(t('typeLending'))}</option>
    </select></label>
    <div class="field-grid income-fields ${selectedType === 'lending' ? '' : 'hidden'}" data-income-fields="lending">
      <label class="field-group"><span>${escapeHtml(t('principalGiven'))}</span><input class="input" name="principal" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.principal) || 0}" /></label>
      <label class="field-group"><span>${escapeHtml(t('monthlyReceived'))}</span><input class="input" name="monthlyAmount" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.monthlyAmount) || 0}" /></label>
    </div>
    <div class="field-grid income-fields ${selectedType === 'rental' ? '' : 'hidden'}" data-income-fields="rental">
      <label class="field-group"><span>${escapeHtml(t('baseRent'))}</span><input class="input" name="baseRent" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.baseRent) || 0}" /></label>
      <label class="field-group"><span>${escapeHtml(t('tenantLight'))}</span><input class="input" name="tenantLightBill" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.tenantLightBill) || 0}" /></label>
    </div>
    <div class="income-fields ${selectedType === 'direct' ? '' : 'hidden'}" data-income-fields="direct">
      <label class="field-group"><span>${escapeHtml(t('monthlyAmount'))}</span><input class="input" name="directAmount" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.monthlyAmount) || 0}" /></label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('notesLabel'))}</span><input class="input" name="notes" maxlength="200" value="${escapeHtml(existing?.notes || '')}" /></label>
  `, 'income');
}

function renderPropertyDialog(existing = null) {
  const isEdit = Boolean(existing);
  const assetType = existing?.assetType || 'real_estate';
  const nameVal = existing ? itemDisplayName(existing) : '';
  const noteVal = existing ? (existing.noteKey ? t(existing.noteKey) : existing.note || '') : '';
  return dialogShell(t(isEdit ? 'editProperty' : 'addProperty'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('assetType'))}</span><select class="input" name="assetType" id="assetTypeSelect">
        <option value="real_estate" ${assetType === 'real_estate' ? 'selected' : ''}>${escapeHtml(t('assetTypeRealEstate'))}</option>
        <option value="fd_rd" ${assetType === 'fd_rd' ? 'selected' : ''}>${escapeHtml(t('assetTypeFdRd'))}</option>
        <option value="equity" ${assetType === 'equity' ? 'selected' : ''}>${escapeHtml(t('assetTypeEquity'))}</option>
        <option value="gold" ${assetType === 'gold' ? 'selected' : ''}>${escapeHtml(t('assetTypeGold'))}</option>
        <option value="cash_bank" ${assetType === 'cash_bank' ? 'selected' : ''}>${escapeHtml(t('assetTypeCashBank'))}</option>
        <option value="other" ${assetType === 'other' ? 'selected' : ''}>${escapeHtml(t('assetTypeOther'))}</option>
      </select></label>
      <label class="field-group"><span>${escapeHtml(t('icon'))}</span><select class="input" name="icon" id="assetIconSelect">
        <option value="home" ${existing?.icon === 'home' ? 'selected' : ''}>${escapeHtml(t('seedFamilyHome'))}</option>
        <option value="building" ${existing?.icon === 'building' ? 'selected' : ''}>${escapeHtml(t('seedRentedProperty'))}</option>
        <option value="land" ${existing?.icon === 'land' ? 'selected' : ''}>${escapeHtml(t('assetTypeRealEstate'))}</option>
        <option value="bank" ${existing?.icon === 'bank' ? 'selected' : ''}>${escapeHtml(t('assetTypeFdRd'))}</option>
        <option value="chart" ${existing?.icon === 'chart' ? 'selected' : ''}>${escapeHtml(t('assetTypeEquity'))}</option>
        <option value="gold" ${existing?.icon === 'gold' ? 'selected' : ''}>${escapeHtml(t('assetTypeGold'))}</option>
        <option value="wallet" ${existing?.icon === 'wallet' ? 'selected' : ''}>${escapeHtml(t('assetTypeCashBank'))}</option>
        <option value="record" ${existing?.icon === 'record' ? 'selected' : ''}>${escapeHtml(t('assetTypeOther'))}</option>
      </select></label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="name" required value="${escapeHtml(nameVal)}" placeholder="${escapeHtml(t('name'))}" /></label>
    <label class="field-group"><span>${escapeHtml(t('propertyValue'))}</span><input class="input" name="value" type="number" min="0" step="1" inputmode="numeric" required value="${Number(existing?.value) || 0}" /></label>
    <label class="field-group"><span>${escapeHtml(t('notesLabel'))}</span><input class="input" name="note" maxlength="200" value="${escapeHtml(noteVal)}" /></label>
  `, 'property');
}

function renderLoanDialog(existing = null) {
  const isEdit = Boolean(existing);
  const loan = existing ? normalizeLoan(existing) : {
    id: '',
    icon: 'home',
    title: '',
    lender: '',
    loanType: 'reducing',
    originalPrincipal: 500000,
    outstandingBalance: 500000,
    annualRate: 9.0,
    tenureMonths: 60,
    compounding: 'monthly',
    startDate: new Date().toISOString().slice(0, 10),
    manualEmi: false,
    monthlyEmi: calculateAutoEmi({ loanType: 'reducing', originalPrincipal: 500000, outstandingBalance: 500000, annualRate: 9.0, tenureMonths: 60, compounding: 'monthly' }),
    notes: ''
  };
  const titleVal = existing ? itemDisplayName(existing) : '';

  return dialogShell(t(isEdit ? 'editLoan' : 'addLoan'), `
    <input type="hidden" name="id" value="${escapeHtml(loan.id)}" />
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('loanName'))}</span><input class="input" name="title" required value="${escapeHtml(titleVal)}" placeholder="${escapeHtml(t('loanName'))}" /></label>
      <label class="field-group"><span>${escapeHtml(t('lenderName'))}</span><input class="input" name="lender" maxlength="100" value="${escapeHtml(loan.lender)}" placeholder="${escapeHtml(t('lenderName'))}" /></label>
    </div>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('loanType'))}</span><select class="input" name="loanType" id="loanTypeInput">
        <option value="reducing" ${loan.loanType === 'reducing' ? 'selected' : ''}>${escapeHtml(t('loanTypeReducing'))}</option>
        <option value="interest_only" ${loan.loanType === 'interest_only' ? 'selected' : ''}>${escapeHtml(t('loanTypeInterestOnly'))}</option>
        <option value="flat" ${loan.loanType === 'flat' ? 'selected' : ''}>${escapeHtml(t('loanTypeFlat'))}</option>
      </select></label>
      <label class="field-group"><span>${escapeHtml(t('icon'))}</span><select class="input" name="icon">
        <option value="home" ${loan.icon === 'home' ? 'selected' : ''}>${escapeHtml(t('seedHouseLoan'))}</option>
        <option value="hand" ${loan.icon === 'hand' ? 'selected' : ''}>${escapeHtml(t('loanTypeInterestOnly'))}</option>
        <option value="vehicle" ${loan.icon === 'vehicle' ? 'selected' : ''}>${escapeHtml(t('seedVehicleLoan'))}</option>
        <option value="device" ${loan.icon === 'device' ? 'selected' : ''}>${escapeHtml(t('seedGadgetLoan'))}</option>
        <option value="bank" ${loan.icon === 'bank' ? 'selected' : ''}>${escapeHtml(t('lenderName'))}</option>
        <option value="wallet" ${loan.icon === 'wallet' ? 'selected' : ''}>${escapeHtml(t('assetTypeOther'))}</option>
      </select></label>
    </div>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('originalPrincipal'))}</span><input class="input" name="originalPrincipal" id="loanPrincipalInput" type="number" min="0" step="1" inputmode="numeric" required value="${loan.originalPrincipal}" /></label>
      <label class="field-group"><span>${escapeHtml(t('outstandingBalance'))}</span><input class="input" name="outstandingBalance" id="loanBalanceInput" type="number" min="0" step="1" inputmode="numeric" required value="${loan.outstandingBalance}" /></label>
    </div>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('annualRate'))}</span><input class="input" name="annualRate" id="loanRateInput" type="number" min="0" max="100" step="0.01" inputmode="decimal" required value="${loan.annualRate}" /></label>
      <label class="field-group"><span>${escapeHtml(t('tenureMonths'))}</span><input class="input" name="tenureMonths" id="loanTenureInput" type="number" min="1" max="600" step="1" inputmode="numeric" required value="${loan.tenureMonths}" /></label>
    </div>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('compounding'))}</span><select class="input" name="compounding" id="loanCompoundingInput">
        <option value="monthly" ${loan.compounding === 'monthly' ? 'selected' : ''}>${escapeHtml(t('compoundingMonthly'))}</option>
        <option value="quarterly" ${loan.compounding === 'quarterly' ? 'selected' : ''}>${escapeHtml(t('compoundingQuarterly'))}</option>
        <option value="annually" ${loan.compounding === 'annually' ? 'selected' : ''}>${escapeHtml(t('compoundingAnnually'))}</option>
      </select></label>
      <label class="field-group"><span>${escapeHtml(t('startDate'))}</span><input class="input" name="startDate" type="date" value="${escapeHtml(loan.startDate)}" /></label>
    </div>
    <div class="emi-calc-box">
      <p class="emi-calc-line" id="loanAutoEmiPreview"></p>
      <p class="apr-note" id="loanFlatAprPreview" hidden></p>
      <label class="check-row compact-check-row">
        <span>${escapeHtml(t('manualEmiToggle'))}</span>
        <input type="checkbox" name="manualEmi" id="loanManualEmiToggle" ${loan.manualEmi ? 'checked' : ''} />
      </label>
      <label class="field-group">
        <span>${escapeHtml(t('loanSummary'))} (₹)</span>
        <input class="input money-input" name="monthlyEmi" id="loanEmiInput" type="number" min="0" step="1" inputmode="numeric" value="${loan.monthlyEmi}" ${loan.manualEmi ? '' : 'readonly'} />
      </label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('notesLabel'))}</span><input class="input" name="notes" maxlength="240" value="${escapeHtml(loan.notes)}" /></label>
  `, 'loan');
}

function renderBillDialog(existing = null) {
  const isEdit = Boolean(existing);
  const nameVal = existing ? itemDisplayName(existing) : '';
  const iconVal = existing?.icon || 'record';
  return dialogShell(t(isEdit ? 'editBill' : 'addBill'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="name" required value="${escapeHtml(nameVal)}" placeholder="${escapeHtml(t('name'))}" /></label>
      <label class="field-group"><span>${escapeHtml(t('icon'))}</span><select class="input" name="icon">
        <option value="basket" ${iconVal === 'basket' ? 'selected' : ''}>${escapeHtml(t('branchGroceries'))}</option>
        <option value="bolt" ${iconVal === 'bolt' ? 'selected' : ''}>${escapeHtml(t('branchElectricity'))}</option>
        <option value="flame" ${iconVal === 'flame' ? 'selected' : ''}>${escapeHtml(t('branchGas'))}</option>
        <option value="vehicle" ${iconVal === 'vehicle' ? 'selected' : ''}>${escapeHtml(t('branchFuel'))}</option>
        <option value="medical" ${iconVal === 'medical' ? 'selected' : ''}>${escapeHtml(t('branchMedical'))}</option>
        <option value="wallet" ${iconVal === 'wallet' ? 'selected' : ''}>${escapeHtml(t('branchAllowance'))}</option>
        <option value="activity" ${iconVal === 'activity' ? 'selected' : ''}>${escapeHtml(t('gymDiet'))}</option>
        <option value="record" ${iconVal === 'record' ? 'selected' : ''}>${escapeHtml(t('assetTypeOther'))}</option>
      </select></label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('amount'))}</span><input class="input money-input" name="amount" type="number" min="0" step="1" inputmode="numeric" required value="${Number(existing?.amount) || 0}" /></label>
    <label class="field-group"><span>${escapeHtml(t('notesLabel'))}</span><input class="input" name="notes" maxlength="200" value="${escapeHtml(existing?.notes || '')}" /></label>
  `, 'bill');
}

function renderExpenseDialog(existing = null) {
  const nameVal = existing ? itemDisplayName(existing) : '';
  return dialogShell(t('editExpense'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <label class="field-group"><span>${escapeHtml(t('expenseName'))}</span><input class="input" name="name" required value="${escapeHtml(nameVal)}" /></label>
    <label class="field-group"><span>${escapeHtml(t('expenseAmount'))}</span><input class="input money-input" name="amount" type="number" min="0" step="1" inputmode="numeric" required value="${Number(existing?.amount) || 0}" /></label>
  `, 'expense-edit');
}

function renderPartPaymentDialog(existing) {
  const loan = normalizeLoan(existing);
  return dialogShell(t('partPaymentTitle'), `
    <input type="hidden" name="id" value="${escapeHtml(loan.id)}" />
    <p class="muted">${escapeHtml(itemDisplayName(loan))} · ${escapeHtml(t('remainingBalance'))}: <strong class="money">${formatINR(loan.outstandingBalance)}</strong></p>
    <label class="field-group"><span>${escapeHtml(t('partPaymentAmount'))}</span><input class="input money-input" name="amount" type="number" min="1" max="${Math.max(1, loan.outstandingBalance)}" step="1" inputmode="numeric" required value="${Math.min(10000, loan.outstandingBalance)}" /></label>
  `, 'part-payment', t('save'));
}

function renderConfirmDeleteDialog() {
  const { label } = activeDialog;
  return `<div class="dialog-body">
    <div class="dialog-head">
      <div><p class="eyebrow">${escapeHtml(t('appName'))}</p><h2>${escapeHtml(t('confirmDeleteTitle'))}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button>
    </div>
    <p class="confirm-copy">${escapeHtml(t('confirmDeleteMessage', { name: label || '' }))}</p>
    <div class="dialog-actions">
      <button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button>
      <button class="button button-danger" type="button" data-action="confirm-delete-now">${iconSvg('trash')} ${escapeHtml(t('delete'))}</button>
    </div>
  </div>`;
}

function renderAccessDialog() {
  const item = findItem(activeDialog.collection, activeDialog.id);
  if (!item) return '';
  if (!accessDraft) accessDraft = { ...itemAccess(item), groups: [...itemAccess(item).groups], members: [...itemAccess(item).members] };
  const groupRows = state.groups.map(group => `<label class="check-row"><span>${iconSvg(group.icon)} ${escapeHtml(itemDisplayName(group))}</span><input type="checkbox" data-access-group="${escapeHtml(group.id)}" ${accessDraft.groups.includes(group.id) ? 'checked' : ''} ${accessDraft.private ? 'disabled' : ''} /></label>`).join('') || `<p class="muted">${escapeHtml(t('noItems'))}</p>`;
  const memberRows = state.members.map(member => `<label class="check-row"><span>${iconSvg(member.icon)} ${escapeHtml(itemDisplayName(member))}</span><input type="checkbox" data-access-member="${escapeHtml(member.id)}" ${accessDraft.members.includes(member.id) ? 'checked' : ''} ${accessDraft.private ? 'disabled' : ''} /></label>`).join('') || `<p class="muted">${escapeHtml(t('noItems'))}</p>`;
  return `<div class="dialog-body"><div class="dialog-head"><div><p class="eyebrow">${escapeHtml(t('editAccess'))}</p><h2>${escapeHtml(itemDisplayName(item))}</h2></div><button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button></div>
    <div class="access-options"><label class="check-row access-option-private"><span>${escapeHtml(t('privateAccess'))}</span><input type="checkbox" data-access-private ${accessDraft.private ? 'checked' : ''} /></label><h3>${escapeHtml(t('shareGroups'))}</h3>${groupRows}<h3>${escapeHtml(t('sharePeople'))}</h3>${memberRows}</div>
    <div class="dialog-actions"><button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button><button class="button button-primary" type="button" data-action="save-access">${escapeHtml(t('saveAccess'))}</button></div></div>`;
}

function syncLoanDialogPreview() {
  const form = dialogContent.querySelector('form[data-form="loan"]');
  if (!form) return;
  const loanType = form.elements.loanType?.value || 'reducing';
  const originalPrincipal = Number(form.elements.originalPrincipal?.value) || 0;
  const outstandingBalance = Number(form.elements.outstandingBalance?.value) || 0;
  const annualRate = Number(form.elements.annualRate?.value) || 0;
  const tenureMonths = Math.max(1, Number(form.elements.tenureMonths?.value) || 1);
  const compounding = form.elements.compounding?.value || 'monthly';
  const manual = Boolean(form.elements.manualEmi?.checked);

  const autoEmi = calculateAutoEmi({ loanType, originalPrincipal, outstandingBalance, annualRate, tenureMonths, compounding });
  const previewEl = document.getElementById('loanAutoEmiPreview');
  const emiInput = document.getElementById('loanEmiInput');
  const aprEl = document.getElementById('loanFlatAprPreview');

  if (previewEl) previewEl.textContent = t('autoEmiNote', { emi: formatINR(autoEmi) });
  if (emiInput) {
    emiInput.readOnly = !manual;
    if (!manual) emiInput.value = autoEmi;
  }
  if (aprEl) {
    if (loanType === 'flat' && originalPrincipal > 0) {
      const pmt = manual ? (Number(emiInput?.value) || autoEmi) : autoEmi;
      const eff = estimateEffectiveAprFromFlat(originalPrincipal, pmt, tenureMonths);
      aprEl.textContent = t('effectiveAprNote', { rate: eff.toFixed(1) });
      aprEl.hidden = false;
    } else {
      aprEl.hidden = true;
    }
  }
}

function updateLoanSimulatorDom(loanId) {
  const rawLoan = findItem('loans', loanId);
  if (!rawLoan) return;
  const loan = normalizeLoan(rawLoan);
  const simState = loanSimState.get(String(loanId)) || { extraMonthly: 0, mode: 'tenure' };
  const effectiveMode = loan.loanType === 'reducing' ? simState.mode : 'tenure';
  const simResult = simulatePrepayment(loan, { extraMonthly: simState.extraMonthly, mode: effectiveMode });

  const readout = document.querySelector(`[data-sim-readout="${loanId}"]`);
  if (readout) readout.textContent = `+${formatINR(simState.extraMonthly)}/mo`;

  const resultsContainer = document.querySelector(`[data-sim-results="${loanId}"]`);
  if (resultsContainer) resultsContainer.innerHTML = renderSimulatorResultsHtml(simResult, loan);

  const noteEl = document.querySelector(`[data-sim-note="${loanId}"]`);
  if (noteEl) {
    const noteText = loan.loanType === 'interest_only'
      ? t('prepayBulletNote')
      : loan.loanType === 'flat'
        ? t('prepayFlatNote')
        : effectiveMode === 'reduce_emi' && simState.extraMonthly > 0
          ? t('prepayRecastBasis', { lump: formatINR(simResult.lumpSumEquivalent) })
          : '';
    noteEl.textContent = noteText;
    noteEl.hidden = !noteText;
  }

  const tbody = document.querySelector(`[data-sim-schedule="${loanId}"]`);
  if (tbody) tbody.innerHTML = renderScheduleRowsHtml(simResult.simulated.schedule);
}

function updateAccessDraft(target) {
  if (!accessDraft) return;
  if (target.matches('[data-access-private]')) {
    accessDraft.private = target.checked;
    if (target.checked) { accessDraft.groups = []; accessDraft.members = []; }
  } else if (target.matches('[data-access-group]')) {
    accessDraft.private = false;
    const groupId = target.dataset.accessGroup;
    accessDraft.groups = target.checked ? [...new Set([...accessDraft.groups, groupId])] : accessDraft.groups.filter(id => id !== groupId);
  } else if (target.matches('[data-access-member]')) {
    accessDraft.private = false;
    const memberId = target.dataset.accessMember;
    accessDraft.members = target.checked ? [...new Set([...accessDraft.members, memberId])] : accessDraft.members.filter(id => id !== memberId);
  }
  drawDialog();
}

function saveAccess() {
  const item = findItem(activeDialog.collection, activeDialog.id);
  if (!item || !accessDraft) return;
  item.sharedWith = { private: Boolean(accessDraft.private), groups: [...accessDraft.groups], members: [...accessDraft.members] };
  closeDialog();
  persist();
}

function setAmount(collection, id, field, rawValue) {
  const item = findItem(collection, id);
  if (!item) return;
  if (field === 'name') {
    item.name = String(rawValue).trim();
    delete item.nameKey;
  } else {
    const amount = Number(rawValue);
    if (!Number.isFinite(amount) || amount < 0) {
      showToast(t('invalidAmount'), true);
      return;
    }
    item[field] = amount;
  }
  if (collection === 'incomes' && item.type === 'rental') {
    item.monthlyAmount = (Number(item.baseRent) || 0) + (Number(item.tenantLightBill) || 0);
  }
  persist();
}

function stepAmount(button) {
  const { collection, id, field } = button.dataset;
  const item = findItem(collection, id);
  if (!item) return;
  setAmount(collection, id, field, Math.max(0, (Number(item[field]) || 0) + Number(button.dataset.step || 0)));
}

function requestDeleteItem(collection, id) {
  const item = findItem(collection, id);
  const label = item ? (itemDisplayName(item) || item.month || '') : '';
  openDialog('confirm-delete', { collection, id, label });
}

function executeDelete(collection, id) {
  if (collection === 'groups') {
    state.groups = state.groups.filter(group => group.id !== id);
    state.members.forEach(person => { person.groupIds = (person.groupIds || []).filter(groupId => groupId !== id); });
    [...state.incomes, ...state.properties, ...state.loans, ...state.shortLoans, ...state.buckets, ...state.smallExpenses].forEach(item => {
      const access = itemAccess(item);
      item.sharedWith = { private: access.private, groups: access.groups.filter(groupId => groupId !== id), members: [...access.members] };
    });
    if (state.viewerRole === id) state.viewerRole = 'self';
  } else if (collection === 'members') {
    state.members = state.members.filter(member => member.id !== id);
    [...state.incomes, ...state.properties, ...state.loans, ...state.shortLoans, ...state.buckets, ...state.smallExpenses].forEach(item => {
      const access = itemAccess(item);
      item.sharedWith = { private: access.private, groups: [...access.groups], members: access.members.filter(memberId => memberId !== id) };
    });
    if (state.viewerRole === id) state.viewerRole = 'self';
  } else {
    state[collection] = (state[collection] || []).filter(item => String(item.id) !== String(id));
    if (collection === 'loans') loanSimState.delete(String(id));
  }
  closeDialog();
  persist();
  showToast(t('deletedToast'));
}

function saveIncomeForm(form) {
  const values = new FormData(form);
  const existingId = String(values.get('id') || '').trim();
  const type = String(values.get('type') || 'direct');
  const name = String(values.get('name') || '').trim();
  const principal = Math.max(0, Number(values.get('principal')) || 0);
  const baseRent = Math.max(0, Number(values.get('baseRent')) || 0);
  const tenantLightBill = Math.max(0, Number(values.get('tenantLightBill')) || 0);
  const monthlyAmount = type === 'rental'
    ? baseRent + tenantLightBill
    : type === 'lending'
      ? Math.max(0, Number(values.get('monthlyAmount')) || 0)
      : Math.max(0, Number(values.get('directAmount')) || 0);
  const notes = String(values.get('notes') || '').trim();

  if (existingId) {
    const existing = findItem('incomes', existingId);
    if (existing) {
      delete existing.nameKey;
      Object.assign(existing, { name, type, principal, baseRent, tenantLightBill, monthlyAmount, notes });
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.incomes.unshift({ id, name, type, principal, baseRent, tenantLightBill, monthlyAmount, notes, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function savePropertyForm(form) {
  const values = new FormData(form);
  const existingId = String(values.get('id') || '').trim();
  const assetType = String(values.get('assetType') || 'real_estate');
  const icon = String(values.get('icon') || ASSET_ICON_MAP[assetType] || 'home');
  const name = String(values.get('name') || '').trim();
  const note = String(values.get('note') || '').trim();
  const value = Math.max(0, Number(values.get('value')) || 0);

  if (existingId) {
    const existing = findItem('properties', existingId);
    if (existing) {
      delete existing.nameKey;
      delete existing.noteKey;
      Object.assign(existing, { assetType, icon, name, note, value });
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.properties.unshift({ id, assetType, icon, name, note, value, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function saveLoanForm(form) {
  const values = new FormData(form);
  const existingId = String(values.get('id') || '').trim();
  const loanType = String(values.get('loanType') || 'reducing');
  const compounding = String(values.get('compounding') || 'monthly');
  const originalPrincipal = Math.max(0, Number(values.get('originalPrincipal')) || 0);
  const outstandingBalance = Math.max(0, Number(values.get('outstandingBalance')) || 0);
  const annualRate = Math.max(0, Number(values.get('annualRate')) || 0);
  const tenureMonths = Math.max(1, Math.round(Number(values.get('tenureMonths')) || 60));
  const manualEmi = Boolean(form.elements.manualEmi?.checked);
  const autoEmi = calculateAutoEmi({ loanType, originalPrincipal, outstandingBalance, annualRate, tenureMonths, compounding });
  const monthlyEmi = manualEmi ? Math.max(0, Math.round(Number(values.get('monthlyEmi')) || 0)) : autoEmi;

  const payload = {
    icon: String(values.get('icon') || 'home'),
    title: String(values.get('title') || '').trim(),
    lender: String(values.get('lender') || '').trim(),
    loanType,
    compounding,
    originalPrincipal,
    outstandingBalance,
    totalNeeded: originalPrincipal,
    amountPaid: Math.max(0, originalPrincipal - outstandingBalance),
    annualRate,
    tenureMonths,
    manualEmi,
    monthlyEmi,
    startDate: String(values.get('startDate') || '').trim(),
    notes: String(values.get('notes') || '').trim()
  };

  if (existingId) {
    const existing = findItem('loans', existingId);
    if (existing) {
      delete existing.nameKey;
      Object.assign(existing, payload);
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.loans.unshift({ id, ...payload, open: true, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function saveBillForm(form) {
  const values = new FormData(form);
  const existingId = String(values.get('id') || '').trim();
  const name = String(values.get('name') || '').trim();
  const icon = String(values.get('icon') || 'record');
  const amount = Math.max(0, Number(values.get('amount')) || 0);
  const notes = String(values.get('notes') || '').trim();

  if (existingId) {
    const existing = findItem('buckets', existingId);
    if (existing) {
      delete existing.nameKey;
      Object.assign(existing, { name, icon, amount, notes });
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.buckets.push({ id, icon, name, amount, notes, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function saveExpenseEditForm(form) {
  const values = new FormData(form);
  const existing = findItem('smallExpenses', values.get('id'));
  if (!existing) return;
  delete existing.nameKey;
  existing.name = String(values.get('name') || '').trim();
  existing.amount = Math.max(0, Number(values.get('amount')) || 0);
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function savePartPaymentForm(form) {
  const values = new FormData(form);
  const existing = findItem('loans', values.get('id'));
  if (!existing) return;
  const amount = Math.max(0, Number(values.get('amount')) || 0);
  const norm = normalizeLoan(existing);
  const applied = Math.min(norm.outstandingBalance, amount);
  existing.outstandingBalance = Math.max(0, Math.round(norm.outstandingBalance - applied));
  existing.amountPaid = Math.max(0, Math.round(norm.originalPrincipal - existing.outstandingBalance));
  if (!norm.manualEmi && norm.loanType === 'interest_only') {
    existing.monthlyEmi = calculateAutoEmi({ ...norm, outstandingBalance: existing.outstandingBalance });
  }
  closeDialog();
  persist();
  showToast(t('partPaymentApplied', { amount: formatINR(applied) }));
}

async function handlePinForm(formType, form) {
  const values = new FormData(form);
  const scope = getPinScope();
  const newPin = String(values.get('newPin') || '').trim();
  const confirmPin = String(values.get('confirmPin') || '').trim();
  if (!isValidPin(newPin) || !isValidPin(confirmPin)) {
    showToast(t('pinInvalid'), true);
    return;
  }
  if (newPin !== confirmPin) {
    showToast(t('pinMismatch'), true);
    return;
  }
  if (formType === 'pin-change') {
    const currentPin = String(values.get('currentPin') || '').trim();
    const valid = await verifyPinForScope(scope, currentPin);
    if (!valid) {
      showToast(t('pinWrongCurrent'), true);
      return;
    }
  }
  try {
    await setPinForScope(scope, newPin);
    form.reset();
    refresh();
    showToast(t('pinSaved'));
  } catch (error) {
    showToast(error.message || t('authFailed'), true);
  }
}

async function handlePinDigitInput(digit) {
  if (pinVerifying || pinEntryBuffer.length >= 4) return;
  pinEntryBuffer += digit;
  pinUnlockError.hidden = true;
  updatePinDots();
  if (pinEntryBuffer.length === 4) {
    pinVerifying = true;
    const ok = await verifyPinForScope(getPinScope(), pinEntryBuffer);
    pinVerifying = false;
    if (ok) {
      pinEntryBuffer = '';
      hidePinLock();
      refresh();
    } else {
      pinEntryBuffer = '';
      updatePinDots();
      pinUnlockError.textContent = t('pinUnlockError');
      pinUnlockError.hidden = false;
    }
  }
}

function handleFormSubmit(form) {
  const formType = form.dataset.form;
  if (formType === 'income') return saveIncomeForm(form);
  if (formType === 'property') return savePropertyForm(form);
  if (formType === 'loan') return saveLoanForm(form);
  if (formType === 'bill') return saveBillForm(form);
  if (formType === 'expense-edit') return saveExpenseEditForm(form);
  if (formType === 'part-payment') return savePartPaymentForm(form);
  if (formType === 'pin-enable' || formType === 'pin-change') return handlePinForm(formType, form);

  const values = new FormData(form);
  if (formType === 'group') {
    const name = String(values.get('name') || '').trim();
    if (!name) return showToast(t('enterGroupName'), true);
    state.groups.push({ id: `grp_${Date.now()}`, name, icon: 'home' });
    form.reset(); persist(); return;
  }
  if (formType === 'member') {
    const name = String(values.get('name') || '').trim();
    if (!name) return showToast(t('enterPersonName'), true);
    const groupId = String(values.get('groupId') || '');
    state.members.push({ id: `mem_${Date.now()}`, name, icon: 'person', groupIds: groupId ? [groupId] : [] });
    form.reset(); persist(); return;
  }
  if (formType === 'small-expense') {
    state.smallExpenses.unshift({ id: Date.now(), name: String(values.get('name') || '').trim(), amount: Math.max(0, Number(values.get('amount')) || 0), sharedWith: { private: false, groups: ['grp_family'], members: [] } });
    form.reset(); persist(); return;
  }
  if (formType === 'grocery-item') {
    const groceries = state.buckets.find(bucket => bucket.householdKey === 'groceries');
    if (!groceries) return;
    groceries.items = Array.isArray(groceries.items) ? groceries.items : [];
    groceries.items.unshift({ id: `grocery_${Date.now()}`, text: String(values.get('text') || '').trim(), offer: String(values.get('offer') || '').trim(), checked: false });
    form.reset(); persist(); return;
  }
  if (formType === 'short-loan') {
    const direction = String(values.get('direction') || 'given');
    state.shortLoans.unshift({
      id: Date.now(),
      personName: String(values.get('personName') || '').trim(),
      amount: Math.max(1, Number(values.get('amount')) || 0),
      direction: direction === 'borrowed' ? 'borrowed' : 'given',
      dueDate: String(values.get('dueDate') || ''),
      notes: String(values.get('notes') || '').trim(),
      settledAt: null,
      sharedWith: { private: false, groups: ['grp_family'], members: [] }
    });
    form.reset(); persist(); return;
  }
  if (formType === 'history') {
    const totals = getTotals(false);
    const rental = state.incomes.find(income => income.type === 'rental');
    const light = state.buckets.find(bucket => bucket.householdKey === 'electricity');
    const gas = state.buckets.find(bucket => bucket.householdKey === 'gas');
    state.monthlyHistory.unshift({
      id: Date.now(),
      month: String(values.get('month') || '').trim() || formatDateLabel(),
      tenantRentPlusLight: rental ? monthlyIncome(rental) : 0,
      homeLightBill: light?.amount || 0,
      homeGasBill: gas?.amount || 0,
      netSaved: totals.netSaved,
      sharedWith: { private: false, groups: ['grp_family'], members: [] }
    });
    persist();
  }
}

function renderCloudPanel() {
  const panel = document.getElementById('cloudPanel');
  if (!panel) return;
  const user = cloud.user || getCloudUser();
  if (user) {
    const email = user.email || '';
    const isCloud = getAuthMode() === 'cloud';
    const label = isCloud ? t('cloudSignedIn', { email }) : t('localSignedIn', { email });
    const statusLine = isCloud
      ? (cloud.status === 'syncing' ? t('cloudSyncing') : cloud.status === 'error' ? cloud.detail : t('cloudSynced'))
      : t('cloudNotConfigured');
    panel.innerHTML = `<div class="cloud-panel">
      <p><strong>${escapeHtml(label)}</strong></p>
      <p class="cloud-status ${cloud.status === 'error' ? 'cloud-error' : ''}">${escapeHtml(statusLine)}</p>
      <div class="settings-actions-row">
        <button class="button button-quiet danger-text" type="button" data-action="cloud-signout">${iconSvg('logout')} ${escapeHtml(t('signOut'))}</button>
      </div>
    </div>`;
    return;
  }
  panel.innerHTML = `<div class="cloud-panel">
    <p>${escapeHtml(t('demoSessionNote'))}</p>
    <p class="muted">${escapeHtml(cloud.configured ? t('cloudConfigured') : t('cloudNotConfigured'))}</p>
    <div class="settings-actions-row">
      <a class="button button-primary" href="./login.html">${escapeHtml(t('ownerSignIn'))}</a>
    </div>
  </div>`;
}

function onCloudStatus(status, detail = '') {
  cloud.status = status;
  cloud.detail = detail;
  if (status === 'signed-out') cloud.user = null;
  renderCloudPanel();
}

function refresh() {
  renderApp(renderContext());
  renderCloudPanel();
}

function setPage(page) {
  state.activePage = page;
  persist();
  document.getElementById('appContent')?.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setLanguagePreference(language) {
  state.language = language;
  state.updatedAt = new Date().toISOString();
  saveLanguagePreference(language);
  setLanguage(language);
  saveState(stateSnapshot());
  refresh();
  if (activeDialog) drawDialog();
}

function handleAction(action, target) {
  if (action === 'go-settings') return setPage('settings');
  if (action === 'add-income') return openDialog('income');
  if (action === 'edit-income') return openDialog('income', { item: findItem('incomes', target.dataset.id) });
  if (action === 'add-property') return openDialog('property');
  if (action === 'edit-property') return openDialog('property', { item: findItem('properties', target.dataset.id) });
  if (action === 'add-loan') return openDialog('loan');
  if (action === 'edit-loan') return openDialog('loan', { item: findItem('loans', target.dataset.id) });
  if (action === 'add-bill') return openDialog('bill');
  if (action === 'edit-bill') return openDialog('bill', { item: findItem('buckets', target.dataset.id) });
  if (action === 'edit-expense') return openDialog('expense', { item: findItem('smallExpenses', target.dataset.id) });
  if (action === 'part-payment') return openDialog('part-payment', { item: findItem('loans', target.dataset.id) });
  if (action === 'close-dialog') return closeDialog();
  if (action === 'confirm-delete-now') return executeDelete(activeDialog?.collection, activeDialog?.id);
  if (action === 'edit-access') return openDialog('access', { collection: target.dataset.collection, id: target.dataset.id });
  if (action === 'save-access') return saveAccess();
  if (action === 'step-value') return stepAmount(target);
  if (action === 'edit-value') return;
  if (action === 'delete-item') return requestDeleteItem(target.dataset.collection, target.dataset.id);
  if (action === 'settle-short-loan') {
    const item = findItem('shortLoans', target.dataset.id);
    if (item && !item.settledAt) { item.settledAt = new Date().toISOString(); persist(); }
    return;
  }
  if (action === 'toggle-loan') {
    const loan = findItem('loans', target.dataset.id);
    if (loan) { loan.open = !loan.open; persist(); }
    return;
  }
  if (action === 'emi-paid') {
    const loan = findItem('loans', target.dataset.id);
    if (loan) {
      const updated = applyOneEmiPayment(loan);
      loan.outstandingBalance = updated.outstandingBalance;
      loan.amountPaid = updated.amountPaid;
      persist();
      showToast(t('emiLoggedToast', { principal: formatINR(updated.principalPaid), interest: formatINR(updated.interestPaid) }));
    }
    return;
  }
  if (action === 'sim-mode') {
    const id = String(target.dataset.id);
    const mode = target.dataset.mode === 'reduce_emi' ? 'reduce_emi' : 'tenure';
    const current = loanSimState.get(id) || { extraMonthly: 0, mode: 'tenure' };
    loanSimState.set(id, { ...current, mode });
    const container = target.closest('.segmented');
    container?.querySelectorAll('[data-action="sim-mode"]').forEach(btn => {
      btn.classList.toggle('is-selected', btn === target);
    });
    updateLoanSimulatorDom(id);
    return;
  }
  if (action === 'preview-role') { state.viewerRole = target.dataset.role; state.activePage = 'overview'; persist(); return; }
  if (action === 'admin-view') { state.viewerRole = 'self'; persist(); return; }
  if (action === 'text-size') { state.largeText = !state.largeText; persist(); return; }
  if (action === 'legal-modal') return openDialog('legal', { legal: target.dataset.legal || 'privacy' });
  if (action === 'backup') return downloadBackup();
  if (action === 'reset') return resetLedger();
  if (action === 'cloud-signout') return signOut();
  if (action === 'forgot-pin-logout') return signOut(true);
  if (action === 'lock-now') {
    clearPinUnlocked(getPinScope());
    showPinLock();
    return;
  }
  if (action === 'remove-pin') {
    if (!window.confirm(t('pinRemove') + '?')) return;
    removePinForScope(getPinScope());
    refresh();
    showToast(t('pinRemoved'));
    return;
  }
  if (action === 'delete-grocery-item') {
    const groceries = state.buckets.find(bucket => bucket.householdKey === 'groceries');
    if (groceries) groceries.items = (groceries.items || []).filter(item => String(item.id) !== String(target.dataset.id));
    persist();
  }
}

function downloadBackup() {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'pribudget-backup.json';
  anchor.click();
  URL.revokeObjectURL(url);
  showToast(t('backupSuccess'));
}

function resetLedger() {
  if (!window.confirm(t(cloud.mode === 'private' ? 'clearPrivateData' : 'confirmReset'))) return;
  if (cloud.mode === 'private') Object.assign(state, createPrivateStarterState());
  else Object.assign(state, structuredClone(DEFAULT_STATE));
  loanSimState.clear();
  state.updatedAt = new Date().toISOString();
  saveState(stateSnapshot());
  setLanguage(state.language);
  refresh();
  showToast(t(cloud.mode === 'private' ? 'privateLedgerCleared' : 'resetDemo'));
}

async function signOut(clearPin = false) {
  try {
    const scope = getPinScope();
    if (clearPin) removePinForScope(scope);
    else clearPinUnlocked(scope);
    await signOutAccount();
    cloud.user = null;
    location.replace('./login.html');
  } catch (error) {
    showToast(error.message || 'Log out failed.', true);
  }
}

document.addEventListener('click', event => {
  const digitButton = event.target.closest('[data-pin-digit]');
  if (digitButton) {
    handlePinDigitInput(digitButton.dataset.pinDigit);
    return;
  }
  const pinAction = event.target.closest('[data-pin-action]');
  if (pinAction) {
    if (pinAction.dataset.pinAction === 'clear') pinEntryBuffer = '';
    else if (pinAction.dataset.pinAction === 'backspace') pinEntryBuffer = pinEntryBuffer.slice(0, -1);
    updatePinDots();
    return;
  }
  const pageButton = event.target.closest('[data-page]');
  if (pageButton) {
    event.preventDefault();
    setPage(pageButton.dataset.page);
    return;
  }
  const languageButton = event.target.closest('[data-language]');
  if (languageButton) {
    setLanguagePreference(languageButton.dataset.language);
    return;
  }
  const themeButton = event.target.closest('[data-theme-choice]');
  if (themeButton) {
    state.theme = themeButton.dataset.themeChoice;
    saveThemePreference(state.theme);
    persist();
    return;
  }
  const target = event.target.closest('[data-action]');
  if (target) handleAction(target.dataset.action, target);
});

document.addEventListener('keydown', event => {
  if (pinOverlay.hidden) return;
  if (/^\d$/.test(event.key)) {
    event.preventDefault();
    handlePinDigitInput(event.key);
  } else if (event.key === 'Backspace') {
    event.preventDefault();
    pinEntryBuffer = pinEntryBuffer.slice(0, -1);
    updatePinDots();
  } else if (event.key === 'Escape') {
    event.preventDefault();
    pinEntryBuffer = '';
    updatePinDots();
  }
});

document.addEventListener('input', event => {
  const target = event.target;
  if (target.matches('[data-sim-slider]')) {
    const id = String(target.dataset.simSlider);
    const extraMonthly = Math.max(0, Number(target.value) || 0);
    const current = loanSimState.get(id) || { extraMonthly: 0, mode: 'tenure' };
    loanSimState.set(id, { ...current, extraMonthly });
    updateLoanSimulatorDom(id);
    return;
  }
  if (target.closest('form[data-form="loan"]')) {
    syncLoanDialogPreview();
  }
});

document.addEventListener('change', event => {
  const target = event.target;
  if (target.matches('[data-action="toggle-grocery-item"]')) {
    const groceries = state.buckets.find(bucket => bucket.householdKey === 'groceries');
    const item = groceries?.items?.find(entry => String(entry.id) === String(target.dataset.id));
    if (item) { item.checked = target.checked; persist(); }
    return;
  }
  if (target.id === 'viewerSelect') { state.viewerRole = target.value; persist(); return; }
  if (target.matches('[data-access-private], [data-access-group], [data-access-member]')) { updateAccessDraft(target); return; }
  if (target.matches('[data-action="edit-value"]')) setAmount(target.dataset.collection, target.dataset.id, target.dataset.field, target.value);
  if (target.id === 'incomeType') {
    const selected = target.value;
    dialogContent.querySelectorAll('[data-income-fields]').forEach(section => section.classList.toggle('hidden', section.dataset.incomeFields !== selected));
  }
  if (target.id === 'assetTypeSelect') {
    const iconSelect = document.getElementById('assetIconSelect');
    if (iconSelect && ASSET_ICON_MAP[target.value]) iconSelect.value = ASSET_ICON_MAP[target.value];
  }
  if (target.closest('form[data-form="loan"]')) {
    syncLoanDialogPreview();
  }
});

function validateForm(form) {
  for (const input of form.querySelectorAll('input[type="number"]')) {
    if (input.value === '' && !input.required) continue;
    const amount = Number(input.value);
    const minimum = Number(input.min || 0);
    input.setCustomValidity(!Number.isFinite(amount) || amount < minimum ? t('invalidAmount') : '');
  }
  for (const input of form.querySelectorAll('input[type="date"]')) {
    if (!input.value && !input.required) {
      input.setCustomValidity('');
      continue;
    }
    const value = input.value;
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    const parts = match?.slice(1).map(Number);
    const parsed = parts ? new Date(Date.UTC(parts[0], parts[1] - 1, parts[2])) : null;
    const valid = parsed && parsed.getUTCFullYear() === parts[0] && parsed.getUTCMonth() === parts[1] - 1 && parsed.getUTCDate() === parts[2];
    input.setCustomValidity(!valid ? t('invalidDate') : '');
  }
  if (!form.checkValidity()) {
    form.reportValidity();
    return false;
  }
  return true;
}

document.addEventListener('submit', event => {
  const form = event.target.closest('form[data-form]');
  if (!form) return;
  event.preventDefault();
  if (!validateForm(form)) return;
  handleFormSubmit(form);
});

dialog.addEventListener('click', event => {
  if (event.target === dialog) closeDialog();
});
dialog.addEventListener('close', () => { if (!dialog.open) { activeDialog = null; accessDraft = null; } });

window.addEventListener('online', () => { if (cloud.authType === 'cloud') syncCloudNow(stateSnapshot()); });
window.addEventListener('offline', () => { if (cloud.configured) onCloudStatus('offline'); });
window.addEventListener('focus', () => { if (cloud.authType === 'cloud') syncCloudNow(stateSnapshot()); });
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && cloud.authType === 'cloud') syncCloudNow(stateSnapshot()); });
setInterval(() => { if (document.visibilityState === 'visible' && cloud.authType === 'cloud') syncCloudNow(stateSnapshot()); }, 60_000);

async function bootApp() {
  const params = new URLSearchParams(location.search);
  const requestedMode = params.get('mode');

  if (requestedMode === 'demo') {
    hydrateState(readLocalState());
    validateHydratedState();
    activateApp('demo', 'demo');
    return;
  }

  if (requestedMode !== 'private') {
    const existing = await getPersistentSessionUser();
    if (!existing) {
      hydrateState(readLocalState());
      validateHydratedState();
      activateApp('demo', 'demo');
      return;
    }
  }

  const result = await initializeSession({
    status: onCloudStatus,
    onRemoteState: remote => {
      hydrateState(remote || createPrivateStarterState());
      if (!remote) saveLocalState(stateSnapshot());
      validateHydratedState();
      refresh();
    },
    onAuthEvent: event => {
      if (event === 'SIGNED_OUT') location.replace('./login.html');
    },
    preferRemote: true
  });

  if (!result.user) {
    location.replace('./login.html');
    return;
  }

  cloud.user = result.user;
  hydrateState(result.state || createPrivateStarterState());
  if (!result.state) saveLocalState(stateSnapshot());
  validateHydratedState();
  activateApp('private', result.authType);
}

bootApp().catch(error => {
  console.warn('PriBudget could not initialize.', error);
  location.replace('./login.html');
});

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(error => console.info('PriBudget offline install is unavailable.', error));
  });
}
