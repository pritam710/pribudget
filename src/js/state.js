import { normalizeLoan } from './finance.js';

const family = ['grp_family'];
const share = (groups = family, members = []) => ({ private: false, groups: [...groups], members: [...members] });

export const FINANCIAL_GOALS = ['debt_free', 'wealth_building', 'home_purchase', 'emergency_fund', 'retirement'];
export const AVATAR_TONES = ['forest', 'emerald', 'teal', 'slate', 'amber', 'plum'];

export const DEFAULT_PROFILE = {
  fullName: '',
  occupation: '',
  organization: '',
  city: '',
  financialGoal: 'wealth_building',
  savingsTargetPercent: 25,
  avatarInitials: '',
  avatarColor: 'forest'
};

export function normalizeProfile(raw = {}) {
  const src = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const goal = FINANCIAL_GOALS.includes(src.financialGoal) ? src.financialGoal : DEFAULT_PROFILE.financialGoal;
  const color = AVATAR_TONES.includes(src.avatarColor) ? src.avatarColor : DEFAULT_PROFILE.avatarColor;
  const targetRaw = Number(src.savingsTargetPercent);
  const savingsTargetPercent = Number.isFinite(targetRaw)
    ? Math.max(0, Math.min(100, Math.round(targetRaw)))
    : DEFAULT_PROFILE.savingsTargetPercent;
  return {
    fullName: String(src.fullName || '').trim().slice(0, 80),
    occupation: String(src.occupation || '').trim().slice(0, 80),
    organization: String(src.organization || '').trim().slice(0, 80),
    city: String(src.city || '').trim().slice(0, 80),
    financialGoal: goal,
    savingsTargetPercent,
    avatarInitials: String(src.avatarInitials || '').trim().toUpperCase().slice(0, 3),
    avatarColor: color
  };
}

export function getProfileInitials(profile = {}) {
  const custom = String(profile?.avatarInitials || '').trim().toUpperCase().slice(0, 3);
  if (custom) return custom;
  const name = String(profile?.fullName || '').trim();
  if (!name) return 'PB';
  const parts = name.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  return parts[0].slice(0, 2).toUpperCase();
}

export const DEFAULT_STATE = {
  schemaVersion: 2,
  activePage: 'overview',
  viewerRole: 'self',
  language: 'en',
  theme: 'light',
  largeText: false,
  profile: {
    fullName: 'Aarav Mehta',
    occupation: 'Financial Planner',
    organization: 'PriBudget Demo',
    city: 'Pune, India',
    financialGoal: 'wealth_building',
    savingsTargetPercent: 25,
    avatarInitials: 'AM',
    avatarColor: 'forest'
  },
  groups: [
    { id: 'grp_family', name: 'Family Circle', nameKey: 'seedFamilyGroup', icon: 'home' },
    { id: 'grp_friends', name: 'Friends', nameKey: 'seedFriendsGroup', icon: 'people' },
    { id: 'grp_office', name: 'Office & Work', nameKey: 'seedOfficeGroup', icon: 'work' }
  ],
  members: [
    { id: 'mem_m1', name: 'Family member 1', nameKey: 'seedFather', icon: 'person', groupIds: ['grp_family'] },
    { id: 'mem_m2', name: 'Family member 2', nameKey: 'seedMother', icon: 'person', groupIds: ['grp_family'] },
    { id: 'mem_friend', name: 'Friend', nameKey: 'seedFriend', icon: 'person', groupIds: ['grp_friends'] },
    { id: 'mem_office', name: 'Colleague', nameKey: 'seedOfficePartner', icon: 'person', groupIds: ['grp_office'] }
  ],
  incomes: [
    { id: 1, name: 'Example lending', nameKey: 'seedLending', type: 'lending', principal: 125000, monthlyAmount: 4500, baseRent: 0, tenantLightBill: 0, notes: '', sharedWith: share([], ['mem_m1']) },
    { id: 2, name: 'Example rental', nameKey: 'seedRental', type: 'rental', principal: 0, monthlyAmount: 10700, baseRent: 9500, tenantLightBill: 1200, notes: '', sharedWith: share(family, ['mem_m1', 'mem_m2']) },
    { id: 3, name: 'Example monthly income', nameKey: 'seedSalary', type: 'direct', principal: 0, monthlyAmount: 55000, baseRent: 0, tenantLightBill: 0, notes: '', sharedWith: share(['grp_family', 'grp_office']) },
    { id: 4, name: 'Example project income', nameKey: 'seedProjectIncome', type: 'direct', principal: 0, monthlyAmount: 3000, baseRent: 0, tenantLightBill: 0, notes: '', sharedWith: share(['grp_friends'], ['mem_friend']) }
  ],
  properties: [
    { id: 501, assetType: 'real_estate', icon: 'building', name: 'Example rental property', nameKey: 'seedRentedProperty', value: 3200000, note: 'Sample monthly rent plus tenant utility bill', noteKey: 'seedRentedNote', sharedWith: share(family, ['mem_m1']) },
    { id: 502, assetType: 'real_estate', icon: 'home', name: 'Example home', nameKey: 'seedFamilyHome', value: 4700000, note: 'Sample primary residence', noteKey: 'seedFamilyNote', sharedWith: share(family, ['mem_m1', 'mem_m2']) },
    { id: 503, assetType: 'fd_rd', icon: 'bank', name: 'Bank Fixed Deposit', nameKey: 'seedFdAsset', value: 450000, note: 'Sample 7.1% p.a. term deposit', noteKey: 'seedFdNote', sharedWith: share(family) },
    { id: 504, assetType: 'equity', icon: 'chart', name: 'Index Mutual Funds', nameKey: 'seedEquityAsset', value: 380000, note: 'Sample diversified equity portfolio', noteKey: 'seedEquityNote', sharedWith: share(family) },
    { id: 505, assetType: 'gold', icon: 'gold', name: 'Gold Reserve', nameKey: 'seedGoldAsset', value: 220000, note: 'Sample sovereign gold & bullion', noteKey: 'seedGoldNote', sharedWith: share(family) },
    { id: 506, assetType: 'cash_bank', icon: 'wallet', name: 'Savings Account', nameKey: 'seedCashAsset', value: 125000, note: 'Sample emergency liquid balance', noteKey: 'seedCashNote', sharedWith: share(family) }
  ],
  loans: [
    {
      id: 101,
      icon: 'home',
      title: 'Home Loan',
      nameKey: 'seedHouseLoan',
      lender: 'Example National Bank',
      loanType: 'reducing',
      originalPrincipal: 1100000,
      outstandingBalance: 780000,
      totalNeeded: 1100000,
      amountPaid: 320000,
      annualRate: 8.65,
      tenureMonths: 120,
      manualEmi: false,
      monthlyEmi: 13727,
      startDate: '2023-06-01',
      compounding: 'monthly',
      notes: 'Floating repo-linked housing loan',
      open: false,
      sharedWith: share(family, ['mem_m1'])
    },
    {
      id: 102,
      icon: 'hand',
      title: 'Working Credit Line',
      nameKey: 'seedCreditLineLoan',
      lender: 'Example Co-op Bank',
      loanType: 'interest_only',
      originalPrincipal: 200000,
      outstandingBalance: 200000,
      totalNeeded: 200000,
      amountPaid: 0,
      annualRate: 10.5,
      tenureMonths: 36,
      manualEmi: false,
      monthlyEmi: 1750,
      startDate: '2025-12-01',
      compounding: 'monthly',
      notes: 'Interest-only monthly service; bullet principal at maturity',
      open: false,
      sharedWith: share([], ['mem_m1'])
    },
    {
      id: 103,
      icon: 'device',
      title: 'Laptop / Gadget EMI',
      nameKey: 'seedGadgetLoan',
      lender: 'Example FinCorp',
      loanType: 'flat',
      originalPrincipal: 48000,
      outstandingBalance: 36000,
      totalNeeded: 48000,
      amountPaid: 12000,
      annualRate: 9.0,
      tenureMonths: 18,
      manualEmi: false,
      monthlyEmi: 3027,
      startDate: '2026-06-01',
      compounding: 'monthly',
      notes: 'Flat-rate consumer durable loan',
      open: false,
      sharedWith: share(['grp_office'])
    },
    {
      id: 104,
      icon: 'vehicle',
      title: 'Vehicle Loan',
      nameKey: 'seedVehicleLoan',
      lender: 'Example Auto Finance',
      loanType: 'reducing',
      originalPrincipal: 240000,
      outstandingBalance: 160000,
      totalNeeded: 240000,
      amountPaid: 80000,
      annualRate: 9.25,
      tenureMonths: 60,
      manualEmi: false,
      monthlyEmi: 5038,
      startDate: '2025-01-01',
      compounding: 'quarterly',
      notes: 'Quarterly-compounded auto loan',
      open: false,
      sharedWith: share(family)
    }
  ],
  shortLoans: [],
  buckets: [
    { id: 203, householdKey: 'groceries', icon: 'basket', name: 'Groceries & Kitchen', nameKey: 'branchGroceries', amount: 7200, items: [], notes: '', sharedWith: share(family) },
    { id: 207, householdKey: 'fuel', icon: 'vehicle', name: 'Fuel & Transport', nameKey: 'branchFuel', amount: 1800, notes: '', sharedWith: share(family) },
    { id: 201, householdKey: 'electricity', icon: 'bolt', name: 'Electricity Bill', nameKey: 'branchElectricity', amount: 1850, notes: '', sharedWith: share(family) },
    { id: 202, householdKey: 'gas', icon: 'flame', name: 'Gas Cylinder / Piped Gas', nameKey: 'branchGas', amount: 1050, notes: '', sharedWith: share(family) },
    { id: 208, householdKey: 'allowance', icon: 'wallet', name: 'Personal Allowance', nameKey: 'branchAllowance', amount: 1800, notes: '', sharedWith: share(family) },
    { id: 205, householdKey: 'medical', icon: 'medical', name: 'Medical & Emergency', nameKey: 'branchMedical', amount: 4000, notes: '', sharedWith: share(family, ['mem_m1', 'mem_m2']) },
    { id: 204, icon: 'activity', name: 'Fitness & Diet', nameKey: 'gymDiet', amount: 2100, notes: '', sharedWith: share(['grp_friends']) }
  ],
  smallExpenses: [
    { id: 301, name: 'Water cans & milk', nameKey: 'seedWaterExpense', amount: 540, sharedWith: share(family) },
    { id: 302, name: 'Fuel & servicing', nameKey: 'seedPetrolExpense', amount: 780, sharedWith: share(family) },
    { id: 303, name: 'Home repairs', nameKey: 'seedRepairExpense', amount: 350, sharedWith: share(family) }
  ],
  monthlyHistory: [],
  updatedAt: new Date().toISOString()
};

export const state = structuredClone(DEFAULT_STATE);

export function createPrivateStarterState() {
  const starter = structuredClone(DEFAULT_STATE);
  starter.schemaVersion = 2;
  starter.activePage = 'overview';
  starter.viewerRole = 'self';
  starter.profile = structuredClone(DEFAULT_PROFILE);
  starter.members = [];
  starter.incomes = [];
  starter.properties = [];
  starter.loans = [];
  starter.shortLoans = [];
  starter.buckets = starter.buckets.filter(bucket => bucket.householdKey).map(bucket => ({ ...bucket, amount: 0 }));
  starter.smallExpenses = [];
  starter.monthlyHistory = [];
  starter.updatedAt = new Date().toISOString();
  return starter;
}

function migrateAsset(item = {}) {
  const validTypes = ['real_estate', 'fd_rd', 'equity', 'gold', 'cash_bank', 'other'];
  const assetType = validTypes.includes(item.assetType) ? item.assetType : 'real_estate';
  return { ...item, assetType };
}

function migrateLoan(item = {}) {
  const normalized = normalizeLoan(item);
  return {
    ...item,
    loanType: normalized.loanType,
    compounding: normalized.compounding,
    lender: normalized.lender,
    originalPrincipal: normalized.originalPrincipal,
    outstandingBalance: normalized.outstandingBalance,
    totalNeeded: normalized.originalPrincipal,
    amountPaid: Math.max(0, normalized.originalPrincipal - normalized.outstandingBalance),
    annualRate: normalized.annualRate,
    tenureMonths: normalized.tenureMonths,
    manualEmi: normalized.manualEmi,
    monthlyEmi: normalized.monthlyEmi,
    startDate: normalized.startDate,
    notes: normalized.notes,
    open: Boolean(item.open)
  };
}

function migrateHouseholdBucketsV1ToV2(buckets) {
  const oldMedical = buckets.filter(bucket => [205, 206].includes(Number(bucket.id)));
  const medicalAmount = oldMedical.length ? oldMedical.reduce((total, bucket) => total + (Number(bucket.amount) || 0), 0) : undefined;
  const medicalGroups = [...new Set(oldMedical.flatMap(bucket => bucket.sharedWith?.groups || []))];
  const medicalMembers = [...new Set(oldMedical.flatMap(bucket => bucket.sharedWith?.members || []))];
  const branchIds = new Set([201, 202, 203, 205, 207, 208]);
  const branches = DEFAULT_STATE.buckets.filter(bucket => bucket.householdKey).map(seed => {
    const old = seed.householdKey === 'medical'
      ? oldMedical[0]
      : buckets.find(bucket => Number(bucket.id) === Number(seed.id));
    const migrated = { ...seed, ...(old || {}), id: seed.id, householdKey: seed.householdKey, icon: seed.icon, name: seed.name, nameKey: seed.nameKey };
    if (seed.householdKey === 'medical') {
      if (medicalAmount !== undefined) migrated.amount = medicalAmount;
      if (medicalGroups.length || medicalMembers.length) migrated.sharedWith = { private: false, groups: medicalGroups, members: medicalMembers };
    }
    return migrated;
  });
  const remaining = buckets.filter(bucket => !branchIds.has(Number(bucket.id)) && Number(bucket.id) !== 206);
  return [...branches, ...remaining];
}

export function hydrateState(saved) {
  if (!saved || typeof saved !== 'object') return state;
  const merged = { ...structuredClone(DEFAULT_STATE), ...saved };
  for (const key of ['groups', 'members', 'incomes', 'properties', 'loans', 'shortLoans', 'buckets', 'smallExpenses', 'monthlyHistory']) {
    if (!Array.isArray(merged[key])) merged[key] = structuredClone(DEFAULT_STATE[key]);
  }
  const isV2 = Number(saved.schemaVersion) >= 2;
  if (!isV2) {
    merged.buckets = migrateHouseholdBucketsV1ToV2(merged.buckets);
  }
  merged.profile = normalizeProfile(saved.profile ?? DEFAULT_STATE.profile);
  merged.properties = merged.properties.map(migrateAsset);
  merged.loans = merged.loans.map(migrateLoan);
  merged.schemaVersion = 2;
  if (merged.activePage === 'home') merged.activePage = 'overview';
  if (merged.activePage === 'people' || merged.activePage === 'legal') merged.activePage = 'settings';
  if (!['overview', 'incomes', 'assets', 'loans', 'bills', 'profile', 'settings'].includes(merged.activePage)) merged.activePage = 'overview';
  Object.assign(state, merged);
  return state;
}

export function resetState() {
  Object.assign(state, structuredClone(DEFAULT_STATE), { updatedAt: new Date().toISOString() });
  return state;
}

export function stateSnapshot() {
  return structuredClone(state);
}
