import { state } from './state.js';
import { t as translate } from './i18n.js';

export function escapeHtml(value = '') {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

const ICONS = {
  home: '<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/><path d="M3 10h18"/>',
  people: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>',
  work: '<rect x="3" y="7" width="18" height="14" rx="2"/><path d="M8 7V4h8v3M3 12h18M10 12v2h4v-2"/>',
  person: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  building: '<rect x="4" y="3" width="16" height="18" rx="1"/><path d="M9 7h2m2 0h2M9 11h2m2 0h2M9 15h2m2 0h2M10 21v-3h4v3"/>',
  land: '<path d="m3 18 5-10 4 6 3-4 6 8z"/><path d="M5 21h14"/>',
  hand: '<path d="M8 12V5a1.5 1.5 0 0 1 3 0v6-8a1.5 1.5 0 0 1 3 0v8-6a1.5 1.5 0 0 1 3 0v7l1-2a1.5 1.5 0 0 1 2.8 1l-2 6a5 5 0 0 1-4.7 3H12a5 5 0 0 1-4-2l-3-4a1.7 1.7 0 0 1 2.6-2.2z"/>',
  device: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M10 18h4"/>',
  vehicle: '<path d="m5 11 1.5-5h11l1.5 5 2 2v5h-2a2 2 0 0 1-4 0h-6a2 2 0 0 1-4 0H3v-5z"/><path d="M5 11h14M7 15h.01M17 15h.01"/>',
  basket: '<path d="m4 10 2 10h12l2-10zM8 10l4-7 4 7M9 13v4m6-4v4"/>',
  bolt: '<path d="m13 2-9 12h7l-1 8 10-13h-7z"/>',
  flame: '<path d="M12 22a7 7 0 0 0 7-7c0-4-3-6-4-10-2 2-2 4-2 5-2-2-3-4-3-7-3 3-5 7-5 11a7 7 0 0 0 7 8z"/><path d="M12 22a3 3 0 0 0 3-3c0-2-2-3-3-5-1 2-3 3-3 5a3 3 0 0 0 3 3z"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8h18M16 14h2"/>',
  medical: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="9"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  overview: '<rect x="3" y="3" width="8" height="8" rx="1.5"/><rect x="13" y="3" width="8" height="5" rx="1.5"/><rect x="13" y="10" width="8" height="11" rx="1.5"/><rect x="3" y="13" width="8" height="8" rx="1.5"/>',
  income: '<path d="M4 18 10 12l4 4 6-9M14 7h6v6"/>',
  assets: '<path d="M3 20h18M5 20V8l7-5 7 5v12M9 20v-6h6v6"/>',
  loans: '<path d="M7 7h12M15 3l4 4-4 4M17 17H5m4-4-4 4 4 4"/>',
  bills: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6m-6 4h6m-6 4h3"/>',
  groups: '<circle cx="9" cy="8" r="3"/><circle cx="17" cy="9" r="2"/><path d="M3 20a6 6 0 0 1 12 0m1-5a4 4 0 0 1 5 4"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.77 1 1.41 1.09H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5z"/>',
  download: '<path d="M12 3v12m0 0-4-4m4 4 4-4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9"/>',
  piggy: '<path d="M12 2v4m0 12v4M4.9 4.9l2.8 2.8m8.6 8.6 2.8 2.8M2 12h4m12 0h4M4.9 19.1l2.8-2.8m8.6-8.6 2.8-2.8"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  record: '<rect x="4" y="4" width="16" height="16" rx="2"/><path d="M8 9h8m-8 4h8m-8 4h5"/>'
};

export function iconSvg(name = 'record', className = 'inline-icon') {
  const paths = ICONS[name] || ICONS.record;
  return `<svg class="${className}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths}</svg>`;
}

export function formatINR(value) {
  const amount = Math.round(Number(value) || 0);
  const abs = Math.abs(amount);
  const formatted = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 }).format(abs);
  return amount < 0 ? `−₹${formatted}` : `₹${formatted}`;
}

export function itemAccess(item = {}) {
  const access = item.sharedWith || { private: false, groups: ['grp_family'], members: [] };
  return {
    private: Boolean(access.private ?? access.isPrivate),
    groups: Array.isArray(access.groups) ? access.groups : [],
    members: Array.isArray(access.members) ? access.members : []
  };
}

export function canViewerSee(item) {
  const role = state.viewerRole || 'self';
  if (role === 'self') return true;
  const access = itemAccess(item);
  if (access.private || (!access.groups.length && !access.members.length)) return false;
  if (role.startsWith('grp_')) return access.groups.includes(role);
  if (role.startsWith('mem_')) {
    if (access.members.includes(role)) return true;
    const person = state.members.find(member => member.id === role);
    return Boolean(person?.groupIds?.some(groupId => access.groups.includes(groupId)));
  }
  return false;
}

export function visibleItems(collection) {
  return (state[collection] || []).filter(canViewerSee);
}

export function itemDisplayName(item) {
  return item?.nameKey ? translate(item.nameKey) : item?.name || item?.title || item?.personName || '';
}

export function sharingLabel(item, t) {
  const access = itemAccess(item);
  if (access.private || (!access.groups.length && !access.members.length)) return t('onlyMe');
  const labels = [
    ...access.groups.map(id => state.groups.find(group => group.id === id)).filter(Boolean).map(group => group.nameKey ? t(group.nameKey) : group.name),
    ...access.members.map(id => state.members.find(member => member.id === id)).filter(Boolean).map(member => member.nameKey ? t(member.nameKey) : member.name)
  ];
  return labels.join(' · ') || t('onlyMe');
}

export function getTotals(viewerFiltered = true) {
  const incomes = viewerFiltered ? visibleItems('incomes') : state.incomes;
  const properties = viewerFiltered ? visibleItems('properties') : state.properties;
  const loans = viewerFiltered ? visibleItems('loans') : state.loans;
  const buckets = viewerFiltered ? visibleItems('buckets') : state.buckets;
  const smallExpenses = viewerFiltered ? state.smallExpenses.filter(canViewerSee) : state.smallExpenses;
  const monthlyInflow = incomes.reduce((total, income) => total + monthlyIncome(income), 0);
  const monthlyEmi = loans.reduce((total, loan) => total + (Number(loan.monthlyEmi) || 0), 0);
  const fixedBills = buckets.reduce((total, bucket) => total + (Number(bucket.amount) || 0), 0);
  const smallTotal = smallExpenses.reduce((total, expense) => total + (Number(expense.amount) || 0), 0);
  const propertyValue = properties.reduce((total, property) => total + (Number(property.value) || 0), 0);
  const principalLent = incomes.filter(income => income.type === 'lending').reduce((total, income) => total + (Number(income.principal) || 0), 0);
  const householdBills = fixedBills + smallTotal;
  return {
    monthlyInflow, monthlyEmi, fixedBills, smallTotal, householdBills,
    afterEmis: monthlyInflow - monthlyEmi,
    netSaved: monthlyInflow - monthlyEmi - householdBills,
    propertyValue, principalLent, combinedAssets: propertyValue + principalLent, smallExpenses,
    incomes, properties, loans, buckets
  };
}

export function monthlyIncome(income) {
  if (income.type === 'rental') return (Number(income.baseRent) || 0) + (Number(income.tenantLightBill) || 0);
  return Number(income.monthlyAmount) || 0;
}

export function loanRemaining(loan) {
  return Math.max(0, (Number(loan.totalNeeded) || 0) - (Number(loan.amountPaid) || 0));
}

export function loanTimeLeft(remaining, emi, t) {
  if (remaining <= 0) return t('loanComplete');
  if (!(emi > 0)) return t('enterEmi');
  const months = Math.ceil(remaining / emi);
  const years = Math.floor(months / 12);
  const leftoverMonths = months % 12;
  if (!years) return t('loanMonthsLeft', { months });
  if (years === 1) return leftoverMonths ? t('loanOneYearMonthsLeft', { months: leftoverMonths }) : t('loanOneYearLeft');
  if (!leftoverMonths) return t('loanYearsLeft', { years });
  return t('loanYearsMonthsLeft', { years, months: leftoverMonths });
}

export function viewerLabel() {
  if (state.viewerRole === 'self') return translate('adminView');
  if (state.viewerRole.startsWith('grp_')) {
    const group = state.groups.find(item => item.id === state.viewerRole);
    return group ? `${group.nameKey ? translate(group.nameKey) : group.name}` : translate('adminView');
  }
  const person = state.members.find(item => item.id === state.viewerRole);
  return person ? `${person.nameKey ? translate(person.nameKey) : person.name}` : translate('adminView');
}
