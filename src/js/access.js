import {
  calculateFoir,
  formatPayoffDate,
  getAssetCurrentValue,
  getMonthKey,
  normalizeLoan,
  simulateAmortization,
  summarizeMonthLedger
} from './finance.js';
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
  droplet: '<path d="M12 2.69l5.66 5.66a8 8 0 1 1-11.31 0z"/>',
  wifi: '<path d="M5 12.55a11 11 0 0 1 14.08 0"/><path d="M1.42 9a16 16 0 0 1 21.16 0"/><path d="M8.53 16.11a6 6 0 0 1 6.95 0"/><line x1="12" y1="20" x2="12.01" y2="20"/>',
  wallet: '<rect x="3" y="5" width="18" height="15" rx="2"/><path d="M3 8h18M16 14h2"/>',
  medical: '<path d="M12 3v18M3 12h18"/><circle cx="12" cy="12" r="9"/>',
  activity: '<path d="M3 12h4l3-8 4 16 3-8h4"/>',
  bank: '<path d="M3 10h18M5 10v8m4-8v8m6-8v8m4-8v8M2 18h20M12 3 2 8h20z"/>',
  chart: '<path d="M3 3v18h18"/><path d="m7 15 4-4 4 3 5-6"/>',
  gold: '<path d="M6 17h12l-2-6H8zM3 21h18l-2-4H5zM10 7h4l-1-4h-2z"/>',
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
  edit: '<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>',
  trash: '<path d="M3 6h18M8 6V4h8v2M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6m5 5v6m4-6v6"/>',
  sliders: '<path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M1 14h6m2-6h6m2 8h6"/>',
  calendar: '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>',
  chevronRight: '<path d="m9 18 6-6-6-6"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  check: '<path d="m20 6-11 11-5-5"/>',
  checkCircle: '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>',
  sparkles: '<path d="M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.8-1.9a2 2 0 0 0 1.3-1.3z"/>',
  upload: '<path d="M12 15V3m0 0-4 4m4-4 4 4M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"/>',
  sheet: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M3 15h18M9 3v18"/>',
  smartphone: '<rect x="6" y="2" width="12" height="20" rx="2"/><path d="M12 18h.01"/>',
  send: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  refresh: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  undo: '<path d="M3 7v6h6"/><path d="M21 17a9 9 0 0 0-9-9 9 9 0 0 0-6 2.3L3 13"/>',
  share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.6 13.5 6.8 4M15.4 6.5l-6.8 4"/>',
  copy: '<rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
  printer: '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>',
  eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/>',
  eyeOff: '<path d="M9.88 9.88a3 3 0 1 0 4.24 4.24"/><path d="M10.73 5.08A10.43 10.43 0 0 1 12 5c6.5 0 10 7 10 7a13.16 13.16 0 0 1-1.67 2.68"/><path d="M6.61 6.61A13.526 13.526 0 0 0 2 12s3.5 7 10 7a9.74 9.74 0 0 0 5.39-1.61"/><line x1="2" x2="22" y1="2" y2="22"/>',
  fingerprint: '<path d="M12 10a2 2 0 0 0-2 2c0 1.02-.1 2.51-.26 4"/><path d="M14 13.12c0 2.38 0 6.38-1 8.88"/><path d="M17.29 21.02c.12-.6.43-2.3.5-3.02"/><path d="M2 12a10 10 0 0 1 18-6"/><path d="M2 16h.01"/><path d="M21.8 16c.2-2 .131-5.354 0-6"/><path d="M5 19.5C5.5 18 6 15 6 12a6 6 0 0 1 .34-2"/><path d="M8.65 22c.21-.66.45-1.32.57-2"/><path d="M9 6.8a6 6 0 0 1 9 5.2v2"/>',
  help: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  info: '<circle cx="12" cy="12" r="10"/><path d="M12 16v-4"/><path d="M12 8h.01"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m12 19-7-7 7-7"/>',
  mapPin: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>',
  target: '<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="6"/><circle cx="12" cy="12" r="2"/>',
  coffee: '<path d="M10 2v2"/><path d="M14 2v2"/><path d="M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1"/><path d="M6 2v2"/>',
  bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>',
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

export function assetTypeLabel(assetType = 'real_estate') {
  const map = {
    real_estate: 'assetTypeRealEstate',
    vehicle: 'assetTypeVehicle',
    fd_rd: 'assetTypeFdRd',
    equity: 'assetTypeEquity',
    gold: 'assetTypeGold',
    cash_bank: 'assetTypeCashBank',
    other: 'assetTypeOther'
  };
  return translate(map[assetType] || 'assetTypeOther');
}

export function propertySubtypeLabel(subtype = 'house') {
  const map = {
    house: 'propSubtypeHouse',
    plot: 'propSubtypePlot',
    house_plot: 'propSubtypeHousePlot',
    flat: 'propSubtypeFlat'
  };
  return translate(map[subtype] || 'propSubtypeHouse');
}

export function vehicleTypeLabel(vtype = 'bike') {
  const map = {
    bike: 'vehicleTypeBike',
    car: 'vehicleTypeCar',
    scooter: 'vehicleTypeScooter'
  };
  return translate(map[vtype] || 'vehicleTypeBike');
}

export function insuranceTypeLabel(policyType = 'health') {
  const map = {
    health: 'insTypeHealth',
    life: 'insTypeLife',
    vehicle: 'insTypeVehicle',
    other: 'insTypeOther'
  };
  return translate(map[policyType] || 'insTypeOther');
}

export function billingCycleLabel(cycle = 'annual') {
  const map = {
    monthly: 'cycleMonthly',
    quarterly: 'cycleQuarterly',
    annual: 'cycleAnnual'
  };
  return translate(map[cycle] || 'cycleAnnual');
}

export function loanTypeLabel(loanType = 'reducing') {
  if (loanType === 'interest_only') return translate('loanTypeInterestOnly');
  if (loanType === 'flat') return translate('loanTypeFlat');
  return translate('loanTypeReducing');
}

export function compoundingLabel(compounding = 'monthly') {
  if (compounding === 'quarterly') return translate('compoundingQuarterly');
  if (compounding === 'annually') return translate('compoundingAnnually');
  return translate('compoundingMonthly');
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
  return item?.nameKey ? translate(item.nameKey) : item?.name || item?.policyName || item?.title || item?.personName || '';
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

export function getTotals(viewerFiltered = true, monthKey = getMonthKey()) {
  const incomes = viewerFiltered ? visibleItems('incomes') : state.incomes;
  const properties = viewerFiltered ? visibleItems('properties') : state.properties;
  const loans = viewerFiltered ? visibleItems('loans') : state.loans;
  const buckets = viewerFiltered ? visibleItems('buckets') : state.buckets;
  const insurances = viewerFiltered ? visibleItems('insurances') : (state.insurances || []);
  const transactions = viewerFiltered ? visibleItems('transactions') : (state.transactions || []);

  const totalDebt = loans.reduce((total, loan) => total + normalizeLoan(loan).outstandingBalance, 0);
  const totalFutureInterest = loans.reduce((total, loan) => {
    const sim = simulateAmortization(loan);
    return sim.neverPaysOff ? total : total + sim.totalInterest;
  }, 0);

  const propertyValue = properties.reduce((total, property) => total + getAssetCurrentValue(property, state.loans), 0);
  const principalLent = incomes.filter(income => income.type === 'lending').reduce((total, income) => total + (Number(income.principal) || 0), 0);
  const combinedAssets = propertyValue + principalLent;
  const netWorth = combinedAssets - totalDebt;

  const monthSummary = summarizeMonthLedger({
    monthKey,
    incomes,
    loans,
    buckets,
    insurances,
    transactions,
    netWorth
  });

  const foir = calculateFoir(monthSummary.scheduledEmisTotal, monthSummary.monthlyInflow);
  const dailyExpenses = transactions
    .filter(tx => tx.monthKey === monthKey && tx.kind === 'expense')
    .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

  return {
    monthKey,
    monthlyInflow: monthSummary.monthlyInflow,
    monthlyEmi: monthSummary.scheduledEmisTotal,
    fixedBills: monthSummary.fixedBillsBudget,
    monthlyInsuranceReserve: monthSummary.monthlyInsuranceReserve,
    smallTotal: monthSummary.dailyExpensesTotal,
    householdBills: monthSummary.fixedBillsBudget + monthSummary.monthlyInsuranceReserve + monthSummary.dailyExpensesTotal,
    paidEmisTotal: monthSummary.paidEmisTotal,
    paidBillsTotal: monthSummary.paidBillsTotal,
    paidInsurancesTotal: monthSummary.paidInsurancesTotal,
    dailyExpensesTotal: monthSummary.dailyExpensesTotal,
    actualOutflow: monthSummary.actualOutflow,
    plannedOutflow: monthSummary.plannedOutflow,
    afterEmis: monthSummary.monthlyInflow - monthSummary.paidEmisTotal,
    netSaved: monthSummary.netSaved,
    savingsRate: monthSummary.savingsRate,
    paidBillIds: monthSummary.paidBillIds,
    paidInsuranceIds: monthSummary.paidInsuranceIds,
    paidEmiIds: monthSummary.paidEmiIds,
    categoryTotals: monthSummary.categoryTotals,
    monthSummary,
    propertyValue,
    principalLent,
    combinedAssets,
    totalDebt,
    totalFutureInterest,
    netWorth,
    foir,
    dailyExpenses,
    smallExpenses: dailyExpenses,
    incomes,
    properties,
    loans,
    buckets,
    insurances,
    transactions
  };
}

export function monthlyIncome(income) {
  if (income.type === 'rental') return (Number(income.baseRent) || 0) + (Number(income.tenantLightBill) || 0);
  return Number(income.monthlyAmount) || 0;
}

export function loanRemaining(loan) {
  return normalizeLoan(loan).outstandingBalance;
}

export function formatDurationMonths(months, t = translate) {
  const m = Math.max(0, Math.round(Number(months) || 0));
  if (m === 0) return t('loanComplete');
  const years = Math.floor(m / 12);
  const leftover = m % 12;
  const monthLabel = (count, str) => (count === 1 ? str.replace(/\bmos\b/g, 'mo') : str);
  if (!years) return monthLabel(m, t('loanMonthsLeft', { months: m }));
  if (years === 1) return leftover ? monthLabel(leftover, t('loanOneYearMonthsLeft', { months: leftover })) : t('loanOneYearLeft');
  if (!leftover) return t('loanYearsLeft', { years });
  return monthLabel(leftover, t('loanYearsMonthsLeft', { years, months: leftover }));
}

export function loanTimeLeft(loanOrRemaining, emi, t = translate) {
  if (loanOrRemaining && typeof loanOrRemaining === 'object') {
    const sim = simulateAmortization(loanOrRemaining);
    if (sim.neverPaysOff) return t('emiTooLow');
    if (sim.months <= 0) return t('loanComplete');
    const dur = formatDurationMonths(sim.months, t);
    const payoff = formatPayoffDate(sim.months, state.language || 'en');
    return `${dur} · ${t('payoffShort')}: ${payoff}`;
  }
  const remaining = Number(loanOrRemaining) || 0;
  if (remaining <= 0) return t('loanComplete');
  if (!(emi > 0)) return t('enterEmi');
  return formatDurationMonths(Math.ceil(remaining / emi), t);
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
