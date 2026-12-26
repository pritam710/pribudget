import {
  assetTypeLabel,
  escapeHtml,
  formatINR,
  getTotals,
  iconSvg,
  itemAccess,
  itemDisplayName,
  monthlyIncome
} from './access.js';
import {
  buildLedgerCsvExport,
  clearGeminiApiKey,
  enhanceParsedTransactionsWithGemini,
  estimateAssetMarketValue,
  getAiProxyUrl,
  getAiRoutingMode,
  getGeminiApiKey,
  getGeminiModel,
  hasGeminiKey,
  isCloudAiAvailable,
  parseBankCsv,
  parseBankSmsText,
  probeBuiltInAi,
  runAiAssistantPrompt,
  saveAiProxyUrl,
  saveGeminiApiKey,
  saveGeminiModel,
  testBuiltInAiProxy,
  testGeminiApiKey,
  validateBackupPayload
} from './ai.js';
import { SUPPORT_UPI_ID } from './config.js';
import {
  getAuthMode,
  getCloudUser,
  getLastSyncedAt,
  getPersistentSessionUser,
  hasPendingCloudSync,
  initializeSession,
  isCloudConfigured,
  readLocalState,
  saveLocalState,
  saveState,
  signOutAccount,
  syncCloudNow
} from './db.js';
import {
  applyCustomLoanPayment,
  applyOneEmiPayment,
  archiveMonthRecord,
  buildReminderIcs,
  buildSmsUrl,
  buildWhatsAppUrl,
  calculateAutoEmi,
  calculateInsuranceMonthlyReserve,
  calculatePropertyValuation,
  calculateVehicleValuation,
  estimateEffectiveAprFromFlat,
  formatDateTimeDisplay,
  formatLocalDateInput,
  formatLocalTimeInput,
  formatMonthLabel,
  getAssetCurrentValue,
  getMonthKey,
  getRecordPendingAmount,
  getReminderStatus,
  getShortLoanRemaining,
  normalizeLoan,
  sanitizeFilename,
  simulatePrepayment,
  summarizeMonthLedger
} from './finance.js';
import { setLanguage, t, translateDom } from './i18n.js';
import { renderLegalDialog } from './legal.js';
import {
  renderAiDrawerHtml,
  renderAiImportPreviewHtml,
  renderAiMessagesHtml,
  renderApp,
  renderGuideDialogHtml,
  renderMonthlyReportHtml,
  renderScheduleRowsHtml,
  renderSimulatorResultsHtml
} from './render.js';
import {
  clearPinUnlocked,
  disableBiometricForScope,
  dismissHelperTip,
  enableBiometricForScope,
  getDismissedTips,
  getPinLockoutStatus,
  getSavedLanguage,
  getSavedTheme,
  hasBiometricEnabled,
  hasPinEnabled,
  hasSeenOnboarding,
  isBiometricSupported,
  isPinUnlocked,
  isValidPin,
  markOnboardingSeen,
  recordPinActivity,
  removePinForScope,
  saveLanguagePreference,
  saveThemePreference,
  setPinForScope,
  shouldAutoLockPin,
  verifyBiometricForScope,
  verifyPinForScope
} from './security.js';
import {
  createPrivateStarterState,
  DEFAULT_STATE,
  hydrateState,
  normalizeAsset,
  normalizeInsurance,
  normalizePaymentHistory,
  normalizeProfile,
  normalizeReminderFields,
  normalizeReminderSchedule,
  state,
  stateSnapshot
} from './state.js';

const dialog = document.getElementById('appDialog');
const dialogContent = document.getElementById('dialogContent');
const aiDialog = document.getElementById('aiDialog');
const aiDialogContent = document.getElementById('aiDialogContent');
const guideDialog = document.getElementById('guideDialog');
const guideDialogContent = document.getElementById('guideDialogContent');
const pinOverlay = document.getElementById('pinLockOverlay');
const pinDots = document.getElementById('pinDots');
const pinEyeToggle = document.getElementById('pinEyeToggle');
const pinUnlockError = document.getElementById('pinUnlockError');
const biometricUnlockBtn = document.getElementById('biometricUnlockBtn');
const biometricDivider = document.getElementById('biometricDivider');

const VALID_PAGES = ['overview', 'incomes', 'assets', 'loans', 'bills', 'profile', 'settings'];
const VALID_BILLS_TABS = ['fixed', 'insurances', 'expenses', 'history'];
let activeBillsTab = 'fixed';
let dueRemindersDismissed = false;
let activeDialog = null;
let accessDraft = null;
let toastTimeout;
let pinEntryBuffer = '';
let pinVisible = false;
let pinVerifying = false;
let biometricSupported = false;
let biometricBusy = false;
let guideStep = 0;
let isHandlingPopstate = false;
let suppressPopstateCount = 0;
let hasInitializedHistory = false;
const loanSimState = new Map();

let deferredInstallPrompt = null;
let swRegistration = null;
let waitingServiceWorker = null;
let pendingRestoreData = null;

const INSTALL_DISMISSED_KEY = 'pribudget_install_dismissed_v1';
const aiState = {
  tab: 'chat',
  messages: [],
  importItems: [],
  hasSearchedImport: false,
  smsDraft: '',
  enhanceWithGemini: false,
  busy: false
};

const cloud = { configured: isCloudConfigured(), status: 'local', user: null, detail: '', mode: 'boot', authType: 'demo' };

const ASSET_ICON_MAP = {
  real_estate: 'home',
  vehicle: 'vehicle',
  fd_rd: 'bank',
  equity: 'chart',
  gold: 'gold',
  cash_bank: 'wallet',
  other: 'record'
};

function isStandaloneMode() {
  return window.matchMedia?.('(display-mode: standalone)')?.matches || window.navigator.standalone === true;
}

function isIosSafari() {
  const ua = navigator.userAgent || '';
  return /iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios|edgios/i.test(ua);
}

function getPwaHint() {
  if (isStandaloneMode()) return t('pwaInstalled');
  if (isIosSafari()) return t('pwaIosHint');
  return t('pwaBrowserHint');
}

function getPinScope() {
  return cloud.user?.id || 'demo';
}

function renderContext() {
  return {
    mode: cloud.mode,
    authType: cloud.authType,
    user: cloud.user,
    pinScope: getPinScope(),
    simStateMap: loanSimState,
    pwaHint: getPwaHint(),
    biometricSupported,
    dismissedTips: getDismissedTips(getPinScope()),
    billsTab: activeBillsTab,
    dueRemindersDismissed
  };
}

function updatePinDots() {
  if (!pinDots) return;
  pinDots.querySelectorAll('.pin-dot').forEach((dot, idx) => {
    const filled = idx < pinEntryBuffer.length;
    dot.classList.toggle('is-filled', filled);
    dot.classList.toggle('is-revealed', pinVisible);
    dot.textContent = pinVisible && filled ? pinEntryBuffer[idx] : '';
  });
  if (pinEyeToggle) {
    pinEyeToggle.setAttribute('aria-pressed', String(pinVisible));
    const label = t(pinVisible ? 'hidePin' : 'showPin');
    pinEyeToggle.setAttribute('aria-label', label);
    pinEyeToggle.title = label;
  }
}

function getBiometricErrorMessage(error, isUnlock = false) {
  const errName = error?.errorName || error?.name || error?.code || 'Error';
  if (errName === 'NotAllowedError' || errName === 'AbortError') {
    return t('biometricErrCancelled');
  }
  if (errName === 'ConstraintError') {
    return t('biometricErrScreenLock');
  }
  if (errName === 'NotSupportedError' || errName === 'BIOMETRIC_UNAVAILABLE' || error?.code === 'BIOMETRIC_UNAVAILABLE') {
    return t('biometricErrBrowser');
  }
  if (errName === 'SecurityError') {
    return t('biometricErrSecurity');
  }
  if (errName === 'InvalidStateError') {
    return t('biometricErrExists');
  }
  return t(isUnlock ? 'biometricVerifyErr' : 'biometricErrGeneric', { error: errName });
}

function pageHashUrl(page, billsTab = activeBillsTab) {
  const safePage = VALID_PAGES.includes(page) ? page : 'overview';
  if (safePage === 'bills' && VALID_BILLS_TABS.includes(billsTab) && billsTab !== 'fixed') {
    return `${location.pathname}${location.search}#bills/${billsTab}`;
  }
  return `${location.pathname}${location.search}#${safePage}`;
}

function parseHashRoute() {
  const raw = location.hash.replace(/^#/, '').trim().toLowerCase();
  if (!raw) return null;
  const [pagePart, subPart] = raw.split('/');
  if (!VALID_PAGES.includes(pagePart)) return null;
  if (pagePart === 'bills') {
    const billsTab = VALID_BILLS_TABS.includes(subPart) ? subPart : 'fixed';
    return { page: 'bills', billsTab };
  }
  return { page: pagePart, billsTab: activeBillsTab };
}

function parseHashPage() {
  return parseHashRoute()?.page || null;
}

function initHistoryState() {
  if (hasInitializedHistory) return;
  const route = parseHashRoute();
  const initialPage = route?.page || (VALID_PAGES.includes(state.activePage) ? state.activePage : 'overview');
  if (route?.page === 'bills') activeBillsTab = route.billsTab;
  if (initialPage === 'overview') {
    history.replaceState({ page: 'overview', billsTab: activeBillsTab, modal: null }, '', pageHashUrl('overview'));
  } else {
    history.replaceState({ page: 'overview', billsTab: 'fixed', modal: null }, '', pageHashUrl('overview', 'fixed'));
    history.pushState({ page: initialPage, billsTab: activeBillsTab, modal: null }, '', pageHashUrl(initialPage, activeBillsTab));
  }
  state.activePage = initialPage;
  hasInitializedHistory = true;
}

function pushModalHistory(modalName) {
  if (!hasInitializedHistory || isHandlingPopstate) return;
  if (history.state?.modal === modalName) return;
  history.pushState(
    { page: state.activePage || 'overview', billsTab: activeBillsTab, modal: modalName },
    '',
    pageHashUrl(state.activePage || 'overview', activeBillsTab)
  );
}

function popModalHistoryIfActive(modalName, navigateTo = null) {
  if (!hasInitializedHistory) return false;
  if (navigateTo) {
    if (history.state?.modal === modalName) {
      history.replaceState({ page: navigateTo, billsTab: activeBillsTab, modal: null }, '', pageHashUrl(navigateTo, activeBillsTab));
    }
    return false;
  }
  if (!isHandlingPopstate && history.state?.modal === modalName) {
    suppressPopstateCount += 1;
    history.back();
    return true;
  }
  return false;
}

async function attemptBiometricUnlock(silent = false) {
  if (biometricBusy || pinOverlay.hidden) return;
  const scope = getPinScope();
  if (!hasBiometricEnabled(scope)) return;
  biometricBusy = true;
  if (biometricUnlockBtn) biometricUnlockBtn.disabled = true;
  try {
    const res = await verifyBiometricForScope(scope);
    if (res.ok) {
      stopPinLockoutTimer();
      pinEntryBuffer = '';
      pinVisible = false;
      hidePinLock();
      refresh();
      maybeOpenFirstTimeGuide();
    } else if (!silent && res.reason !== 'cancelled') {
      pinUnlockError.textContent = getBiometricErrorMessage(res, true);
      pinUnlockError.hidden = false;
    }
  } finally {
    biometricBusy = false;
    if (biometricUnlockBtn) biometricUnlockBtn.disabled = false;
  }
}

function showPinLock() {
  pinEntryBuffer = '';
  pinVisible = false;
  pinUnlockError.hidden = true;
  pinUnlockError.textContent = '';
  updatePinDots();
  const scope = getPinScope();
  const bioOn = hasBiometricEnabled(scope);
  if (biometricUnlockBtn) biometricUnlockBtn.hidden = !bioOn;
  if (biometricDivider) biometricDivider.hidden = !bioOn;
  document.getElementById('authBoot').hidden = true;
  document.getElementById('appFrame').hidden = true;
  pinOverlay.hidden = false;
  translateDom(pinOverlay);
  renderPinLockoutState(scope);
  if (bioOn) {
    setTimeout(() => {
      if (!pinOverlay.hidden && hasBiometricEnabled(getPinScope())) {
        attemptBiometricUnlock(true);
      }
    }, 180);
  }
}

function hidePinLock() {
  stopPinLockoutTimer();
  pinVisible = false;
  pinEntryBuffer = '';
  updatePinDots();
  pinOverlay.hidden = true;
  document.getElementById('appFrame').hidden = false;
}

function openGuideModal(step = 0) {
  guideStep = Math.max(0, Math.min(2, Number(step) || 0));
  if (!guideDialog || !guideDialogContent) return;
  const wasOpen = guideDialog.open;
  guideDialogContent.innerHTML = renderGuideDialogHtml(guideStep);
  translateDom(guideDialogContent);
  if (!wasOpen) {
    guideDialog.showModal();
    pushModalHistory('guide');
  }
}

function closeGuideModal(markSeen = true, options = {}) {
  if (markSeen) markOnboardingSeen(getPinScope());
  if (guideDialog?.open) guideDialog.close();
  popModalHistoryIfActive('guide', options.navigateTo || null);
}

function maybeOpenFirstTimeGuide() {
  const scope = getPinScope();
  if (!hasSeenOnboarding(scope) && pinOverlay.hidden) {
    setTimeout(() => {
      if (!hasSeenOnboarding(getPinScope()) && pinOverlay.hidden && !dialog?.open && !aiDialog?.open) {
        openGuideModal(0);
      }
    }, 120);
  }
}

function activateApp(mode, authType = 'demo') {
  cloud.mode = mode;
  cloud.authType = authType;
  if (cloud.user?.fullName && !state.profile?.fullName) {
    state.profile = normalizeProfile({ ...state.profile, fullName: cloud.user.fullName });
  }
  initHistoryState();
  document.getElementById('authBoot').hidden = true;
  const scope = getPinScope();
  if (hasPinEnabled(scope) && (!isPinUnlocked(scope) || shouldAutoLockPin(scope))) {
    clearPinUnlocked(scope);
    refresh();
    showPinLock();
    return;
  }
  if (hasPinEnabled(scope)) recordPinActivity(scope);
  hidePinLock();
  refresh();
  maybeOpenFirstTimeGuide();
}

function validateHydratedState() {
  if (!['en', 'hi', 'mr'].includes(state.language)) state.language = getSavedLanguage();
  if (!['light', 'dark', 'beige'].includes(state.theme)) state.theme = getSavedTheme();
  state.profile = normalizeProfile(state.profile);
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
  const wasOpen = dialog.open;
  activeDialog = { type, ...context };
  drawDialog();
  if (!wasOpen) {
    dialog.showModal();
    pushModalHistory('dialog');
  }
  if (type === 'loan') syncLoanDialogPreview();
}

function closeDialog(options = {}) {
  if (dialog.open) dialog.close();
  activeDialog = null;
  accessDraft = null;
  popModalHistoryIfActive('dialog', options.navigateTo || null);
}

function drawDialog() {
  if (!activeDialog) return;
  const { type } = activeDialog;
  if (type === 'income') dialogContent.innerHTML = renderIncomeDialog(activeDialog.item);
  else if (type === 'property') dialogContent.innerHTML = renderPropertyDialog(activeDialog.item);
  else if (type === 'review-value') dialogContent.innerHTML = renderReviewValueDialog(activeDialog.item);
  else if (type === 'loan') dialogContent.innerHTML = renderLoanDialog(activeDialog.item);
  else if (type === 'bill') dialogContent.innerHTML = renderBillDialog(activeDialog.item);
  else if (type === 'insurance') dialogContent.innerHTML = renderInsuranceDialog(activeDialog.item);
  else if (type === 'expense') dialogContent.innerHTML = renderExpenseDialog(activeDialog.item);
  else if (type === 'part-payment') dialogContent.innerHTML = renderPartPaymentDialog(activeDialog.item);
  else if (type === 'reminder') dialogContent.innerHTML = renderReminderDialog(activeDialog.collection, activeDialog.item);
  else if (type === 'payment') dialogContent.innerHTML = renderPaymentDialog(activeDialog.collection, activeDialog.item);
  else if (type === 'monthly-report') dialogContent.innerHTML = renderMonthlyReportDialog(activeDialog.monthKey, activeDialog.isArchivedView);
  else if (type === 'confirm-delete') dialogContent.innerHTML = renderConfirmDeleteDialog();
  else if (type === 'confirm-restore') dialogContent.innerHTML = renderConfirmRestoreDialog();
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
  const currentYear = new Date().getFullYear();
  const assetType = existing?.assetType || 'real_estate';
  const nameVal = existing ? itemDisplayName(existing) : '';
  const noteVal = existing ? (existing.noteKey ? t(existing.noteKey) : existing.note || '') : '';
  const subtype = existing?.propertySubtype || 'house';
  const locality = existing?.locality || (!isEdit ? (state.profile?.city || '') : '');
  const areaSqft = Number(existing?.areaSqft) || 0;
  const purchaseYear = Number(existing?.purchaseYear) || currentYear;
  const purchasePrice = Number(existing?.purchasePrice) || 0;
  const appreciationRate = Number.isFinite(Number(existing?.appreciationRate)) ? Number(existing.appreciationRate) : 7;
  const manualOverride = (existing?.manualValueOverride !== null && existing?.manualValueOverride !== undefined && existing?.manualValueOverride !== '')
    ? Number(existing.manualValueOverride)
    : '';
  const linkedLoanId = existing?.linkedLoanId ? String(existing.linkedLoanId) : '';
  const vehicleType = existing?.vehicleType || 'bike';
  const modelName = existing?.modelName || '';

  const loanOptions = state.loans.map(l => `<option value="${escapeHtml(l.id)}" ${linkedLoanId === String(l.id) ? 'selected' : ''}>${escapeHtml(itemDisplayName(l))} (${formatINR(normalizeLoan(l).outstandingBalance)})</option>`).join('');

  return dialogShell(t(isEdit ? 'editProperty' : 'addProperty'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('assetType'))}</span><select class="input" name="assetType" id="assetTypeSelect">
        <option value="real_estate" ${assetType === 'real_estate' ? 'selected' : ''}>${escapeHtml(t('assetTypeRealEstate'))}</option>
        <option value="vehicle" ${assetType === 'vehicle' ? 'selected' : ''}>${escapeHtml(t('assetTypeVehicle'))}</option>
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
        <option value="vehicle" ${existing?.icon === 'vehicle' ? 'selected' : ''}>${escapeHtml(t('assetTypeVehicle'))}</option>
        <option value="bank" ${existing?.icon === 'bank' ? 'selected' : ''}>${escapeHtml(t('assetTypeFdRd'))}</option>
        <option value="chart" ${existing?.icon === 'chart' ? 'selected' : ''}>${escapeHtml(t('assetTypeEquity'))}</option>
        <option value="gold" ${existing?.icon === 'gold' ? 'selected' : ''}>${escapeHtml(t('assetTypeGold'))}</option>
        <option value="wallet" ${existing?.icon === 'wallet' ? 'selected' : ''}>${escapeHtml(t('assetTypeCashBank'))}</option>
        <option value="record" ${existing?.icon === 'record' ? 'selected' : ''}>${escapeHtml(t('assetTypeOther'))}</option>
      </select></label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="name" required value="${escapeHtml(nameVal)}" placeholder="${escapeHtml(t('name'))}" /></label>

    <div class="asset-type-fields ${assetType === 'real_estate' ? '' : 'hidden'}" data-asset-fields="real_estate">
      <div class="field-grid">
        <label class="field-group"><span>${escapeHtml(t('propSubtypeLabel'))}</span><select class="input" name="propertySubtype">
          <option value="house" ${subtype === 'house' ? 'selected' : ''}>${escapeHtml(t('propSubtypeHouse'))}</option>
          <option value="plot" ${subtype === 'plot' ? 'selected' : ''}>${escapeHtml(t('propSubtypePlot'))}</option>
          <option value="house_plot" ${subtype === 'house_plot' ? 'selected' : ''}>${escapeHtml(t('propSubtypeHousePlot'))}</option>
          <option value="flat" ${subtype === 'flat' ? 'selected' : ''}>${escapeHtml(t('propSubtypeFlat'))}</option>
        </select></label>
        <label class="field-group"><span>${escapeHtml(t('propLocalityLabel'))}</span><input class="input" name="locality" maxlength="100" value="${escapeHtml(locality)}" placeholder="${escapeHtml(state.profile?.city || t('profileCityPlaceholder'))}" /></label>
      </div>
      <div class="field-grid">
        <label class="field-group"><span>${escapeHtml(t('propAreaSqftLabel'))}</span><input class="input" name="areaSqft" type="number" min="0" step="1" inputmode="numeric" value="${areaSqft}" /></label>
        <label class="field-group"><span>${escapeHtml(t('assetPurchaseYearLabel'))}</span><input class="input" name="purchaseYearRE" type="number" min="1950" max="${currentYear + 1}" step="1" inputmode="numeric" value="${purchaseYear}" /></label>
      </div>
      <div class="field-grid">
        <label class="field-group"><span>${escapeHtml(t('assetPurchasePriceLabel'))}</span><input class="input money-input" name="purchasePriceRE" type="number" min="0" step="1" inputmode="numeric" value="${purchasePrice}" /></label>
        <label class="field-group"><span>${escapeHtml(t('propAppreciationRateLabel'))}</span><input class="input money-input" name="appreciationRate" type="number" min="-50" max="50" step="0.1" inputmode="decimal" value="${appreciationRate}" /></label>
      </div>
      <label class="field-group"><span>${escapeHtml(t('propLinkedLoanLabel'))}</span><select class="input" name="linkedLoanId">
        <option value="">${escapeHtml(t('propNoLinkedLoan'))}</option>
        ${loanOptions}
      </select></label>
      <label class="field-group"><span>${escapeHtml(t('assetManualOverrideLabel'))}<small>${escapeHtml(t('assetManualOverrideHint'))}</small></span><input class="input money-input" name="manualValueOverrideRE" type="number" min="0" step="1" inputmode="numeric" value="${manualOverride}" placeholder="${escapeHtml(t('assetAutoFormulaPlaceholder'))}" /></label>
    </div>

    <div class="asset-type-fields ${assetType === 'vehicle' ? '' : 'hidden'}" data-asset-fields="vehicle">
      <div class="field-grid">
        <label class="field-group"><span>${escapeHtml(t('vehicleTypeLabel'))}</span><select class="input" name="vehicleType">
          <option value="bike" ${vehicleType === 'bike' ? 'selected' : ''}>${escapeHtml(t('vehicleTypeBike'))}</option>
          <option value="car" ${vehicleType === 'car' ? 'selected' : ''}>${escapeHtml(t('vehicleTypeCar'))}</option>
          <option value="scooter" ${vehicleType === 'scooter' ? 'selected' : ''}>${escapeHtml(t('vehicleTypeScooter'))}</option>
        </select></label>
        <label class="field-group"><span>${escapeHtml(t('vehicleModelLabel'))}</span><input class="input" name="modelName" maxlength="100" value="${escapeHtml(modelName)}" placeholder="${escapeHtml(t('vehicleModelPlaceholder'))}" /></label>
      </div>
      <div class="field-grid">
        <label class="field-group"><span>${escapeHtml(t('assetPurchaseYearLabel'))}</span><input class="input" name="purchaseYearVeh" type="number" min="1980" max="${currentYear + 1}" step="1" inputmode="numeric" value="${purchaseYear}" /></label>
        <label class="field-group"><span>${escapeHtml(t('assetPurchasePriceLabel'))}</span><input class="input money-input" name="purchasePriceVeh" type="number" min="0" step="1" inputmode="numeric" value="${purchasePrice}" /></label>
      </div>
      <label class="field-group"><span>${escapeHtml(t('assetManualOverrideLabel'))}<small>${escapeHtml(t('vehicleDepFormulaHint'))}</small></span><input class="input money-input" name="manualValueOverrideVeh" type="number" min="0" step="1" inputmode="numeric" value="${manualOverride}" placeholder="${escapeHtml(t('assetAutoFormulaPlaceholder'))}" /></label>
    </div>

    <div class="asset-type-fields ${assetType !== 'real_estate' && assetType !== 'vehicle' ? '' : 'hidden'}" data-asset-fields="simple">
      <label class="field-group"><span>${escapeHtml(t('propertyValue'))}</span><input class="input" name="value" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.value) || 0}" /></label>
    </div>

    <label class="field-group"><span>${escapeHtml(t('notesLabel'))}</span><input class="input" name="note" maxlength="200" value="${escapeHtml(noteVal)}" /></label>
  `, 'property');
}

function renderReviewValueDialog(existing) {
  if (!existing) return '';
  const isVehicle = existing.assetType === 'vehicle';
  const linkedLoan = !isVehicle && existing.linkedLoanId
    ? state.loans.find(l => String(l.id) === String(existing.linkedLoanId)) || null
    : null;
  const val = isVehicle
    ? calculateVehicleValuation(existing, new Date().getFullYear())
    : calculatePropertyValuation(existing, new Date().getFullYear(), linkedLoan);
  const overrideVal = val.hasManualOverride ? val.currentValue : '';
  const pct = isVehicle ? val.depreciationPercent : val.appreciationPercent;
  const pctSign = pct > 0 ? '+' : '';
  const cloudReady = isCloudAiAvailable();
  const est = activeDialog?.estimate || null;
  const estBusy = Boolean(activeDialog?.estimateBusy);
  const estError = activeDialog?.estimateError || '';
  const routingMode = getAiRoutingMode();
  const estSourceLabel = est
    ? (est.source === 'gemini' ? t('aiSourceGemini') : t('aiSourceBuiltin'))
    : (routingMode === 'personal' ? t('aiSourceGemini') : t('aiSourceBuiltin'));

  return `<div class="dialog-body">
    <div class="dialog-head">
      <div>
        <p class="eyebrow">${escapeHtml(assetTypeLabel(existing.assetType))}</p>
        <h2>${escapeHtml(t('assetReviewValueTitle'))}</h2>
      </div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button>
    </div>

    <div class="review-breakdown-box">
      <h3>${escapeHtml(itemDisplayName(existing))}</h3>
      <div class="statement-rows">
        <div class="statement-row"><span>${escapeHtml(t('assetPurchasePriceLabel'))}</span><strong class="money">${formatINR(val.purchasePrice)}</strong></div>
        <div class="statement-row"><span>${escapeHtml(t('assetPurchaseYearLabel'))}</span><strong class="money">${val.purchaseYear} (${val.yearsOwned}y)</strong></div>
        ${isVehicle ? `
          <div class="statement-row"><span>${escapeHtml(t('vehicleDepCurveLabel'))}</span><strong class="money is-negative">${pctSign}${pct.toFixed(1)}%</strong></div>
          <div class="statement-row"><span>${escapeHtml(t('assetAutoEstimateLabel'))}</span><strong class="money">${formatINR(val.estimatedValue)}</strong></div>
          <div class="statement-row"><span>${escapeHtml(t('vehicleFloorLabel'))}</span><strong class="money">${formatINR(val.floorValue)}</strong></div>
        ` : `
          <div class="statement-row"><span>${escapeHtml(t('propAppreciationRateLabel'))}</span><strong class="money is-positive">${val.appreciationRate}% p.a. (${pctSign}${pct.toFixed(1)}%)</strong></div>
          <div class="statement-row"><span>${escapeHtml(t('assetAutoEstimateLabel'))}</span><strong class="money">${formatINR(val.estimatedValue)}</strong></div>
          <div class="statement-row"><span>${escapeHtml(t('assetLinkedLoanBalanceLabel'))}</span><strong class="money">${val.isLoanFree ? escapeHtml(t('assetLoanFree')) : formatINR(val.linkedLoanBalance)}</strong></div>
          <div class="statement-row statement-highlight"><span>${escapeHtml(t('assetNetEquityLabel'))}</span><strong class="money ${val.netEquity < 0 ? 'is-negative' : 'is-positive'}">${formatINR(val.netEquity)}</strong></div>
        `}
        ${existing.lastEstimatedAt ? `<div class="statement-row"><span>${escapeHtml(t('assetLastEstimatedLabel'))}</span><strong class="money">${escapeHtml(existing.lastEstimatedAt)}</strong></div>` : ''}
      </div>
    </div>

    <div class="ai-valuation-panel" id="aiValuationPanel">
      <div class="ai-valuation-head">
        <span class="ai-valuation-title">${iconSvg('sparkles')} ${escapeHtml(t('aiValPanelTitle'))}</span>
        ${cloudReady ? `<span class="ai-source-badge">${escapeHtml(estSourceLabel)}</span>` : `<span class="ai-source-badge">${escapeHtml(t('aiSourceOffline'))}</span>`}
      </div>
      ${cloudReady ? `
        <button class="button button-quiet ai-fetch-est-btn" type="button" data-action="fetch-ai-estimate" data-id="${escapeHtml(existing.id)}" ${estBusy ? 'disabled' : ''}>
          ${iconSvg('sparkles')} <span>${escapeHtml(estBusy ? t('aiValFetching') : (est ? t('aiValRefreshBtn') : t('aiValFetchBtn')))}</span>
        </button>
        ${estError ? `<p class="ai-val-error" role="alert">${escapeHtml(estError)}</p>` : ''}
        ${est ? `
          <div class="ai-range-card" id="aiEstimateCard">
            <div class="ai-range-grid">
              <div class="ai-range-cell">
                <span>${escapeHtml(t('aiValLow'))}</span>
                <strong class="money">${formatINR(est.low)}</strong>
              </div>
              <div class="ai-range-cell is-mid">
                <span>${escapeHtml(t('aiValMid'))}</span>
                <strong class="money">${formatINR(est.mid)}</strong>
              </div>
              <div class="ai-range-cell">
                <span>${escapeHtml(t('aiValHigh'))}</span>
                <strong class="money">${formatINR(est.high)}</strong>
              </div>
            </div>
            <p class="ai-val-summary">${escapeHtml(est.summary)}</p>
            <p class="ai-val-meta">${escapeHtml(est.basis)} · ${escapeHtml(t('aiValAsOf', { date: est.asOf }))}</p>
            <p class="ai-val-disclaimer">${escapeHtml(t('aiValDisclaimer'))}</p>
            <button class="button button-primary ai-apply-est-btn" type="button" data-action="apply-ai-estimate" data-id="${escapeHtml(existing.id)}">
              ${iconSvg('check')} ${escapeHtml(t('aiValApplyBtn', { value: formatINR(est.mid) }))}
            </button>
          </div>
        ` : ''}
      ` : `
        <p class="helper-tip-inline ai-val-offline-note">${iconSvg('info')} <span>${escapeHtml(t('aiValOfflineNote'))}</span></p>
      `}
    </div>

    <form class="dialog-form" data-form="review-value">
      <input type="hidden" name="id" value="${escapeHtml(existing.id)}" />
      <label class="field-group">
        <span>${escapeHtml(t('assetUpdateMarketEstimateLabel'))}<small>${escapeHtml(t('assetManualOverrideHint'))}</small></span>
        <input class="input money-input" name="manualValueOverride" type="number" min="0" step="1" inputmode="numeric" value="${overrideVal}" placeholder="${val.estimatedValue}" />
      </label>
      <div class="dialog-actions">
        ${val.hasManualOverride ? `<button class="button button-quiet" type="button" data-action="reset-auto-value" data-id="${escapeHtml(existing.id)}">${escapeHtml(t('assetUseAutoBtn'))}</button>` : `<button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button>`}
        <button class="button button-primary" type="submit">${escapeHtml(t('save'))}</button>
      </div>
    </form>
  </div>`;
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
        <option value="bank" ${loan.icon === 'bank' ? 'selected' : ''}>${escapeHtml(t('iconBank'))}</option>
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
        <option value="droplet" ${iconVal === 'droplet' ? 'selected' : ''}>${escapeHtml(t('branchWater'))}</option>
        <option value="wifi" ${iconVal === 'wifi' ? 'selected' : ''}>${escapeHtml(t('branchWifi'))}</option>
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

function renderInsuranceDialog(existing = null) {
  const isEdit = Boolean(existing);
  const nameVal = existing ? itemDisplayName(existing) : '';
  const policyType = existing?.policyType || 'health';
  const billingCycle = existing?.billingCycle || 'annual';
  return dialogShell(t(isEdit ? 'editInsurance' : 'addInsurance'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('insPolicyNameLabel'))}</span><input class="input" name="policyName" required maxlength="100" value="${escapeHtml(nameVal)}" placeholder="${escapeHtml(t('insPolicyNameLabel'))}" /></label>
      <label class="field-group"><span>${escapeHtml(t('insInsurerLabel'))}</span><input class="input" name="insurer" maxlength="100" value="${escapeHtml(existing?.insurer || '')}" placeholder="${escapeHtml(t('insInsurerPlaceholder'))}" /></label>
    </div>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('insPolicyTypeLabel'))}</span><select class="input" name="policyType">
        <option value="health" ${policyType === 'health' ? 'selected' : ''}>${escapeHtml(t('insTypeHealth'))}</option>
        <option value="life" ${policyType === 'life' ? 'selected' : ''}>${escapeHtml(t('insTypeLife'))}</option>
        <option value="vehicle" ${policyType === 'vehicle' ? 'selected' : ''}>${escapeHtml(t('insTypeVehicle'))}</option>
        <option value="other" ${policyType === 'other' ? 'selected' : ''}>${escapeHtml(t('insTypeOther'))}</option>
      </select></label>
      <label class="field-group"><span>${escapeHtml(t('insBillingCycleLabel'))}</span><select class="input" name="billingCycle">
        <option value="monthly" ${billingCycle === 'monthly' ? 'selected' : ''}>${escapeHtml(t('cycleMonthly'))}</option>
        <option value="quarterly" ${billingCycle === 'quarterly' ? 'selected' : ''}>${escapeHtml(t('cycleQuarterly'))}</option>
        <option value="annual" ${billingCycle === 'annual' ? 'selected' : ''}>${escapeHtml(t('cycleAnnual'))}</option>
      </select></label>
    </div>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('insSumAssured'))}</span><input class="input money-input" name="sumAssured" type="number" min="0" step="1" inputmode="numeric" value="${Number(existing?.sumAssured) || 0}" /></label>
      <label class="field-group"><span>${escapeHtml(t('insPremiumLabel'))}</span><input class="input money-input" name="premiumAmount" type="number" min="0" step="1" inputmode="numeric" required value="${Number(existing?.premiumAmount) || 0}" /></label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('insRenewalDate'))}</span><input class="input" name="renewalDate" type="date" value="${escapeHtml(existing?.renewalDate || '')}" /></label>
    <label class="field-group"><span>${escapeHtml(t('notesLabel'))}</span><input class="input" name="notes" maxlength="200" value="${escapeHtml(existing?.notes || '')}" /></label>
  `, 'insurance');
}

function renderMonthlyReportDialog(monthKey = getMonthKey(), isArchivedView = false) {
  const archivedEntry = (state.monthlyHistory || []).find(item => item.monthKey === monthKey) || null;
  const totals = getTotals(true, monthKey);
  return renderMonthlyReportHtml({
    monthKey,
    summary: totals.monthSummary,
    buckets: totals.buckets,
    archivedEntry: isArchivedView ? archivedEntry : null,
    isArchivedView: Boolean(isArchivedView && archivedEntry)
  });
}

function renderExpenseDialog(existing = null) {
  const nameVal = existing ? (existing.nameKey ? t(existing.nameKey) : (existing.title || existing.name || '')) : '';
  const selectedCat = existing?.categoryId ? String(existing.categoryId) : '';
  const dateVal = existing?.date || new Date().toISOString().slice(0, 10);
  const bucketOptions = state.buckets.map(b => `<option value="${escapeHtml(b.id)}" ${selectedCat === String(b.id) ? 'selected' : ''}>${escapeHtml(itemDisplayName(b))}</option>`).join('');
  return dialogShell(t('editExpense'), `
    <input type="hidden" name="id" value="${escapeHtml(existing?.id ?? '')}" />
    <label class="field-group"><span>${escapeHtml(t('expenseName'))}</span><input class="input" name="name" required value="${escapeHtml(nameVal)}" /></label>
    <div class="field-grid">
      <label class="field-group"><span>${escapeHtml(t('expenseAmount'))}</span><input class="input money-input" name="amount" type="number" min="1" step="1" inputmode="numeric" required value="${Number(existing?.amount) || 0}" /></label>
      <label class="field-group"><span>${escapeHtml(t('expenseDate'))}</span><input class="input" name="date" type="date" required value="${escapeHtml(dateVal)}" /></label>
    </div>
    <label class="field-group"><span>${escapeHtml(t('expenseCategory'))}</span><select class="input" name="categoryId"><option value="">${escapeHtml(t('expenseCategoryOther'))}</option>${bucketOptions}</select></label>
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

function formatScheduleDuePart(collection, item, schedule) {
  const locale = state.language || 'en';
  const info = getReminderStatus(collection, { ...item, reminderSchedule: schedule });
  if (info.nextDate) {
    return t('reminderDuePart', { when: formatDateTimeDisplay(info.nextDate, locale) });
  }
  if (schedule?.date) {
    return t('reminderDuePart', { when: formatDateTimeDisplay(`${schedule.date}T${schedule.time || '10:00'}`, locale) });
  }
  return '';
}

function buildDefaultReminderMessage(collection, item, schedule = null) {
  const name = itemDisplayName(item);
  const effectiveSchedule = schedule || normalizeReminderSchedule(item?.reminderSchedule);
  const duePart = formatScheduleDuePart(collection, item, effectiveSchedule);
  if (collection === 'incomes') {
    const amount = formatINR(Number(item?.monthlyAmount) || Number(item?.principal) || 0);
    const principal = formatINR(Number(item?.principal) || 0);
    return t('reminderDefaultLentIncome', { name, amount, principal, duePart });
  }
  if (collection === 'shortLoans') {
    const remaining = getShortLoanRemaining(item);
    const amount = formatINR(remaining > 0 ? remaining : item?.amount || 0);
    if (item?.direction === 'borrowed') {
      return t('reminderDefaultBorrowed', { name, amount, duePart });
    }
    return t('reminderDefaultLentShort', { name, amount, duePart });
  }
  const loan = normalizeLoan(item);
  const amount = formatINR(loan.monthlyEmi || loan.outstandingBalance || 0);
  const lenderPart = loan.lender ? t('reminderLenderPart', { lender: loan.lender }) : '';
  return t('reminderDefaultOwnLoan', { name, amount, lenderPart, duePart });
}

function buildReminderIcsTitle(collection, item) {
  const name = itemDisplayName(item);
  if (collection === 'loans') {
    const loan = normalizeLoan(item);
    return t('reminderIcsTitleLoan', { name, amount: formatINR(loan.monthlyEmi || loan.outstandingBalance || 0) });
  }
  if (collection === 'shortLoans' && item?.direction === 'borrowed') {
    const remaining = getShortLoanRemaining(item);
    return t('reminderIcsTitleBorrowed', { name, amount: formatINR(remaining > 0 ? remaining : item?.amount || 0) });
  }
  const amt = getRecordPendingAmount(collection, item);
  return t('reminderIcsTitleLent', { name, amount: formatINR(amt) });
}

function renderReminderDialog(collection, item) {
  if (!item) return '';
  const name = itemDisplayName(item);
  const pending = getRecordPendingAmount(collection, item);
  const schedule = normalizeReminderSchedule(item.reminderSchedule);
  const defaultDate = schedule.date || (collection === 'shortLoans' && item.dueDate ? item.dueDate : formatLocalDateInput(new Date()));
  const defaultDay = schedule.dayOfMonth || new Date().getDate();
  const defaultTime = schedule.time || '10:00';
  const effectiveSchedule = { ...schedule, date: defaultDate, dayOfMonth: defaultDay, time: defaultTime };
  const messageValue = item.reminderMessage && item.reminderMessage.trim()
    ? item.reminderMessage
    : buildDefaultReminderMessage(collection, item, effectiveSchedule);
  const locale = state.language || 'en';
  const lastRemindedHtml = item.lastRemindedAt
    ? `<small class="muted reminder-modal-stamp">${iconSvg('send')} ${escapeHtml(t('reminderBadgeLast', { when: formatDateTimeDisplay(item.lastRemindedAt, locale) }))}</small>`
    : '';

  return `<div class="dialog-body">
    <div class="dialog-head">
      <div>
        <p class="eyebrow">${escapeHtml(t('reminderModalTitle'))}</p>
        <h2>${escapeHtml(name)}</h2>
      </div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button>
    </div>
    <form class="dialog-form reminder-form" data-form="reminder">
      <input type="hidden" name="collection" value="${escapeHtml(collection)}" />
      <input type="hidden" name="id" value="${escapeHtml(item.id)}" />
      <div class="reminder-summary-bar">
        <span>${escapeHtml(t('reminderPendingLabel'))}: <strong class="money">${formatINR(pending)}</strong></span>
        ${lastRemindedHtml}
      </div>

      <label class="field-group">
        <span>${escapeHtml(t('reminderPhoneLabel'))}</span>
        <input class="input" name="borrowerPhone" type="tel" inputmode="tel" maxlength="32" value="${escapeHtml(item.borrowerPhone || '')}" placeholder="${escapeHtml(t('reminderPhonePlaceholder'))}" />
      </label>

      <div class="field-group">
        <div class="reminder-msg-head">
          <label for="reminderMessageInput">${escapeHtml(t('reminderMessageLabel'))}</label>
          <button type="button" class="text-button" data-action="reminder-reset-default">${iconSvg('refresh')} ${escapeHtml(t('reminderResetDefaultBtn'))}</button>
        </div>
        <textarea class="input reminder-textarea" id="reminderMessageInput" name="reminderMessage" rows="3" maxlength="1500" placeholder="${escapeHtml(t('reminderMessagePlaceholder'))}">${escapeHtml(messageValue)}</textarea>
      </div>

      <fieldset class="reminder-schedule-box">
        <legend>${escapeHtml(t('reminderScheduleHeading'))}</legend>
        <label class="check-row reminder-enable-row">
          <input type="checkbox" name="enabled" ${schedule.enabled ? 'checked' : ''} />
          <span>${escapeHtml(t('reminderEnableLabel'))}</span>
        </label>
        <label class="field-group">
          <span>${escapeHtml(t('reminderRepeatLabel'))}</span>
          <select class="input" name="repeat" id="reminderRepeatSelect">
            <option value="once" ${schedule.repeat === 'once' ? 'selected' : ''}>${escapeHtml(t('reminderRepeatOnce'))}</option>
            <option value="monthly" ${schedule.repeat === 'monthly' ? 'selected' : ''}>${escapeHtml(t('reminderRepeatMonthly'))}</option>
          </select>
        </label>
        <div class="field-grid">
          <label class="field-group ${schedule.repeat === 'monthly' ? 'hidden' : ''}" data-reminder-field="once">
            <span>${escapeHtml(t('reminderDateLabel'))}</span>
            <input class="input" name="date" type="date" value="${escapeHtml(defaultDate)}" />
          </label>
          <label class="field-group ${schedule.repeat === 'monthly' ? '' : 'hidden'}" data-reminder-field="monthly">
            <span>${escapeHtml(t('reminderDayOfMonthLabel'))}</span>
            <input class="input money-input" name="dayOfMonth" type="number" min="1" max="31" step="1" inputmode="numeric" value="${escapeHtml(defaultDay)}" />
          </label>
          <label class="field-group">
            <span>${escapeHtml(t('reminderTimeLabel'))}</span>
            <input class="input" name="time" type="time" value="${escapeHtml(defaultTime)}" />
          </label>
        </div>
      </fieldset>

      <div class="reminder-send-grid">
        <button type="button" class="button button-primary" data-action="reminder-send-whatsapp">${iconSvg('send')} ${escapeHtml(t('reminderWhatsappBtn'))}</button>
        <button type="button" class="button button-quiet" data-action="reminder-send-sms">${iconSvg('smartphone')} ${escapeHtml(t('reminderSmsBtn'))}</button>
        <button type="button" class="button button-quiet" data-action="reminder-copy">${iconSvg('copy')} ${escapeHtml(t('reminderCopyBtn'))}</button>
        <button type="button" class="button button-quiet" data-action="reminder-export-ics">${iconSvg('calendar')} ${escapeHtml(t('reminderCalendarBtn'))}</button>
      </div>
      <p id="reminderCopyStatus" class="reminder-copy-status" role="status" aria-live="polite" hidden></p>

      <div class="dialog-actions">
        <button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button>
        <button class="button button-primary" type="submit">${escapeHtml(t('reminderSaveMessageBtn'))}</button>
      </div>
    </form>
  </div>`;
}

function renderPaymentDialog(collection, item) {
  if (!item) return '';
  const name = itemDisplayName(item);
  const defaultAmount = getRecordPendingAmount(collection, item);
  const now = new Date();
  const dateVal = formatLocalDateInput(now);
  const timeVal = formatLocalTimeInput(now);
  const subLabel = collection === 'loans'
    ? `${escapeHtml(t('remainingBalance'))}: <strong class="money">${formatINR(normalizeLoan(item).outstandingBalance)}</strong>`
    : collection === 'shortLoans'
      ? `${escapeHtml(t('reminderPendingLabel'))}: <strong class="money">${formatINR(getShortLoanRemaining(item))}</strong>`
      : `${escapeHtml(t('monthlyReceived'))}: <strong class="money">${formatINR(Number(item.monthlyAmount) || 0)}</strong>`;

  return dialogShell(t('paymentModalTitle'), `
    <input type="hidden" name="collection" value="${escapeHtml(collection)}" />
    <input type="hidden" name="id" value="${escapeHtml(item.id)}" />
    <p class="muted">${escapeHtml(name)} · ${subLabel}</p>
    <label class="field-group">
      <span>${escapeHtml(t('paymentAmountLabel'))}</span>
      <input class="input money-input" name="amount" type="number" min="1" step="1" inputmode="numeric" required value="${Math.max(1, defaultAmount || 0)}" />
    </label>
    <div class="field-grid">
      <label class="field-group">
        <span>${escapeHtml(t('paymentDateLabel'))}</span>
        <input class="input" name="date" type="date" required value="${escapeHtml(dateVal)}" />
      </label>
      <label class="field-group">
        <span>${escapeHtml(t('paymentTimeLabel'))}</span>
        <input class="input" name="time" type="time" required value="${escapeHtml(timeVal)}" />
      </label>
    </div>
    <label class="field-group">
      <span>${escapeHtml(t('paymentNoteLabel'))}</span>
      <input class="input" name="note" maxlength="200" placeholder="${escapeHtml(t('paymentNotePlaceholder'))}" />
    </label>
  `, 'payment', t('paymentSaveBtn'));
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

function renderConfirmRestoreDialog() {
  const counts = activeDialog?.counts || { loans: 0, assets: 0, incomes: 0, bills: 0, expenses: 0 };
  return `<div class="dialog-body">
    <div class="dialog-head">
      <div><p class="eyebrow">${escapeHtml(t('appName'))}</p><h2>${escapeHtml(t('importJsonTitle'))}</h2></div>
      <button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button>
    </div>
    <p class="confirm-copy">${escapeHtml(t('importJsonMessage', counts))}</p>
    <div class="dialog-actions">
      <button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button>
      <button class="button button-primary" type="button" data-action="confirm-restore-now">${iconSvg('upload')} ${escapeHtml(t('importJsonConfirm'))}</button>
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
  const safeId = typeof CSS !== 'undefined' && typeof CSS.escape === 'function'
    ? CSS.escape(String(loanId))
    : String(loanId).replace(/["\\]/g, '\\$&');

  const readout = document.querySelector(`[data-sim-readout="${safeId}"]`);
  if (readout) readout.textContent = `+${formatINR(simState.extraMonthly)}${t('perMonthShort')}`;

  const resultsContainer = document.querySelector(`[data-sim-results="${safeId}"]`);
  if (resultsContainer) resultsContainer.innerHTML = renderSimulatorResultsHtml(simResult, loan);

  const noteEl = document.querySelector(`[data-sim-note="${safeId}"]`);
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

  const tbody = document.querySelector(`[data-sim-schedule="${safeId}"]`);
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
    if (amount > 0 && item.isStarter) item.isStarter = false;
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
  const sharedLists = [
    ...(state.incomes || []),
    ...(state.properties || []),
    ...(state.loans || []),
    ...(state.shortLoans || []),
    ...(state.buckets || []),
    ...(state.insurances || []),
    ...(state.transactions || [])
  ];
  if (collection === 'groups') {
    state.groups = state.groups.filter(group => group.id !== id);
    state.members.forEach(person => { person.groupIds = (person.groupIds || []).filter(groupId => groupId !== id); });
    sharedLists.forEach(item => {
      const access = itemAccess(item);
      item.sharedWith = { private: access.private, groups: access.groups.filter(groupId => groupId !== id), members: [...access.members] };
    });
    if (state.viewerRole === id) state.viewerRole = 'self';
  } else if (collection === 'members') {
    state.members = state.members.filter(member => member.id !== id);
    sharedLists.forEach(item => {
      const access = itemAccess(item);
      item.sharedWith = { private: access.private, groups: [...access.groups], members: access.members.filter(memberId => memberId !== id) };
    });
    if (state.viewerRole === id) state.viewerRole = 'self';
  } else {
    state[collection] = (state[collection] || []).filter(item => String(item.id) !== String(id));
    if (collection === 'loans') {
      loanSimState.delete(String(id));
      state.properties.forEach(asset => {
        if (String(asset.linkedLoanId) === String(id)) asset.linkedLoanId = null;
      });
    }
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
      Object.assign(existing, { name, type, principal, baseRent, tenantLightBill, monthlyAmount, notes, isStarter: false });
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.incomes.unshift({ id, name, type, principal, baseRent, tenantLightBill, monthlyAmount, notes, isStarter: false, sharedWith: { private: false, groups: ['grp_family'], members: [] }, ...normalizeReminderFields({}) });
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

  const rawAsset = { assetType, icon, name, note, isStarter: false };
  if (assetType === 'real_estate') {
    rawAsset.propertySubtype = String(values.get('propertySubtype') || 'house');
    rawAsset.locality = String(values.get('locality') || '').trim();
    rawAsset.areaSqft = Math.max(0, Number(values.get('areaSqft')) || 0);
    rawAsset.purchaseYear = Number(values.get('purchaseYearRE')) || new Date().getFullYear();
    rawAsset.purchasePrice = Math.max(0, Number(values.get('purchasePriceRE')) || 0);
    rawAsset.appreciationRate = Number.isFinite(Number(values.get('appreciationRate'))) ? Number(values.get('appreciationRate')) : 7;
    const linkedRaw = String(values.get('linkedLoanId') || '').trim();
    rawAsset.linkedLoanId = linkedRaw || null;
    const overrideRaw = String(values.get('manualValueOverrideRE') || '').trim();
    rawAsset.manualValueOverride = overrideRaw === '' ? null : Math.max(0, Number(overrideRaw) || 0);
    rawAsset.value = getAssetCurrentValue(rawAsset, state.loans);
  } else if (assetType === 'vehicle') {
    rawAsset.vehicleType = String(values.get('vehicleType') || 'bike');
    rawAsset.modelName = String(values.get('modelName') || '').trim();
    rawAsset.purchaseYear = Number(values.get('purchaseYearVeh')) || new Date().getFullYear();
    rawAsset.purchasePrice = Math.max(0, Number(values.get('purchasePriceVeh')) || 0);
    const overrideRaw = String(values.get('manualValueOverrideVeh') || '').trim();
    rawAsset.manualValueOverride = overrideRaw === '' ? null : Math.max(0, Number(overrideRaw) || 0);
    rawAsset.value = getAssetCurrentValue(rawAsset, state.loans);
  } else {
    rawAsset.value = Math.max(0, Number(values.get('value')) || 0);
  }

  const normalized = normalizeAsset(rawAsset, state.loans);

  if (existingId) {
    const existing = findItem('properties', existingId);
    if (existing) {
      delete existing.nameKey;
      delete existing.noteKey;
      Object.assign(existing, normalized, { id: existing.id, sharedWith: existing.sharedWith });
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.properties.unshift({ ...normalized, id, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function saveReviewValueForm(form) {
  const values = new FormData(form);
  const existing = findItem('properties', values.get('id'));
  if (!existing) return;
  const rawOverride = String(values.get('manualValueOverride') || '').trim();
  existing.manualValueOverride = rawOverride === '' ? null : Math.max(0, Math.round(Number(rawOverride) || 0));
  existing.isStarter = false;
  existing.value = getAssetCurrentValue(existing, state.loans);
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
    notes: String(values.get('notes') || '').trim(),
    isStarter: false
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
  state.loans.unshift({ id, ...payload, open: true, sharedWith: { private: false, groups: ['grp_family'], members: [] }, ...normalizeReminderFields({}) });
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

function saveInsuranceForm(form) {
  const values = new FormData(form);
  const existingId = String(values.get('id') || '').trim();
  const payload = normalizeInsurance({
    policyName: String(values.get('policyName') || '').trim(),
    insurer: String(values.get('insurer') || '').trim(),
    policyType: String(values.get('policyType') || 'health'),
    billingCycle: String(values.get('billingCycle') || 'annual'),
    sumAssured: Math.max(0, Number(values.get('sumAssured')) || 0),
    premiumAmount: Math.max(0, Number(values.get('premiumAmount')) || 0),
    renewalDate: String(values.get('renewalDate') || '').trim(),
    notes: String(values.get('notes') || '').trim(),
    isStarter: false
  });
  state.insurances = Array.isArray(state.insurances) ? state.insurances : [];

  if (existingId) {
    const existing = findItem('insurances', existingId);
    if (existing) {
      delete existing.nameKey;
      Object.assign(existing, payload, { id: existing.id, sharedWith: existing.sharedWith });
    }
    closeDialog();
    persist();
    showToast(t('savedToast'));
    return;
  }

  const id = Date.now();
  state.insurances.unshift({ ...payload, id, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function saveExpenseEditForm(form) {
  const values = new FormData(form);
  const existing = findItem('transactions', values.get('id'));
  if (!existing) return;
  delete existing.nameKey;
  const title = String(values.get('name') || '').trim();
  const amount = Math.max(1, Math.round(Number(values.get('amount')) || 0));
  const dateStr = String(values.get('date') || '').trim() || new Date().toISOString().slice(0, 10);
  const rawCat = String(values.get('categoryId') || '').trim();
  existing.title = title;
  existing.amount = amount;
  existing.date = dateStr;
  existing.monthKey = getMonthKey(dateStr);
  existing.categoryId = rawCat ? (Number.isNaN(Number(rawCat)) ? rawCat : Number(rawCat)) : null;
  closeDialog();
  persist();
  showToast(t('savedToast'));
}

function saveArchiveMonthForm(form) {
  const values = new FormData(form);
  const monthKey = String(values.get('monthKey') || getMonthKey());
  const clearExpenses = Boolean(form.elements.clearExpenses?.checked);
  const totals = getTotals(false, monthKey);
  const result = archiveMonthRecord(state.monthlyHistory, totals.monthSummary, state.buckets, {
    clearExpenses,
    transactions: state.transactions
  });
  state.monthlyHistory = result.history;
  state.transactions = result.transactions;
  if (state.reminderDismissedMonth === monthKey) state.reminderDismissedMonth = '';
  closeDialog();
  persist();
  showToast(t(clearExpenses ? 'reportArchivedClearedToast' : 'reportArchivedToast', { month: formatMonthLabel(monthKey, state.language || 'en') }));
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

function readReminderForm(form) {
  const values = new FormData(form);
  const collection = String(values.get('collection') || '').trim();
  const id = String(values.get('id') || '').trim();
  const repeat = String(values.get('repeat') || 'once') === 'monthly' ? 'monthly' : 'once';
  const enabled = Boolean(form.elements.enabled?.checked);
  const dateRaw = String(values.get('date') || '').trim();
  const dayRaw = Number(values.get('dayOfMonth'));
  const dayOfMonth = Number.isFinite(dayRaw) ? Math.max(1, Math.min(31, Math.round(dayRaw))) : null;
  const timeRaw = String(values.get('time') || '10:00').trim();
  const schedule = normalizeReminderSchedule({
    enabled,
    repeat,
    date: dateRaw,
    dayOfMonth: repeat === 'monthly' ? (dayOfMonth || new Date().getDate()) : dayOfMonth,
    time: timeRaw
  });
  const borrowerPhone = String(values.get('borrowerPhone') || '').trim().slice(0, 32);
  const reminderMessage = String(values.get('reminderMessage') ?? '').slice(0, 1500);
  return { collection, id, borrowerPhone, reminderMessage, schedule };
}

function applyReminderFormToItem(form, { markReminded = false } = {}) {
  const parsed = readReminderForm(form);
  const item = findItem(parsed.collection, parsed.id);
  if (!item) return null;
  item.borrowerPhone = parsed.borrowerPhone;
  item.reminderMessage = parsed.reminderMessage;
  item.reminderSchedule = parsed.schedule;
  if (markReminded) item.lastRemindedAt = new Date().toISOString();
  persist();
  return { item, ...parsed };
}

function saveReminderForm(form) {
  const saved = applyReminderFormToItem(form, { markReminded: false });
  if (!saved) return;
  closeDialog();
  showToast(t('reminderSavedToast'));
}

function downloadReminderIcs(form) {
  const saved = applyReminderFormToItem(form, { markReminded: false });
  if (!saved) return;
  const { item, collection, reminderMessage, schedule } = saved;
  const title = buildReminderIcsTitle(collection, item);
  const description = reminderMessage.trim() || buildDefaultReminderMessage(collection, item, schedule);
  const effectiveSchedule = {
    ...schedule,
    date: schedule.date || (collection === 'shortLoans' && item.dueDate ? item.dueDate : formatLocalDateInput(new Date())),
    dayOfMonth: schedule.dayOfMonth || new Date().getDate(),
    time: schedule.time || '10:00'
  };
  const icsContent = buildReminderIcs({
    id: `${collection}-${item.id}`,
    title,
    description,
    schedule: effectiveSchedule
  });
  const blob = new Blob([icsContent], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `pribudget-reminder-${sanitizeFilename(itemDisplayName(item))}.ics`;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(t('reminderCalendarToast'));
}

function copyReminderMessage(form) {
  const saved = applyReminderFormToItem(form, { markReminded: true });
  if (!saved) return;
  const text = saved.reminderMessage.trim() || buildDefaultReminderMessage(saved.collection, saved.item, saved.schedule);
  const statusEl = document.getElementById('reminderCopyStatus');
  const report = (ok) => {
    const msg = t(ok ? 'reminderCopiedStatus' : 'reminderCopyFailedStatus');
    if (statusEl) {
      statusEl.textContent = msg;
      statusEl.classList.toggle('is-error', !ok);
      statusEl.hidden = false;
    }
    showToast(msg, !ok);
  };
  const legacyCopy = () => {
    const prevFocus = document.activeElement;
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.className = 'visually-hidden-copy';
    document.body.append(area);
    area.select();
    try {
      return document.execCommand('copy');
    } catch {
      return false;
    } finally {
      area.remove();
      prevFocus?.focus?.({ preventScroll: true });
    }
  };
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => report(true)).catch(() => report(legacyCopy()));
  } else {
    report(legacyCopy());
  }
}

function savePaymentForm(form) {
  const values = new FormData(form);
  const collection = String(values.get('collection') || '').trim();
  const id = String(values.get('id') || '').trim();
  const item = findItem(collection, id);
  if (!item) return;

  const amount = Math.max(1, Math.round(Number(values.get('amount')) || 0));
  const dateStr = String(values.get('date') || '').trim() || formatLocalDateInput(new Date());
  const timeStr = String(values.get('time') || '').trim() || formatLocalTimeInput(new Date());
  const note = String(values.get('note') || '').trim().slice(0, 200);
  const paidAt = `${dateStr}T${timeStr}`;
  const entryId = `pay_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const history = normalizePaymentHistory(item.paymentHistory);
  const entry = { id: entryId, amount, paidAt, note };

  if (collection === 'loans') {
    const updated = applyCustomLoanPayment(item, amount);
    item.outstandingBalance = updated.outstandingBalance;
    item.amountPaid = updated.amountPaid;
    item.isStarter = false;
    const txId = `tx_emi_${item.id}_${Date.now()}`;
    state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
    state.transactions.unshift({
      id: txId,
      monthKey: getMonthKey(dateStr),
      kind: 'emi',
      linkedId: item.id,
      categoryId: null,
      title: `${itemDisplayName(item)} EMI`,
      amount,
      date: dateStr,
      sharedWith: item.sharedWith || { private: false, groups: ['grp_family'], members: [] }
    });
    entry.principalPaid = updated.principalPaid;
    entry.interestPaid = updated.interestPaid;
    entry.txId = txId;
    history.unshift(entry);
    item.paymentHistory = normalizePaymentHistory(history);
    closeDialog();
    persist();
    showToast(t('paymentLoanSavedToast', {
      amount: formatINR(amount),
      principal: formatINR(updated.principalPaid),
      interest: formatINR(updated.interestPaid)
    }));
    return;
  }

  history.unshift(entry);
  item.paymentHistory = normalizePaymentHistory(history);
  if (collection === 'shortLoans') {
    const remaining = getShortLoanRemaining(item);
    if (remaining <= 0) {
      item.settledAt = paidAt;
    }
  } else if (collection === 'incomes') {
    item.isStarter = false;
  }

  closeDialog();
  persist();
  showToast(t('paymentSavedToast', {
    amount: formatINR(amount),
    when: formatDateTimeDisplay(paidAt, state.language || 'en')
  }));
}

function deletePaymentEntry(collection, id, paymentId) {
  const item = findItem(collection, id);
  if (!item) return;
  const history = normalizePaymentHistory(item.paymentHistory);
  const removed = history.find(entry => String(entry.id) === String(paymentId));
  if (!removed) return;
  item.paymentHistory = history.filter(entry => String(entry.id) !== String(paymentId));

  if (collection === 'loans') {
    if (removed.principalPaid) {
      const norm = normalizeLoan(item);
      const nextBal = Math.round(norm.outstandingBalance + removed.principalPaid);
      item.outstandingBalance = norm.originalPrincipal > 0 ? Math.min(norm.originalPrincipal, nextBal) : nextBal;
      item.amountPaid = Math.max(0, Math.round(norm.originalPrincipal - item.outstandingBalance));
    }
    if (removed.txId) {
      state.transactions = (state.transactions || []).filter(tx => String(tx.id) !== String(removed.txId));
    }
  } else if (collection === 'shortLoans') {
    if (item.settledAt && getShortLoanRemaining(item) > 0) {
      item.settledAt = null;
    }
  }

  persist();
  showToast(t('paymentDeletedToast'));
}

let pinLockoutTimer = null;

function stopPinLockoutTimer() {
  if (pinLockoutTimer) {
    clearInterval(pinLockoutTimer);
    pinLockoutTimer = null;
  }
}

function renderPinLockoutState(scope = getPinScope()) {
  const status = getPinLockoutStatus(scope);
  if (status.locked) {
    pinUnlockError.textContent = t('pinLockedOut', { seconds: status.remainingSeconds });
    pinUnlockError.hidden = false;
    if (!pinLockoutTimer) {
      pinLockoutTimer = setInterval(() => {
        const next = getPinLockoutStatus(getPinScope());
        if (!next.locked) {
          stopPinLockoutTimer();
          if (pinUnlockError && !pinOverlay.hidden) {
            pinUnlockError.hidden = true;
            pinUnlockError.textContent = '';
          }
          return;
        }
        if (pinUnlockError && !pinOverlay.hidden) {
          pinUnlockError.textContent = t('pinLockedOut', { seconds: next.remainingSeconds });
          pinUnlockError.hidden = false;
        }
      }, 1000);
    }
    return true;
  }
  stopPinLockoutTimer();
  return false;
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
    const lockStatus = getPinLockoutStatus(scope);
    if (lockStatus.locked) {
      showToast(t('pinLockedOut', { seconds: lockStatus.remainingSeconds }), true);
      return;
    }
    const currentPin = String(values.get('currentPin') || '').trim();
    const valid = await verifyPinForScope(scope, currentPin);
    if (!valid) {
      const next = getPinLockoutStatus(scope);
      showToast(next.locked ? t('pinLockedOut', { seconds: next.remainingSeconds }) : t('pinWrongCurrent'), true);
      return;
    }
  }
  try {
    await setPinForScope(scope, newPin);
    stopPinLockoutTimer();
    form.reset();
    refresh();
    showToast(t('pinSaved'));
  } catch (error) {
    showToast(error.message || t('authFailed'), true);
  }
}

async function handlePinDigitInput(digit) {
  const scope = getPinScope();
  if (renderPinLockoutState(scope)) {
    pinEntryBuffer = '';
    updatePinDots();
    return;
  }
  if (pinVerifying || pinEntryBuffer.length >= 4) return;
  pinEntryBuffer += digit;
  pinUnlockError.hidden = true;
  updatePinDots();
  if (pinEntryBuffer.length === 4) {
    pinVerifying = true;
    const ok = await verifyPinForScope(scope, pinEntryBuffer);
    pinVerifying = false;
    if (ok) {
      stopPinLockoutTimer();
      pinEntryBuffer = '';
      pinVisible = false;
      hidePinLock();
      refresh();
      maybeOpenFirstTimeGuide();
    } else {
      pinEntryBuffer = '';
      updatePinDots();
      const status = getPinLockoutStatus(scope);
      if (status.locked) {
        renderPinLockoutState(scope);
      } else {
        pinUnlockError.textContent = t('pinAttemptsLeft', { count: status.attemptsLeft });
        pinUnlockError.hidden = false;
      }
    }
  }
}

function saveProfileForm(form) {
  const values = new FormData(form);
  state.profile = normalizeProfile({
    fullName: values.get('fullName'),
    occupation: values.get('occupation'),
    organization: values.get('organization'),
    city: values.get('city'),
    financialGoal: values.get('financialGoal'),
    savingsTargetPercent: values.get('savingsTargetPercent'),
    avatarInitials: values.get('avatarInitials'),
    avatarColor: values.get('avatarColor')
  });
  persist();
  showToast(t('profileSavedToast'));
}

function handleFormSubmit(form) {
  const formType = form.dataset.form;
  if (formType === 'profile') return saveProfileForm(form);
  if (formType === 'gemini-key') {
    const values = new FormData(form);
    saveGeminiApiKey(values.get('apiKey'));
    saveGeminiModel(values.get('model'));
    refresh();
    showToast(hasGeminiKey() ? t('aiKeySaved') : t('aiKeyCleared'));
    return;
  }
  if (formType === 'ai-proxy-url') {
    const values = new FormData(form);
    const saved = saveAiProxyUrl(values.get('proxyUrl'));
    probeBuiltInAi({ force: true }).then(() => {
      if (state.activePage === 'settings' && pinOverlay.hidden) refresh();
      if (aiDialog?.open) renderAiDrawer();
    });
    refresh();
    showToast(saved ? t('aiProxySavedToast') : t('aiProxyClearedToast'));
    return;
  }
  if (formType === 'ai-prompt') {
    const values = new FormData(form);
    const prompt = String(values.get('prompt') || '').trim();
    if (prompt) runAiPromptAndRender(prompt);
    return;
  }
  if (formType === 'income') return saveIncomeForm(form);
  if (formType === 'property') return savePropertyForm(form);
  if (formType === 'review-value') return saveReviewValueForm(form);
  if (formType === 'loan') return saveLoanForm(form);
  if (formType === 'bill') return saveBillForm(form);
  if (formType === 'insurance') return saveInsuranceForm(form);
  if (formType === 'expense-edit') return saveExpenseEditForm(form);
  if (formType === 'part-payment') return savePartPaymentForm(form);
  if (formType === 'reminder') return saveReminderForm(form);
  if (formType === 'payment') return savePaymentForm(form);
  if (formType === 'archive-month') return saveArchiveMonthForm(form);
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
    const title = String(values.get('name') || '').trim();
    const amount = Math.max(1, Math.round(Number(values.get('amount')) || 0));
    const dateStr = String(values.get('date') || '').trim() || new Date().toISOString().slice(0, 10);
    const rawCat = String(values.get('categoryId') || '').trim();
    const categoryId = rawCat ? (Number.isNaN(Number(rawCat)) ? rawCat : Number(rawCat)) : null;
    state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
    state.transactions.unshift({
      id: `tx_exp_${Date.now()}`,
      monthKey: getMonthKey(dateStr),
      kind: 'expense',
      linkedId: null,
      categoryId,
      title,
      amount,
      date: dateStr,
      sharedWith: { private: false, groups: ['grp_family'], members: [] }
    });
    form.reset(); persist(); showToast(t('savedToast')); return;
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
      sharedWith: { private: false, groups: ['grp_family'], members: [] },
      ...normalizeReminderFields({})
    });
    form.reset(); persist(); return;
  }
  if (formType === 'history') {
    const totals = getTotals(false);
    const result = archiveMonthRecord(state.monthlyHistory, totals.monthSummary, state.buckets, {
      clearExpenses: false,
      transactions: state.transactions
    });
    state.monthlyHistory = result.history;
    persist();
  }
}

function formatLastSyncLabel(isoTime) {
  if (!isoTime) return '';
  const ts = Date.parse(isoTime);
  if (!Number.isFinite(ts)) return '';
  try {
    const formatted = new Date(ts).toLocaleString(`${state.language || 'en'}-IN`, {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit'
    });
    return t('cloudLastSynced', { time: formatted });
  } catch {
    return '';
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
    const online = typeof navigator === 'undefined' ? true : navigator.onLine;
    let pillClass = 'is-offline';
    let pillLabel = t('cloudStatusLocal');
    let detailLine = t('cloudNotConfigured');

    if (isCloud) {
      const effectiveStatus = !online ? 'offline' : cloud.status;
      if (effectiveStatus === 'syncing') {
        pillClass = 'is-syncing';
        pillLabel = t('cloudStatusSyncing');
        detailLine = t('cloudSyncing');
      } else if (effectiveStatus === 'offline') {
        pillClass = 'is-offline';
        pillLabel = t('cloudStatusOffline');
        detailLine = hasPendingCloudSync(user.id) ? t('cloudOfflinePending') : t('cloudOffline');
      } else if (effectiveStatus === 'error') {
        pillClass = 'is-error';
        pillLabel = t('cloudStatusError');
        detailLine = cloud.detail || t('cloudCouldNotConnect');
      } else {
        pillClass = 'is-synced';
        pillLabel = t('cloudStatusSynced');
        detailLine = formatLastSyncLabel(getLastSyncedAt(user.id)) || t('cloudSynced');
      }
    }

    const syncBusy = isCloud && cloud.status === 'syncing';
    panel.innerHTML = `<div class="cloud-panel">
      <div class="cloud-panel-top">
        <p class="cloud-user-line"><strong>${escapeHtml(label)}</strong></p>
        <span class="cloud-sync-pill ${pillClass}" role="status" aria-live="polite">
          <span class="cloud-sync-dot" aria-hidden="true"></span>
          <span>${escapeHtml(pillLabel)}</span>
        </span>
      </div>
      <p class="cloud-status ${cloud.status === 'error' ? 'cloud-error' : ''}">${escapeHtml(detailLine)}</p>
      <div class="settings-actions-row">
        ${isCloud ? `<button class="button button-quiet compact-action" type="button" data-action="cloud-sync-now" ${syncBusy ? 'disabled' : ''}>${iconSvg('refresh')} ${escapeHtml(syncBusy ? t('cloudStatusSyncing') : t('cloudSyncNow'))}</button>` : ''}
        <button class="button button-quiet danger-text compact-action" type="button" data-action="cloud-signout">${iconSvg('logout')} ${escapeHtml(t('signOut'))}</button>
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

function setPage(page, options = {}) {
  const { push = true, replace = false, billsTab = null } = options;
  const targetPage = VALID_PAGES.includes(page) ? page : 'overview';
  const prevPage = state.activePage;
  const prevBillsTab = activeBillsTab;
  if (targetPage === 'bills' && billsTab && VALID_BILLS_TABS.includes(billsTab)) {
    activeBillsTab = billsTab;
  }
  state.activePage = targetPage;
  const changed = targetPage !== prevPage || (targetPage === 'bills' && activeBillsTab !== prevBillsTab);
  if (hasInitializedHistory && !isHandlingPopstate) {
    if (replace) {
      history.replaceState({ page: targetPage, billsTab: activeBillsTab, modal: null }, '', pageHashUrl(targetPage, activeBillsTab));
    } else if (push && changed) {
      history.pushState({ page: targetPage, billsTab: activeBillsTab, modal: null }, '', pageHashUrl(targetPage, activeBillsTab));
    }
  }
  persist();
  document.getElementById('appContent')?.focus({ preventScroll: true });
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function setBillsTab(tab, options = {}) {
  const safeTab = VALID_BILLS_TABS.includes(tab) ? tab : 'fixed';
  setPage('bills', { ...options, billsTab: safeTab });
}

function togglePaidTransaction(kind, linkedId, title, amount, categoryId = null) {
  const mk = getMonthKey();
  state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
  const existingIdx = state.transactions.findIndex(
    tx => tx.monthKey === mk && tx.kind === kind && String(tx.linkedId) === String(linkedId)
  );
  if (existingIdx >= 0) {
    state.transactions.splice(existingIdx, 1);
    persist();
    showToast(t('markedUnpaidToast'));
    return;
  }
  state.transactions.unshift({
    id: `tx_${kind}_${linkedId}_${Date.now()}`,
    monthKey: mk,
    kind,
    linkedId,
    categoryId,
    title,
    amount: Math.max(0, Math.round(Number(amount) || 0)),
    date: new Date().toISOString().slice(0, 10),
    sharedWith: { private: false, groups: ['grp_family'], members: [] }
  });
  persist();
  showToast(t('markedPaidToast'));
}

function buildMonthlyReportText(monthKey = getMonthKey()) {
  const archived = (state.monthlyHistory || []).find(item => item.monthKey === monthKey && activeDialog?.isArchivedView) || null;
  const totals = getTotals(true, monthKey);
  const label = formatMonthLabel(monthKey, state.language || 'en');
  const income = archived ? (Number(archived.income) || 0) : totals.monthlyInflow;
  const emisPaid = archived ? (Number(archived.emisPaid) || 0) : totals.paidEmisTotal;
  const billsPaid = archived ? (Number(archived.billsPaid) || 0) : totals.paidBillsTotal;
  const insPaid = archived ? (Number(archived.insurancesPaid) || 0) : totals.paidInsurancesTotal;
  const daily = archived ? (Number(archived.dailyExpenses) || 0) : totals.dailyExpensesTotal;
  const out = archived ? (Number(archived.totalOutflow) || (emisPaid + billsPaid + insPaid + daily)) : totals.actualOutflow;
  const saved = archived ? (Number(archived.netSaved) || 0) : totals.netSaved;
  const nw = archived ? (Number(archived.netWorth) || 0) : totals.netWorth;

  const lines = [
    `${t('appName')} — ${t('reportTitle', { month: label })}`,
    '--------------------------------',
    `${t('monthlyInflow')}: ${formatINR(income)}`,
    `${t('historyEmisPaid')}: ${formatINR(emisPaid)}`,
    `${t('historyBillsPaid')}: ${formatINR(billsPaid)}`,
    `${t('historyInsurancesPaid')}: ${formatINR(insPaid)}`,
    `${t('smallExpenses')}: ${formatINR(daily)}`,
    `${t('reportTotalOutflow')}: ${formatINR(out)}`,
    `${t('netSaved')}: ${formatINR(saved)}`,
    `${t('netWorth')}: ${formatINR(nw)}`
  ];
  return lines.join('\n');
}

async function shareMonthlyReport(monthKey = getMonthKey()) {
  const text = buildMonthlyReportText(monthKey);
  const title = `${t('appName')} · ${formatMonthLabel(monthKey, state.language || 'en')}`;
  if (typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return;
    } catch (error) {
      if (error?.name === 'AbortError') return;
    }
  }
  const waUrl = `https://wa.me/?text=${encodeURIComponent(text)}`;
  window.open(waUrl, '_blank', 'noopener,noreferrer');
  showToast(t('reportWhatsappOpenedToast'));
}

async function copyMonthlyReport(monthKey = getMonthKey()) {
  const text = buildMonthlyReportText(monthKey);
  try {
    await navigator.clipboard.writeText(text);
    showToast(t('reportCopiedToast'));
  } catch {
    showToast(t('reportCopyFailedToast'), true);
  }
}

function setLanguagePreference(language) {
  state.language = language;
  state.updatedAt = new Date().toISOString();
  saveLanguagePreference(language);
  setLanguage(language);
  saveState(stateSnapshot());
  refresh();
  if (activeDialog) drawDialog();
  if (guideDialog?.open && guideDialogContent) {
    guideDialogContent.innerHTML = renderGuideDialogHtml(guideStep);
    translateDom(guideDialogContent);
  }
}

function handleAction(action, target) {
  if (action === 'go-back') {
    if (dialog.open) return closeDialog();
    if (aiDialog?.open) return closeAiDrawer();
    if (guideDialog?.open) return closeGuideModal(true);
    if (state.activePage !== 'overview') {
      if (window.history.length > 1 && history.state?.page === state.activePage) {
        window.history.back();
      } else {
        setPage('overview', { replace: true });
      }
    }
    return;
  }
  if (action === 'go-settings') return setPage('settings');
  if (action === 'go-profile') return setPage('profile');
  if (action === 'go-manage-circles') {
    setPage('settings');
    requestAnimationFrame(() => {
      document.getElementById('settingsGroupsSection')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return;
  }
  if (action === 'add-income') return openDialog('income');
  if (action === 'edit-income') return openDialog('income', { item: findItem('incomes', target.dataset.id) });
  if (action === 'add-property') return openDialog('property');
  if (action === 'edit-property') return openDialog('property', { item: findItem('properties', target.dataset.id) });
  if (action === 'review-value') return openDialog('review-value', { item: findItem('properties', target.dataset.id) });
  if (action === 'reset-auto-value') {
    const asset = findItem('properties', target.dataset.id);
    if (asset) {
      asset.manualValueOverride = null;
      asset.value = getAssetCurrentValue(asset, state.loans);
      closeDialog();
      persist();
      showToast(t('savedToast'));
    }
    return;
  }
  if (action === 'fetch-ai-estimate') return handleFetchAiEstimate(target.dataset.id);
  if (action === 'apply-ai-estimate') return handleApplyAiEstimate(target.dataset.id);
  if (action === 'add-loan') return openDialog('loan');
  if (action === 'edit-loan') return openDialog('loan', { item: findItem('loans', target.dataset.id) });
  if (action === 'add-bill') return openDialog('bill');
  if (action === 'edit-bill') return openDialog('bill', { item: findItem('buckets', target.dataset.id) });
  if (action === 'add-insurance') return openDialog('insurance');
  if (action === 'edit-insurance') return openDialog('insurance', { item: findItem('insurances', target.dataset.id) });
  if (action === 'edit-expense') return openDialog('expense', { item: findItem('transactions', target.dataset.id) });
  if (action === 'toggle-bill-paid') {
    const bill = findItem('buckets', target.dataset.id);
    if (bill) togglePaidTransaction('bill', bill.id, itemDisplayName(bill), bill.amount, bill.id);
    return;
  }
  if (action === 'toggle-insurance-paid') {
    const policy = findItem('insurances', target.dataset.id);
    if (policy) {
      const reserve = calculateInsuranceMonthlyReserve(policy);
      togglePaidTransaction('insurance', policy.id, itemDisplayName(policy), reserve, null);
    }
    return;
  }
  if (action === 'open-monthly-report') {
    const mk = target.dataset.monthKey || getMonthKey();
    const isArchivedView = target.dataset.archived === '1';
    return openDialog('monthly-report', { monthKey: mk, isArchivedView });
  }
  if (action === 'share-monthly-report') return shareMonthlyReport(target.dataset.monthKey || getMonthKey());
  if (action === 'copy-monthly-report') return copyMonthlyReport(target.dataset.monthKey || getMonthKey());
  if (action === 'print-monthly-report') { window.print(); return; }
  if (action === 'dismiss-month-reminder') {
    state.reminderDismissedMonth = String(target.dataset.monthKey || '');
    persist();
    return;
  }
  if (action === 'part-payment') return openDialog('part-payment', { item: findItem('loans', target.dataset.id) });
  if (action === 'open-reminder') {
    const collection = target.dataset.collection;
    const item = findItem(collection, target.dataset.id);
    if (item) return openDialog('reminder', { collection, item });
    return;
  }
  if (action === 'open-payment') {
    const collection = target.dataset.collection;
    const item = findItem(collection, target.dataset.id);
    if (item) return openDialog('payment', { collection, item });
    return;
  }
  if (action === 'delete-payment') {
    return deletePaymentEntry(target.dataset.collection, target.dataset.id, target.dataset.paymentId);
  }
  if (action === 'dismiss-due-reminders') {
    dueRemindersDismissed = true;
    renderApp(renderContext());
    return;
  }
  if (action === 'reminder-reset-default') {
    const form = target.closest('form[data-form="reminder"]');
    if (!form) return;
    const parsed = readReminderForm(form);
    const item = findItem(parsed.collection, parsed.id);
    const msgEl = form.elements.reminderMessage;
    if (item && msgEl) {
      msgEl.value = buildDefaultReminderMessage(parsed.collection, item, parsed.schedule);
      msgEl.focus();
    }
    return;
  }
  if (action === 'reminder-export-ics') {
    const form = target.closest('form[data-form="reminder"]');
    if (form && validateForm(form)) downloadReminderIcs(form);
    return;
  }
  if (action === 'reminder-send-whatsapp') {
    const form = target.closest('form[data-form="reminder"]');
    if (!form || !validateForm(form)) return;
    const saved = applyReminderFormToItem(form, { markReminded: true });
    if (!saved) return;
    const text = saved.reminderMessage.trim() || buildDefaultReminderMessage(saved.collection, saved.item, saved.schedule);
    window.open(buildWhatsAppUrl(saved.borrowerPhone, text), '_blank', 'noopener,noreferrer');
    return;
  }
  if (action === 'reminder-send-sms') {
    const form = target.closest('form[data-form="reminder"]');
    if (!form || !validateForm(form)) return;
    const saved = applyReminderFormToItem(form, { markReminded: true });
    if (!saved) return;
    const text = saved.reminderMessage.trim() || buildDefaultReminderMessage(saved.collection, saved.item, saved.schedule);
    window.location.href = buildSmsUrl(saved.borrowerPhone, text);
    return;
  }
  if (action === 'reminder-copy') {
    const form = target.closest('form[data-form="reminder"]');
    if (form && validateForm(form)) copyReminderMessage(form);
    return;
  }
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
      loan.isStarter = false;
      state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
      state.transactions.unshift({
        id: `tx_emi_${loan.id}_${Date.now()}`,
        monthKey: getMonthKey(),
        kind: 'emi',
        linkedId: loan.id,
        categoryId: null,
        title: `${itemDisplayName(loan)} EMI`,
        amount: Math.max(0, Math.round(normalizeLoan(loan).monthlyEmi || 0)),
        date: new Date().toISOString().slice(0, 10),
        sharedWith: loan.sharedWith || { private: false, groups: ['grp_family'], members: [] }
      });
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
  if (action === 'preview-role') { state.viewerRole = target.dataset.role; return setPage('overview'); }
  if (action === 'admin-view') { state.viewerRole = 'self'; persist(); return; }
  if (action === 'text-size') { state.largeText = !state.largeText; persist(); return; }
  if (action === 'legal-modal') return openDialog('legal', { legal: target.dataset.legal || 'privacy' });
  if (action === 'backup') return downloadBackup();
  if (action === 'export-csv') return downloadCsvExport();
  if (action === 'trigger-json-import') return document.getElementById('jsonImportInput')?.click();
  if (action === 'confirm-restore-now') return applyJsonRestore();
  if (action === 'reset') return resetLedger();
  if (action === 'open-ai') return openAiDrawer();
  if (action === 'close-ai') return closeAiDrawer();
  if (action === 'ai-tab') {
    if (aiState.tab === 'import') {
      const smsEl = document.getElementById('aiSmsInput');
      if (smsEl) aiState.smsDraft = smsEl.value;
    }
    aiState.tab = target.dataset.tab === 'import' ? 'import' : 'chat';
    renderAiDrawer();
    return;
  }
  if (action === 'ai-go-settings') { closeAiDrawer({ navigateTo: 'settings' }); return setPage('settings', { push: false }); }
  if (action === 'ai-prompt-chip') {
    const prompt = target.dataset.prompt || '';
    if (prompt) runAiPromptAndRender(prompt);
    return;
  }
  if (action === 'ai-confirm') return confirmAiProposal(Number(target.dataset.index));
  if (action === 'ai-cancel') return cancelAiProposal(Number(target.dataset.index));
  if (action === 'ai-sample-sms') {
    const sample = [
      'Dear Customer, A/C XX4321 debited by Rs. 1,450.00 on 22-12-26 at Sample Groceries via UPI. Ref 435190.',
      'Sample Bank: Rs. 13,727.00 debited from A/c XX8810 towards Sample Home Loan EMI on 05-12-26.',
      'Sample Bank: Your electricity bill of INR 1,920.00 paid to Sample Power Utility on 18-12-26.',
      'Sample Bank Alert: Your A/C XX4321 is credited with Rs. 55,000.00 on 01-12-26 Info: Monthly Salary.'
    ].join('\n\n');
    aiState.smsDraft = sample;
    const smsEl = document.getElementById('aiSmsInput');
    if (smsEl) smsEl.value = sample;
    return;
  }
  if (action === 'ai-parse-sms') return handleParseSmsClick();
  if (action === 'ai-trigger-csv') return document.getElementById('aiCsvInput')?.click();
  if (action === 'ai-import-select-all') {
    aiState.importItems.forEach(item => { item.selected = true; });
    updateAiImportPreviewDom();
    return;
  }
  if (action === 'ai-import-clear-all') {
    aiState.importItems.forEach(item => { item.selected = false; });
    updateAiImportPreviewDom();
    return;
  }
  if (action === 'ai-import-commit') return commitImportedTransactions();
  if (action === 'test-gemini-key') return handleTestGeminiKey();
  if (action === 'clear-gemini-key') {
    clearGeminiApiKey();
    refresh();
    showToast(t('aiKeyCleared'));
    return;
  }
  if (action === 'test-ai-proxy') return handleTestAiProxy();
  if (action === 'clear-ai-proxy') {
    saveAiProxyUrl('');
    probeBuiltInAi({ force: true }).then(() => {
      if (state.activePage === 'settings' && pinOverlay.hidden) refresh();
      if (aiDialog?.open) renderAiDrawer();
    });
    refresh();
    showToast(t('aiProxyClearedToast'));
    return;
  }
  if (action === 'install-pwa') return handleInstallPwa();
  if (action === 'dismiss-install-banner') {
    localStorage.setItem(INSTALL_DISMISSED_KEY, '1');
    const banner = document.getElementById('installBanner');
    if (banner) banner.hidden = true;
    return;
  }
  if (action === 'check-sw-update') return handleCheckSwUpdate();
  if (action === 'apply-sw-update') {
    if (waitingServiceWorker) {
      waitingServiceWorker.postMessage({ type: 'SKIP_WAITING' });
    } else {
      location.reload();
    }
    return;
  }
  if (action === 'cloud-sync-now') {
    if (cloud.authType !== 'cloud') return;
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      onCloudStatus('offline');
      showToast(t('cloudOffline'), true);
      return;
    }
    syncCloudNow(stateSnapshot()).then(result => {
      if (result?.status === 'error') showToast(t('cloudSyncFailed'), true);
      else if (result?.status === 'offline') showToast(t('cloudOffline'), true);
      else if (result?.status === 'pulled' || result?.status === 'synced') showToast(t('cloudSyncUpToDate'));
    }).catch(() => {
      showToast(t('cloudSyncFailed'), true);
    });
    return;
  }
  if (action === 'copy-upi-id') {
    const upiId = target.dataset.upiId || SUPPORT_UPI_ID;
    const statusEl = document.getElementById('supportCopyStatus');
    const reportCopy = (ok) => {
      const msg = t(ok ? 'supportCopiedMsg' : 'supportCopyFailMsg');
      if (statusEl) {
        statusEl.textContent = msg;
        statusEl.classList.toggle('is-error', !ok);
        statusEl.hidden = false;
      }
      showToast(msg, !ok);
    };
    const attemptLegacyCopy = () => {
      const previousFocus = document.activeElement;
      const field = document.createElement('textarea');
      field.value = upiId;
      field.setAttribute('readonly', '');
      field.className = 'visually-hidden-copy';
      document.body.append(field);
      field.select();
      try {
        return document.execCommand('copy');
      } catch {
        return false;
      } finally {
        field.remove();
        previousFocus?.focus?.({ preventScroll: true });
      }
    };
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(upiId).then(() => reportCopy(true)).catch(() => reportCopy(attemptLegacyCopy()));
    } else {
      reportCopy(attemptLegacyCopy());
    }
    return;
  }
  if (action === 'cloud-signout') return signOut();
  if (action === 'forgot-pin-logout') return signOut(true);
  if (action === 'lock-now') {
    clearPinUnlocked(getPinScope());
    showPinLock();
    return;
  }
  if (action === 'toggle-password') {
    const input = document.getElementById(target.dataset.target);
    if (input) {
      const show = input.type === 'password';
      input.type = show ? 'text' : 'password';
      target.setAttribute('aria-pressed', String(show));
      const isPin = input.dataset.kind === 'pin' || input.name?.toLowerCase().includes('pin');
      const label = t(show ? (isPin ? 'hidePin' : 'hidePassword') : (isPin ? 'showPin' : 'showPassword'));
      target.setAttribute('aria-label', label);
      target.title = label;
    }
    return;
  }
  if (action === 'toggle-pin-visibility') {
    pinVisible = !pinVisible;
    updatePinDots();
    return;
  }
  if (action === 'biometric-unlock') {
    attemptBiometricUnlock(false);
    return;
  }
  if (action === 'toggle-biometric') {
    handleToggleBiometric();
    return;
  }
  if (action === 'open-guide') {
    openGuideModal(0);
    return;
  }
  if (action === 'close-guide') {
    closeGuideModal(true);
    return;
  }
  if (action === 'guide-next') {
    openGuideModal(guideStep + 1);
    return;
  }
  if (action === 'guide-prev') {
    openGuideModal(guideStep - 1);
    return;
  }
  if (action === 'guide-jump') {
    const dest = target.dataset.pageTarget;
    closeGuideModal(true, { navigateTo: dest || null });
    if (dest) setPage(dest, { push: false });
    return;
  }
  if (action === 'dismiss-tip') {
    dismissHelperTip(getPinScope(), target.dataset.tip);
    refresh();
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
  // Never export Gemini API key or Quick PIN (stored separately in localStorage)
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'pribudget-backup.json';
  anchor.click();
  URL.revokeObjectURL(url);
  showToast(t('backupSuccess'));
}

function downloadCsvExport() {
  const csv = buildLedgerCsvExport();
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = 'pribudget-export.csv';
  anchor.click();
  URL.revokeObjectURL(url);
  showToast(t('csvExported'));
}

async function handleJsonBackupFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const check = validateBackupPayload(parsed);
    if (!check.valid) {
      showToast(t('importJsonInvalid', { error: check.error }), true);
      return;
    }
    pendingRestoreData = check.sanitized;
    openDialog('confirm-restore', { counts: check.counts });
  } catch (error) {
    showToast(t('importJsonInvalid', { error: error.message || 'Malformed JSON' }), true);
  }
}

function applyJsonRestore() {
  if (!pendingRestoreData) return;
  const restored = pendingRestoreData;
  pendingRestoreData = null;
  hydrateState(restored);
  validateHydratedState();
  loanSimState.clear();
  state.updatedAt = new Date().toISOString();
  saveState(stateSnapshot());
  closeDialog();
  refresh();
  showToast(t('importJsonSuccess'));
}

async function handleInstallPwa() {
  if (deferredInstallPrompt) {
    deferredInstallPrompt.prompt();
    const choice = await deferredInstallPrompt.userChoice;
    if (choice?.outcome === 'accepted') {
      const banner = document.getElementById('installBanner');
      if (banner) banner.hidden = true;
    }
    deferredInstallPrompt = null;
    return;
  }
  showToast(getPwaHint());
}

async function handleCheckSwUpdate() {
  if (!swRegistration) {
    showToast(t('swUpToDate'));
    return;
  }
  try {
    await swRegistration.update();
    if (swRegistration.waiting) {
      showUpdateBanner(swRegistration.waiting);
    } else {
      showToast(t('swUpToDate'));
    }
  } catch {
    showToast(t('swUpToDate'));
  }
}

async function handleTestGeminiKey() {
  const input = document.getElementById('geminiKeyInput');
  const modelSelect = document.getElementById('geminiModelSelect');
  const statusEl = document.getElementById('geminiTestStatus');
  const candidate = (input?.value || getGeminiApiKey()).trim();
  const model = modelSelect?.value || getGeminiModel();
  if (!candidate) {
    if (statusEl) {
      statusEl.textContent = t('aiKeyStatusEmpty');
      statusEl.className = 'settings-test-status is-error';
      statusEl.hidden = false;
    }
    return;
  }
  if (statusEl) {
    statusEl.textContent = t('aiKeyTesting');
    statusEl.className = 'settings-test-status';
    statusEl.hidden = false;
  }
  const res = await testGeminiApiKey(candidate, model);
  if (!statusEl) return;
  if (res.ok) {
    statusEl.textContent = t('aiKeyTestOk', { ms: res.latencyMs });
    statusEl.className = 'settings-test-status is-ok';
  } else {
    statusEl.textContent = t('aiKeyTestFail', { msg: res.message });
    statusEl.className = 'settings-test-status is-error';
  }
}

async function handleTestAiProxy() {
  const input = document.getElementById('aiProxyUrlInput');
  const statusEl = document.getElementById('aiProxyTestStatus');
  const candidate = (input?.value ?? getAiProxyUrl()).trim();
  if (statusEl) {
    statusEl.textContent = t('aiKeyTesting');
    statusEl.className = 'settings-test-status';
    statusEl.hidden = false;
  }
  const res = await testBuiltInAiProxy(candidate);
  if (statusEl) {
    if (res.ok) {
      statusEl.textContent = t('aiProxyTestOk', { ms: res.latencyMs });
      statusEl.className = 'settings-test-status is-ok';
    } else {
      statusEl.textContent = t('aiProxyTestFail');
      statusEl.className = 'settings-test-status is-error';
    }
  }
  if (state.activePage === 'settings' && pinOverlay.hidden) {
    // Update the status pill without wiping inline test feedback message.
    const pill = document.getElementById('settingsAiStatusPill');
    const mode = getAiRoutingMode();
    if (pill) {
      pill.classList.toggle('is-enabled', mode !== 'offline');
      pill.textContent = mode === 'personal'
        ? t('aiPersonalKeyActivePill')
        : mode === 'builtin'
          ? t('aiBuiltInActivePill')
          : t('aiKeyStatusEmpty');
    }
  }
}

async function handleFetchAiEstimate(assetId) {
  const asset = findItem('properties', assetId);
  if (!asset || !activeDialog || activeDialog.type !== 'review-value') return;
  if (activeDialog.estimateBusy) return;

  const isVehicle = asset.assetType === 'vehicle';
  const linkedLoan = !isVehicle && asset.linkedLoanId
    ? state.loans.find(l => String(l.id) === String(asset.linkedLoanId)) || null
    : null;
  const val = isVehicle
    ? calculateVehicleValuation(asset, new Date().getFullYear())
    : calculatePropertyValuation(asset, new Date().getFullYear(), linkedLoan);

  const details = isVehicle
    ? {
      vehicleType: asset.vehicleType || 'bike',
      model: asset.modelName || itemDisplayName(asset),
      purchaseYear: val.purchaseYear,
      purchasePrice: val.purchasePrice,
      currentEstimatedValue: val.estimatedValue
    }
    : {
      subtype: asset.propertySubtype || 'house',
      locality: asset.locality || state.profile?.city || '',
      areaSqFt: Number(asset.areaSqft) || 0,
      purchaseYear: val.purchaseYear,
      purchasePrice: val.purchasePrice,
      currentEstimatedValue: val.estimatedValue
    };

  activeDialog.estimateBusy = true;
  activeDialog.estimateError = '';
  drawDialog();

  try {
    const result = await estimateAssetMarketValue({
      assetType: isVehicle ? 'vehicle' : 'real_estate',
      details
    });
    if (!activeDialog || activeDialog.type !== 'review-value' || String(activeDialog.item?.id) !== String(assetId)) return;
    if (!result.ok) {
      activeDialog.estimateError = t('aiValOfflineNote');
    } else {
      activeDialog.estimate = result.estimate;
      activeDialog.estimateError = '';
    }
  } catch (error) {
    if (!activeDialog || activeDialog.type !== 'review-value') return;
    activeDialog.estimateError = error?.message || t('aiValFetchError');
  } finally {
    if (activeDialog && activeDialog.type === 'review-value' && String(activeDialog.item?.id) === String(assetId)) {
      activeDialog.estimateBusy = false;
      drawDialog();
    }
  }
}

function handleApplyAiEstimate(assetId) {
  const asset = findItem('properties', assetId);
  const est = activeDialog?.estimate;
  if (!asset || !est || !Number.isFinite(est.mid)) return;
  const appliedDate = new Date().toISOString().slice(0, 10);
  asset.manualValueOverride = Math.max(0, Math.round(est.mid));
  asset.value = getAssetCurrentValue(asset, state.loans);
  asset.lastEstimatedAt = appliedDate;
  asset.lastEstimateMeta = {
    low: est.low,
    mid: est.mid,
    high: est.high,
    summary: est.summary,
    basis: est.basis,
    asOf: est.asOf,
    source: est.source || 'builtin'
  };
  asset.isStarter = false;
  closeDialog();
  persist();
  showToast(t('aiValAppliedToast', { value: formatINR(est.mid) }));
}

function openAiDrawer() {
  const wasOpen = Boolean(aiDialog?.open);
  renderAiDrawer();
  if (aiDialog && !wasOpen) {
    aiDialog.showModal();
    pushModalHistory('ai');
  }
  if (aiState.tab === 'chat') {
    document.getElementById('aiPromptInput')?.focus();
  }
}

function closeAiDrawer(options = {}) {
  if (aiDialog?.open) aiDialog.close();
  popModalHistoryIfActive('ai', options.navigateTo || null);
}

function renderAiDrawer() {
  if (!aiDialogContent) return;
  aiDialogContent.innerHTML = renderAiDrawerHtml(aiState);
  translateDom(aiDialogContent);
  const chatScroll = document.getElementById('aiMessages');
  if (chatScroll) chatScroll.scrollTop = chatScroll.scrollHeight;
}

function updateAiImportPreviewDom() {
  const container = document.getElementById('aiImportPreview');
  if (container) {
    container.innerHTML = aiState.hasSearchedImport ? renderAiImportPreviewHtml(aiState.importItems) : '';
  }
}

async function runAiPromptAndRender(promptText) {
  if (aiState.busy) return;
  const cleaned = String(promptText || '').trim();
  if (!cleaned) return;
  aiState.messages.push({ role: 'user', text: cleaned });
  aiState.busy = true;
  renderAiDrawer();
  const chatScroll = document.getElementById('aiMessages');
  if (chatScroll) {
    const loader = document.createElement('div');
    loader.className = 'ai-bubble ai-bubble-assistant ai-loading';
    loader.textContent = t('aiThinking');
    chatScroll.appendChild(loader);
    chatScroll.scrollTop = chatScroll.scrollHeight;
  }
  try {
    const proposal = await runAiAssistantPrompt(cleaned);
    aiState.messages.push({
      role: 'assistant',
      source: proposal.source || (getAiRoutingMode() === 'personal' ? 'gemini' : getAiRoutingMode() === 'builtin' ? 'builtin' : 'offline'),
      proposal,
      status: proposal.action === 'answer_question' ? 'answered' : 'pending'
    });
  } catch (error) {
    aiState.messages.push({
      role: 'assistant',
      source: 'offline',
      proposal: {
        action: 'answer_question',
        summary: 'Assistant error',
        answer: error?.message || t('authFailed')
      },
      status: 'answered'
    });
  } finally {
    aiState.busy = false;
    renderAiDrawer();
  }
}

function matchItemByProposal(collection, proposal) {
  if (proposal.targetId) {
    const byId = findItem(collection, proposal.targetId);
    if (byId) return byId;
  }
  const needle = String(proposal.matchName || proposal.fields?.title || proposal.fields?.name || '').trim().toLowerCase();
  if (!needle) return null;
  const list = state[collection] || [];
  return list.find(i => itemDisplayName(i).toLowerCase() === needle)
    || list.find(i => itemDisplayName(i).toLowerCase().includes(needle) || needle.includes(itemDisplayName(i).toLowerCase()))
    || null;
}

function confirmAiProposal(index) {
  const msg = aiState.messages[index];
  if (!msg || msg.status !== 'pending' || !msg.proposal) return;
  const proposal = msg.proposal;
  const f = proposal.fields || {};
  let applied = false;

  switch (proposal.action) {
    case 'add_loan': {
      const loanType = ['reducing', 'interest_only', 'flat'].includes(f.loanType) ? f.loanType : 'reducing';
      const compounding = ['monthly', 'quarterly', 'annually'].includes(f.compounding) ? f.compounding : 'monthly';
      const originalPrincipal = Math.max(0, Number(f.originalPrincipal ?? f.amount) || 0);
      const outstandingBalance = Math.max(0, Number(f.outstandingBalance ?? originalPrincipal) || 0);
      const annualRate = Math.max(0, Number(f.annualRate) || 0);
      const tenureMonths = Math.max(1, Math.round(Number(f.tenureMonths) || 60));
      const autoEmi = calculateAutoEmi({ loanType, originalPrincipal, outstandingBalance, annualRate, tenureMonths, compounding });
      const monthlyEmi = Number(f.monthlyEmi) > 0 ? Math.round(Number(f.monthlyEmi)) : autoEmi;
      state.loans.unshift({
        id: Date.now(),
        icon: f.icon || 'bank',
        title: String(f.title || f.name || 'New Loan').trim(),
        lender: String(f.lender || '').trim(),
        loanType,
        compounding,
        originalPrincipal,
        outstandingBalance,
        totalNeeded: originalPrincipal,
        amountPaid: Math.max(0, originalPrincipal - outstandingBalance),
        annualRate,
        tenureMonths,
        manualEmi: false,
        monthlyEmi,
        startDate: f.startDate || new Date().toISOString().slice(0, 10),
        notes: String(f.notes || '').trim(),
        open: true,
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      });
      applied = true;
      break;
    }
    case 'edit_loan': {
      const existing = matchItemByProposal('loans', proposal);
      if (existing) {
        delete existing.nameKey;
        const norm = normalizeLoan(existing);
        if (f.title) existing.title = String(f.title).trim();
        if (f.lender !== undefined) existing.lender = String(f.lender).trim();
        if (f.loanType && ['reducing', 'interest_only', 'flat'].includes(f.loanType)) existing.loanType = f.loanType;
        if (f.compounding && ['monthly', 'quarterly', 'annually'].includes(f.compounding)) existing.compounding = f.compounding;
        if (f.originalPrincipal !== undefined) existing.originalPrincipal = Math.max(0, Number(f.originalPrincipal) || 0);
        if (f.outstandingBalance !== undefined) existing.outstandingBalance = Math.max(0, Number(f.outstandingBalance) || 0);
        if (f.annualRate !== undefined) existing.annualRate = Math.max(0, Number(f.annualRate) || 0);
        if (f.tenureMonths !== undefined) existing.tenureMonths = Math.max(1, Math.round(Number(f.tenureMonths) || 1));
        if (f.notes !== undefined) existing.notes = String(f.notes).trim();
        existing.totalNeeded = existing.originalPrincipal;
        existing.amountPaid = Math.max(0, existing.originalPrincipal - existing.outstandingBalance);
        existing.monthlyEmi = Number(f.monthlyEmi) > 0
          ? Math.round(Number(f.monthlyEmi))
          : calculateAutoEmi({ ...norm, ...existing });
        applied = true;
      }
      break;
    }
    case 'delete_loan': {
      const existing = matchItemByProposal('loans', proposal);
      if (existing) {
        state.loans = state.loans.filter(l => String(l.id) !== String(existing.id));
        loanSimState.delete(String(existing.id));
        applied = true;
      }
      break;
    }
    case 'add_income': {
      const type = ['direct', 'rental', 'lending'].includes(f.incomeType) ? f.incomeType : 'direct';
      const baseRent = Math.max(0, Number(f.baseRent) || 0);
      const tenantLightBill = Math.max(0, Number(f.tenantLightBill) || 0);
      const monthlyAmount = type === 'rental' ? baseRent + tenantLightBill : Math.max(0, Number(f.monthlyAmount ?? f.amount) || 0);
      state.incomes.unshift({
        id: Date.now(),
        name: String(f.name || f.title || 'New Income').trim(),
        type,
        principal: Math.max(0, Number(f.principal) || 0),
        baseRent,
        tenantLightBill,
        monthlyAmount,
        notes: String(f.notes || '').trim(),
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      });
      applied = true;
      break;
    }
    case 'add_asset': {
      const assetType = ['real_estate', 'vehicle', 'fd_rd', 'equity', 'gold', 'cash_bank', 'other'].includes(f.assetType) ? f.assetType : 'other';
      const valNum = Math.max(0, Number(f.value ?? f.amount) || 0);
      state.properties.unshift(normalizeAsset({
        id: Date.now(),
        assetType,
        icon: f.icon || ASSET_ICON_MAP[assetType] || 'record',
        name: String(f.name || f.title || 'New Asset').trim(),
        note: String(f.note || f.notes || '').trim(),
        value: valNum,
        purchasePrice: (assetType === 'real_estate' || assetType === 'vehicle') ? valNum : undefined,
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      }, state.loans));
      applied = true;
      break;
    }
    case 'add_bill': {
      state.buckets.push({
        id: Date.now(),
        icon: f.icon || 'record',
        name: String(f.name || f.title || 'New Bill').trim(),
        amount: Math.max(0, Number(f.amount) || 0),
        notes: String(f.notes || '').trim(),
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      });
      applied = true;
      break;
    }
    case 'edit_bill': {
      const existing = matchItemByProposal('buckets', proposal);
      if (existing) {
        if (f.amount !== undefined) existing.amount = Math.max(0, Number(f.amount) || 0);
        if (f.name) { delete existing.nameKey; existing.name = String(f.name).trim(); }
        applied = true;
      } else {
        state.buckets.push({
          id: Date.now(),
          icon: 'record',
          name: String(f.name || proposal.matchName || 'Updated Bill').trim(),
          amount: Math.max(0, Number(f.amount) || 0),
          notes: '',
          sharedWith: { private: false, groups: ['grp_family'], members: [] }
        });
        applied = true;
      }
      break;
    }
    case 'add_insurance': {
      state.insurances = Array.isArray(state.insurances) ? state.insurances : [];
      state.insurances.unshift(normalizeInsurance({
        id: Date.now(),
        policyName: String(f.policyName || f.name || f.title || 'New Insurance').trim(),
        insurer: String(f.insurer || '').trim(),
        policyType: ['health', 'life', 'vehicle', 'other'].includes(f.policyType) ? f.policyType : 'health',
        sumAssured: Math.max(0, Math.round(Number(f.sumAssured) || 0)),
        premiumAmount: Math.max(0, Math.round(Number(f.premiumAmount ?? f.amount) || 0)),
        billingCycle: ['monthly', 'quarterly', 'annual'].includes(f.billingCycle) ? f.billingCycle : 'annual',
        renewalDate: String(f.renewalDate || '').trim(),
        notes: String(f.notes || f.note || '').trim(),
        isStarter: false,
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      }));
      applied = true;
      break;
    }
    case 'add_expense': {
      const dateStr = new Date().toISOString().slice(0, 10);
      state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
      state.transactions.unshift({
        id: `tx_ai_exp_${Date.now()}`,
        monthKey: getMonthKey(dateStr),
        kind: 'expense',
        linkedId: null,
        categoryId: null,
        title: String(f.name || f.title || 'Expense').trim(),
        amount: Math.max(0, Math.round(Number(f.amount) || 0)),
        date: dateStr,
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      });
      applied = true;
      break;
    }
    case 'log_emi': {
      const existing = matchItemByProposal('loans', proposal);
      if (existing) {
        const updated = applyOneEmiPayment(existing);
        existing.outstandingBalance = updated.outstandingBalance;
        existing.amountPaid = updated.amountPaid;
        existing.isStarter = false;
        state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
        state.transactions.unshift({
          id: `tx_ai_emi_${existing.id}_${Date.now()}`,
          monthKey: getMonthKey(),
          kind: 'emi',
          linkedId: existing.id,
          categoryId: null,
          title: `${itemDisplayName(existing)} EMI`,
          amount: Math.max(0, Math.round(normalizeLoan(existing).monthlyEmi || 0)),
          date: new Date().toISOString().slice(0, 10),
          sharedWith: existing.sharedWith || { private: false, groups: ['grp_family'], members: [] }
        });
        applied = true;
      }
      break;
    }
    case 'log_part_payment': {
      const existing = matchItemByProposal('loans', proposal);
      if (existing) {
        const norm = normalizeLoan(existing);
        const amt = Math.min(norm.outstandingBalance, Math.max(0, Number(f.amount) || 0));
        existing.outstandingBalance = Math.max(0, Math.round(norm.outstandingBalance - amt));
        existing.amountPaid = Math.max(0, Math.round(norm.originalPrincipal - existing.outstandingBalance));
        applied = true;
      }
      break;
    }
  }

  if (applied) {
    msg.status = 'applied';
    persist();
    renderAiDrawer();
    showToast(t('aiApplied'));
  } else {
    msg.status = 'cancelled';
    renderAiDrawer();
    showToast(t('noItems'), true);
  }
}

function cancelAiProposal(index) {
  const msg = aiState.messages[index];
  if (!msg || msg.status !== 'pending') return;
  msg.status = 'cancelled';
  renderAiDrawer();
}

async function handleParseSmsClick() {
  const smsEl = document.getElementById('aiSmsInput');
  aiState.smsDraft = smsEl?.value || '';
  let items = parseBankSmsText(aiState.smsDraft);
  if (items.length && aiState.enhanceWithGemini && hasGeminiKey()) {
    showToast(t('aiThinking'));
    try {
      items = await enhanceParsedTransactionsWithGemini(items);
    } catch {
      // Keep local parse result cleanly.
    }
  }
  aiState.importItems = items;
  aiState.hasSearchedImport = true;
  updateAiImportPreviewDom();
}

async function handleCsvStatementFile(file) {
  if (!file) return;
  try {
    const text = await file.text();
    let items = parseBankCsv(text);
    if (items.length && aiState.enhanceWithGemini && hasGeminiKey()) {
      showToast(t('aiThinking'));
      try {
        items = await enhanceParsedTransactionsWithGemini(items);
      } catch {
        // Keep local parse result cleanly.
      }
    }
    aiState.importItems = items;
    aiState.hasSearchedImport = true;
    updateAiImportPreviewDom();
  } catch {
    showToast(t('aiNoParsed'), true);
  }
}

function commitImportedTransactions() {
  const chosen = aiState.importItems.filter(item => item.selected);
  if (!chosen.length) return;
  let importedCount = 0;
  chosen.forEach((item, offset) => {
    const uid = Date.now() + offset;
    if (item.target === 'expense') {
      const dateStr = /^\d{4}-\d{2}-\d{2}$/.test(String(item.date || '')) ? item.date : new Date().toISOString().slice(0, 10);
      state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
      state.transactions.unshift({
        id: `tx_imp_exp_${uid}`,
        monthKey: getMonthKey(dateStr),
        kind: 'expense',
        linkedId: null,
        categoryId: null,
        title: item.merchant,
        amount: Math.max(0, Math.round(Number(item.amount) || 0)),
        date: dateStr,
        sharedWith: { private: false, groups: ['grp_family'], members: [] }
      });
      importedCount += 1;
    } else if (item.target === 'bill') {
      const existing = item.matchId ? findItem('buckets', item.matchId) : null;
      if (existing) {
        existing.amount = item.amount;
      } else {
        state.buckets.push({ id: uid, icon: 'record', name: item.merchant, amount: item.amount, notes: item.date, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
      }
      importedCount += 1;
    } else if (item.target === 'income') {
      state.incomes.unshift({ id: uid, name: item.merchant, type: 'direct', principal: 0, baseRent: 0, tenantLightBill: 0, monthlyAmount: item.amount, notes: item.date, isStarter: false, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
      importedCount += 1;
    } else if (item.target === 'emi') {
      const loan = (item.matchId ? findItem('loans', item.matchId) : null) || state.loans[0];
      if (loan) {
        const updated = applyOneEmiPayment(loan);
        loan.outstandingBalance = updated.outstandingBalance;
        loan.amountPaid = updated.amountPaid;
        loan.isStarter = false;
        state.transactions = Array.isArray(state.transactions) ? state.transactions : [];
        state.transactions.unshift({
          id: `tx_imp_emi_${uid}`,
          monthKey: getMonthKey(),
          kind: 'emi',
          linkedId: loan.id,
          categoryId: null,
          title: `${itemDisplayName(loan)} EMI`,
          amount: Math.max(0, Math.round(normalizeLoan(loan).monthlyEmi || item.amount || 0)),
          date: new Date().toISOString().slice(0, 10),
          sharedWith: loan.sharedWith || { private: false, groups: ['grp_family'], members: [] }
        });
        importedCount += 1;
      }
    } else if (item.target === 'part_payment') {
      const loan = (item.matchId ? findItem('loans', item.matchId) : null) || state.loans[0];
      if (loan) {
        const norm = normalizeLoan(loan);
        const applied = Math.min(norm.outstandingBalance, item.amount);
        loan.outstandingBalance = Math.max(0, Math.round(norm.outstandingBalance - applied));
        loan.amountPaid = Math.max(0, Math.round(norm.originalPrincipal - loan.outstandingBalance));
        importedCount += 1;
      }
    }
  });
  aiState.importItems = [];
  aiState.hasSearchedImport = false;
  persist();
  updateAiImportPreviewDom();
  showToast(t('aiImportedToast', { count: importedCount }));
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
  const billsTabBtn = event.target.closest('[data-bills-tab]');
  if (billsTabBtn) {
    event.preventDefault();
    setBillsTab(billsTabBtn.dataset.billsTab);
    return;
  }
  const pageButton = event.target.closest('[data-page]');
  if (pageButton) {
    event.preventDefault();
    const dest = pageButton.dataset.page;
    setPage(dest, dest === 'bills' ? { billsTab: 'fixed' } : {});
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
  if (event.target?.id === 'aiPromptInput' && event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    const form = event.target.closest('form[data-form="ai-prompt"]');
    if (form && typeof form.requestSubmit === 'function') form.requestSubmit();
    else if (event.target.value.trim()) runAiPromptAndRender(event.target.value);
    return;
  }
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
  if (target.id === 'jsonImportInput') {
    handleJsonBackupFile(target.files?.[0]);
    target.value = '';
    return;
  }
  if (target.id === 'aiCsvInput') {
    handleCsvStatementFile(target.files?.[0]);
    target.value = '';
    return;
  }
  if (target.id === 'aiEnhanceToggle') {
    aiState.enhanceWithGemini = Boolean(target.checked);
    return;
  }
  if (target.matches('[data-import-toggle]')) {
    const idx = Number(target.dataset.importToggle);
    if (aiState.importItems[idx]) {
      aiState.importItems[idx].selected = target.checked;
      updateAiImportPreviewDom();
    }
    return;
  }
  if (target.matches('[data-import-target]')) {
    const idx = Number(target.dataset.importTarget);
    if (aiState.importItems[idx]) {
      aiState.importItems[idx].target = target.value;
      if ((target.value === 'emi' || target.value === 'part_payment') && !aiState.importItems[idx].matchId && state.loans[0]) {
        aiState.importItems[idx].matchId = String(state.loans[0].id);
      }
      updateAiImportPreviewDom();
    }
    return;
  }
  if (target.matches('[data-import-match]')) {
    const idx = Number(target.dataset.importMatch);
    if (aiState.importItems[idx]) aiState.importItems[idx].matchId = target.value;
    return;
  }
  if (target.matches('[data-action="toggle-grocery-item"]')) {
    const groceries = state.buckets.find(bucket => bucket.householdKey === 'groceries');
    const item = groceries?.items?.find(entry => String(entry.id) === String(target.dataset.id));
    if (item) { item.checked = target.checked; persist(); }
    return;
  }
  if (target.matches('input[name="avatarColor"]')) {
    const group = target.closest('.avatar-tone-grid');
    group?.querySelectorAll('.avatar-tone-choice').forEach(label => {
      label.classList.toggle('is-selected', label.contains(target));
    });
    return;
  }
  if (target.id === 'viewerSelect') { state.viewerRole = target.value; persist(); return; }
  if (target.matches('[data-access-private], [data-access-group], [data-access-member]')) { updateAccessDraft(target); return; }
  if (target.matches('[data-action="edit-value"]')) setAmount(target.dataset.collection, target.dataset.id, target.dataset.field, target.value);
  if (target.id === 'incomeType') {
    const selected = target.value;
    dialogContent.querySelectorAll('[data-income-fields]').forEach(section => section.classList.toggle('hidden', section.dataset.incomeFields !== selected));
  }
  if (target.id === 'reminderRepeatSelect') {
    const selected = target.value === 'monthly' ? 'monthly' : 'once';
    dialogContent.querySelectorAll('[data-reminder-field]').forEach(section => {
      section.classList.toggle('hidden', section.dataset.reminderField !== selected);
    });
  }
  if (target.id === 'assetTypeSelect') {
    const selectedType = target.value;
    const iconSelect = document.getElementById('assetIconSelect');
    if (iconSelect && ASSET_ICON_MAP[selectedType]) iconSelect.value = ASSET_ICON_MAP[selectedType];
    const fieldGroupKey = selectedType === 'real_estate'
      ? 'real_estate'
      : selectedType === 'vehicle'
        ? 'vehicle'
        : 'simple';
    dialogContent.querySelectorAll('[data-asset-fields]').forEach(section => {
      section.classList.toggle('hidden', section.dataset.assetFields !== fieldGroupKey);
    });
  }
  if (target.closest('form[data-form="loan"]')) {
    syncLoanDialogPreview();
  }
});

function validateForm(form) {
  for (const input of form.querySelectorAll('input[type="number"]')) {
    if (input.value === '' && !input.required) {
      input.setCustomValidity('');
      continue;
    }
    const amount = Number(input.value);
    const minimum = Number(input.min || 0);
    const maximum = input.max !== '' ? Number(input.max) : Infinity;
    if (input.name === 'dayOfMonth' && (!Number.isFinite(amount) || amount < 1 || amount > 31)) {
      input.setCustomValidity(t('invalidDayOfMonth'));
    } else {
      input.setCustomValidity(!Number.isFinite(amount) || amount < minimum || amount > maximum ? t('invalidAmount') : '');
    }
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
  for (const input of form.querySelectorAll('input[type="time"]')) {
    if (!input.value && !input.required) {
      input.setCustomValidity('');
      continue;
    }
    const valid = /^([01]\d|2[0-3]):[0-5]\d$/.test(input.value);
    input.setCustomValidity(!valid ? t('invalidTime') : '');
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
dialog.addEventListener('cancel', event => {
  event.preventDefault();
  closeDialog();
});
dialog.addEventListener('close', () => { if (!dialog.open) { activeDialog = null; accessDraft = null; } });

async function handleToggleBiometric() {
  const scope = getPinScope();
  if (hasBiometricEnabled(scope)) {
    disableBiometricForScope(scope);
    refresh();
    showToast(t('biometricDisabledToast'));
    return;
  }
  try {
    const displayName = state.profile?.fullName || cloud.user?.email || 'PriBudget User';
    await enableBiometricForScope(scope, displayName);
    refresh();
    showToast(t('biometricEnabledToast'));
  } catch (error) {
    showToast(getBiometricErrorMessage(error, false), true);
  }
}

aiDialog?.addEventListener('click', event => {
  if (event.target === aiDialog) closeAiDrawer();
});
aiDialog?.addEventListener('cancel', event => {
  event.preventDefault();
  closeAiDrawer();
});
guideDialog?.addEventListener('click', event => {
  if (event.target === guideDialog) closeGuideModal(true);
});
guideDialog?.addEventListener('cancel', event => {
  event.preventDefault();
  closeGuideModal(true);
});
guideDialog?.addEventListener('close', () => {
  markOnboardingSeen(getPinScope());
});

window.addEventListener('popstate', event => {
  if (suppressPopstateCount > 0) {
    suppressPopstateCount -= 1;
    return;
  }
  isHandlingPopstate = true;
  try {
    const targetModal = event.state?.modal || null;
    if (guideDialog?.open && targetModal !== 'guide') {
      markOnboardingSeen(getPinScope());
      guideDialog.close();
      return;
    }
    if (aiDialog?.open && targetModal !== 'ai') {
      aiDialog.close();
      return;
    }
    if (dialog.open && targetModal !== 'dialog') {
      dialog.close();
      activeDialog = null;
      accessDraft = null;
      return;
    }
    const parsedRoute = parseHashRoute();
    const targetPage = VALID_PAGES.includes(event.state?.page)
      ? event.state.page
      : (parsedRoute?.page || 'overview');
    const targetBillsTab = targetPage === 'bills'
      ? (VALID_BILLS_TABS.includes(event.state?.billsTab) ? event.state.billsTab : (parsedRoute?.billsTab || 'fixed'))
      : activeBillsTab;
    if (targetPage !== state.activePage || (targetPage === 'bills' && targetBillsTab !== activeBillsTab)) {
      setPage(targetPage, { push: false, billsTab: targetBillsTab });
    }
  } finally {
    isHandlingPopstate = false;
  }
});

window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  deferredInstallPrompt = event;
  const dismissed = localStorage.getItem(INSTALL_DISMISSED_KEY) === '1';
  const banner = document.getElementById('installBanner');
  if (banner && !dismissed && !isStandaloneMode()) {
    banner.hidden = false;
  }
});

window.addEventListener('appinstalled', () => {
  deferredInstallPrompt = null;
  const banner = document.getElementById('installBanner');
  if (banner) banner.hidden = true;
  refresh();
});

let lastActivityWriteAt = 0;

function checkIdleAutoLock() {
  if (!pinOverlay.hidden) return false;
  const scope = getPinScope();
  if (shouldAutoLockPin(scope)) {
    clearPinUnlocked(scope);
    showPinLock();
    return true;
  }
  return false;
}

function noteUserActivity() {
  if (!pinOverlay.hidden) return;
  const scope = getPinScope();
  if (!hasPinEnabled(scope) || !isPinUnlocked(scope)) return;
  const now = Date.now();
  if (now - lastActivityWriteAt < 5000) return;
  lastActivityWriteAt = now;
  recordPinActivity(scope, now);
}

['pointerdown', 'keydown', 'touchstart', 'scroll'].forEach(evtName => {
  window.addEventListener(evtName, noteUserActivity, { passive: true, capture: true });
});

window.addEventListener('online', () => { if (cloud.authType === 'cloud') syncCloudNow(stateSnapshot()); });
window.addEventListener('offline', () => { if (cloud.configured) onCloudStatus('offline'); });
window.addEventListener('focus', () => {
  checkIdleAutoLock();
  if (cloud.authType === 'cloud') syncCloudNow(stateSnapshot());
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    checkIdleAutoLock();
    if (cloud.authType === 'cloud') syncCloudNow(stateSnapshot());
  }
});
setInterval(() => {
  if (document.visibilityState === 'visible') {
    checkIdleAutoLock();
    if (cloud.authType === 'cloud') syncCloudNow(stateSnapshot());
  }
}, 15_000);

async function bootApp() {
  const params = new URLSearchParams(location.search);
  const requestedMode = params.get('mode');

  if (requestedMode === 'demo') {
    const savedDemo = readLocalState();
    const isLegacyDemo = savedDemo?.profile?.fullName === 'Aarav Mehta';
    hydrateState(isLegacyDemo || !savedDemo ? structuredClone(DEFAULT_STATE) : savedDemo);
    validateHydratedState();
    activateApp('demo', 'demo');
    return;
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

isBiometricSupported().then(supported => {
  biometricSupported = supported;
  if (state.activePage === 'settings' && pinOverlay.hidden) refresh();
});

probeBuiltInAi().then(() => {
  if (state.activePage === 'settings' && pinOverlay.hidden) refresh();
  if (aiDialog?.open) renderAiDrawer();
  if (activeDialog?.type === 'review-value' && dialog?.open) drawDialog();
});

bootApp().catch(error => {
  console.warn('PriBudget could not initialize.', error);
  location.replace('./login.html');
});

function showUpdateBanner(worker) {
  waitingServiceWorker = worker;
  const banner = document.getElementById('updateBanner');
  if (banner) banner.hidden = false;
}

if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
  let refreshing = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').then(registration => {
      swRegistration = registration;
      if (registration.waiting && navigator.serviceWorker.controller) {
        showUpdateBanner(registration.waiting);
      }
      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdateBanner(newWorker);
          }
        });
      });
    }).catch(error => console.info('PriBudget offline install is unavailable.', error));
  });
}
