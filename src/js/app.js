import { escapeHtml, getTotals, iconSvg, itemAccess, itemDisplayName, monthlyIncome } from './access.js';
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
import { setLanguage, t, translateDom } from './i18n.js';
import { renderLegalDialog } from './legal.js';
import { renderApp } from './render.js';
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

const cloud = { configured: isCloudConfigured(), status: 'local', user: null, detail: '', mode: 'boot', authType: 'demo' };

function getPinScope() {
  return cloud.user?.id || 'demo';
}

function renderContext() {
  return { mode: cloud.mode, authType: cloud.authType, user: cloud.user, pinScope: getPinScope() };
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
  if (activeDialog) drawDialog();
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
}

function closeDialog() {
  if (dialog.open) dialog.close();
  activeDialog = null;
  accessDraft = null;
}

function drawDialog() {
  if (!activeDialog) return;
  const { type } = activeDialog;
  if (type === 'income') dialogContent.innerHTML = renderIncomeDialog();
  else if (type === 'property') dialogContent.innerHTML = renderPropertyDialog();
  else if (type === 'loan') dialogContent.innerHTML = renderLoanDialog();
  else if (type === 'access') dialogContent.innerHTML = renderAccessDialog();
  else if (type === 'legal') dialogContent.innerHTML = renderLegalDialog(activeDialog.legal || 'privacy');
  else return;
  translateDom(dialogContent);
}

function dialogShell(title, fields, formName) {
  return `<div class="dialog-body"><div class="dialog-head"><div><p class="eyebrow">${escapeHtml(t('appName'))}</p><h2>${escapeHtml(title)}</h2></div><button class="icon-button" type="button" data-action="close-dialog" aria-label="${escapeHtml(t('cancel'))}">×</button></div>
    <form class="dialog-form" data-form="${formName}">${fields}<div class="dialog-actions"><button class="button button-quiet" type="button" data-action="close-dialog">${escapeHtml(t('cancel'))}</button><button class="button button-primary" type="submit">${escapeHtml(t('save'))}</button></div></form></div>`;
}

function renderIncomeDialog() {
  return dialogShell(t('addIncome'), `
    <label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('name'))}" /></label>
    <label class="field-group"><span>${escapeHtml(t('type'))}</span><select class="input" name="type" id="incomeType"><option value="lending">${escapeHtml(t('typeLending'))}</option><option value="rental">${escapeHtml(t('typeRental'))}</option><option value="direct">${escapeHtml(t('typeDirect'))}</option></select></label>
    <div class="field-grid income-fields" data-income-fields="lending"><label class="field-group"><span>${escapeHtml(t('principalGiven'))}</span><input class="input" name="principal" type="number" min="0" step="1" inputmode="numeric" value="125000" /></label><label class="field-group"><span>${escapeHtml(t('monthlyReceived'))}</span><input class="input" name="monthlyAmount" type="number" min="0" step="1" inputmode="numeric" value="4500" /></label></div>
    <div class="field-grid income-fields hidden" data-income-fields="rental"><label class="field-group"><span>${escapeHtml(t('baseRent'))}</span><input class="input" name="baseRent" type="number" min="0" step="1" inputmode="numeric" value="9500" /></label><label class="field-group"><span>${escapeHtml(t('tenantLight'))}</span><input class="input" name="tenantLightBill" type="number" min="0" step="1" inputmode="numeric" value="1200" /></label></div>
    <div class="income-fields hidden" data-income-fields="direct"><label class="field-group"><span>${escapeHtml(t('monthlyAmount'))}</span><input class="input" name="directAmount" type="number" min="0" step="1" inputmode="numeric" value="0" /></label></div>
  `, 'income');
}

function renderPropertyDialog() {
  return dialogShell(t('addProperty'), `
    <div class="field-grid"><label class="field-group"><span>${escapeHtml(t('icon'))}</span><select class="input" name="icon"><option value="building">${escapeHtml(t('seedRentedProperty'))}</option><option value="home">${escapeHtml(t('seedFamilyHome'))}</option><option value="land">${escapeHtml(t('seedFamilyPlot'))}</option></select></label><label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="name" required placeholder="${escapeHtml(t('name'))}" /></label></div>
    <label class="field-group"><span>${escapeHtml(t('note'))}</span><input class="input" name="note" placeholder="${escapeHtml(t('note'))}" /></label>
    <label class="field-group"><span>${escapeHtml(t('propertyValue'))}</span><input class="input" name="value" type="number" min="0" step="1" inputmode="numeric" value="0" /></label>
  `, 'property');
}

function renderLoanDialog() {
  return dialogShell(`${t('add')} · ${t('navLoans')}`, `
    <div class="field-grid"><label class="field-group"><span>${escapeHtml(t('icon'))}</span><select class="input" name="icon"><option value="home">${escapeHtml(t('seedHouseLoan'))}</option><option value="hand">${escapeHtml(t('seedPersonalLoan'))}</option><option value="device">${escapeHtml(t('seedGadgetLoan'))}</option><option value="vehicle">${escapeHtml(t('seedVehicleLoan'))}</option></select></label><label class="field-group"><span>${escapeHtml(t('name'))}</span><input class="input" name="title" required placeholder="${escapeHtml(t('name'))}" /></label></div>
    <div class="field-grid"><label class="field-group"><span>${escapeHtml(t('totalNeeded'))}</span><input class="input" name="totalNeeded" type="number" min="0" step="1" inputmode="numeric" value="0" /></label><label class="field-group"><span>${escapeHtml(t('amountPaid'))}</span><input class="input" name="amountPaid" type="number" min="0" step="1" inputmode="numeric" value="0" /></label></div>
    <label class="field-group"><span>${escapeHtml(t('monthlyEmi'))}</span><input class="input" name="monthlyEmi" type="number" min="0" step="1" inputmode="numeric" value="0" /></label>
  `, 'loan');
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

function deleteItem(collection, id) {
  if (!window.confirm(t('confirmDelete'))) return;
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
  }
  persist();
}

function addIncome(form) {
  const values = new FormData(form);
  const type = values.get('type');
  const name = String(values.get('name') || '').trim();
  const principal = Number(values.get('principal')) || 0;
  const baseRent = Number(values.get('baseRent')) || 0;
  const tenantLightBill = Number(values.get('tenantLightBill')) || 0;
  const monthlyAmount = type === 'rental' ? baseRent + tenantLightBill : type === 'lending' ? Number(values.get('monthlyAmount')) || 0 : Number(values.get('directAmount')) || 0;
  const id = Date.now();
  state.incomes.unshift({ id, name, type, principal, baseRent, tenantLightBill, monthlyAmount, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog();
  persist();
  openDialog('access', { collection: 'incomes', id });
}

function addProperty(form) {
  const values = new FormData(form);
  const id = Date.now();
  state.properties.unshift({ id, icon: String(values.get('icon') || 'building'), name: String(values.get('name') || '').trim(), note: String(values.get('note') || '').trim(), value: Number(values.get('value')) || 0, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog(); persist(); openDialog('access', { collection: 'properties', id });
}

function addLoan(form) {
  const values = new FormData(form);
  const id = Date.now();
  state.loans.unshift({ id, icon: String(values.get('icon') || 'home'), title: String(values.get('title') || '').trim(), totalNeeded: Number(values.get('totalNeeded')) || 0, amountPaid: Number(values.get('amountPaid')) || 0, monthlyEmi: Number(values.get('monthlyEmi')) || 0, open: true, sharedWith: { private: false, groups: ['grp_family'], members: [] } });
  closeDialog(); persist(); openDialog('access', { collection: 'loans', id });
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
  if (formType === 'income') return addIncome(form);
  if (formType === 'property') return addProperty(form);
  if (formType === 'loan') return addLoan(form);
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
    persist(); return;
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
  if (action === 'add-property') return openDialog('property');
  if (action === 'add-loan') return openDialog('loan');
  if (action === 'close-dialog') return closeDialog();
  if (action === 'edit-access') return openDialog('access', { collection: target.dataset.collection, id: target.dataset.id });
  if (action === 'save-access') return saveAccess();
  if (action === 'step-value') return stepAmount(target);
  if (action === 'edit-value') return;
  if (action === 'delete-item') return deleteItem(target.dataset.collection, target.dataset.id);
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
    if (loan) { loan.amountPaid = Math.min(loan.totalNeeded, loan.amountPaid + loan.monthlyEmi); persist(); }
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
});

function validateForm(form) {
  for (const input of form.querySelectorAll('input[type="number"]')) {
    const amount = Number(input.value);
    const minimum = Number(input.min || 0);
    input.setCustomValidity(!Number.isFinite(amount) || amount < minimum ? t('invalidAmount') : '');
  }
  for (const input of form.querySelectorAll('input[type="date"]')) {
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

  // If no mode query is specified, auto-restore any persistent signed-in session across restarts/reloads.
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
