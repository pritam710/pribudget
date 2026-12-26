import {
  formatMonthLabel,
  getAssetCurrentValue,
  getMonthKey,
  getPreviousMonthKey,
  normalizeLoan
} from './finance.js';

const family = ['grp_family'];
const share = (groups = family, members = []) => ({ private: false, groups: [...groups], members: [...members] });

export const FINANCIAL_GOALS = ['debt_free', 'wealth_building', 'home_purchase', 'emergency_fund', 'retirement'];
export const AVATAR_TONES = ['forest', 'emerald', 'teal', 'slate', 'amber', 'plum'];
export const VALID_ASSET_TYPES = ['real_estate', 'vehicle', 'fd_rd', 'equity', 'gold', 'cash_bank', 'other'];
export const PROPERTY_SUBTYPES = ['house', 'plot', 'house_plot', 'flat'];
export const VEHICLE_TYPES = ['bike', 'car', 'scooter'];
export const INSURANCE_TYPES = ['health', 'life', 'vehicle', 'other'];
export const BILLING_CYCLES = ['monthly', 'quarterly', 'annual'];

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

function isoDateDaysFromNow(days = 0) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildDemoTransactions() {
  const mk = getMonthKey();
  const d1 = `${mk}-01`;
  const d3 = `${mk}-03`;
  const d5 = `${mk}-05`;
  const d9 = `${mk}-09`;
  const d12 = `${mk}-12`;
  const d16 = `${mk}-16`;
  return [
    { id: 'tx_demo_emi_101', monthKey: mk, kind: 'emi', linkedId: 101, categoryId: null, title: 'Home Loan EMI', amount: 13727, date: d5, sharedWith: share(family, ['mem_m1']) },
    { id: 'tx_demo_emi_104', monthKey: mk, kind: 'emi', linkedId: 104, categoryId: null, title: 'Vehicle Loan EMI', amount: 5038, date: d5, sharedWith: share(family) },
    { id: 'tx_demo_bill_203', monthKey: mk, kind: 'bill', linkedId: 203, categoryId: 203, title: 'Groceries & Kitchen', amount: 7200, date: d1, sharedWith: share(family) },
    { id: 'tx_demo_bill_202', monthKey: mk, kind: 'bill', linkedId: 202, categoryId: 202, title: 'Gas Cylinder / Piped Gas', amount: 1050, date: d3, sharedWith: share(family) },
    { id: 'tx_demo_ins_601', monthKey: mk, kind: 'insurance', linkedId: 601, categoryId: null, title: 'Health Insurance (Monthly Reserve)', amount: 1500, date: d5, sharedWith: share(family) },
    { id: 'tx_demo_exp_301', monthKey: mk, kind: 'expense', linkedId: null, categoryId: 203, title: 'Water cans & milk', nameKey: 'seedWaterExpense', amount: 540, date: d9, sharedWith: share(family) },
    { id: 'tx_demo_exp_302', monthKey: mk, kind: 'expense', linkedId: null, categoryId: 207, title: 'Fuel & servicing', nameKey: 'seedPetrolExpense', amount: 780, date: d12, sharedWith: share(family) },
    { id: 'tx_demo_exp_303', monthKey: mk, kind: 'expense', linkedId: null, categoryId: 208, title: 'Home repairs', nameKey: 'seedRepairExpense', amount: 350, date: d16, sharedWith: share(family) }
  ];
}

function buildDemoMonthlyHistory() {
  const prevKey = getPreviousMonthKey(getMonthKey());
  return [
    {
      id: `hist_${prevKey}`,
      monthKey: prevKey,
      month: formatMonthLabel(prevKey, 'en'),
      income: 73200,
      emisPaid: 23507,
      billsPaid: 16900,
      insurancesPaid: 2950,
      dailyExpenses: 2180,
      totalOutflow: 45537,
      netSaved: 27663,
      netWorth: 7985000,
      categories: [
        { categoryId: '203', label: 'Groceries & Kitchen', amount: 1240 },
        { categoryId: '207', label: 'Fuel & Transport', amount: 940 }
      ],
      archivedAt: new Date().toISOString(),
      sharedWith: share(family)
    }
  ];
}

export function buildDefaultState() {
  return {
    schemaVersion: 3,
    activePage: 'overview',
    viewerRole: 'self',
    language: 'en',
    theme: 'light',
    largeText: false,
    reminderDismissedMonth: '',
    profile: {
      fullName: 'Demo Person',
      occupation: 'Sample Occupation',
      organization: 'Demo Workspace',
      city: 'Sample City',
      financialGoal: 'wealth_building',
      savingsTargetPercent: 25,
      avatarInitials: 'DP',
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
      { id: 1, name: 'Sample Lending', nameKey: 'seedLending', type: 'lending', principal: 125000, monthlyAmount: 4500, baseRent: 0, tenantLightBill: 0, notes: '', isStarter: false, sharedWith: share([], ['mem_m1']) },
      { id: 2, name: 'Sample Rental', nameKey: 'seedRental', type: 'rental', principal: 0, monthlyAmount: 10700, baseRent: 9500, tenantLightBill: 1200, notes: '', isStarter: false, sharedWith: share(family, ['mem_m1', 'mem_m2']) },
      { id: 3, name: 'Sample Monthly Salary', nameKey: 'seedSalary', type: 'direct', principal: 0, monthlyAmount: 55000, baseRent: 0, tenantLightBill: 0, notes: '', isStarter: false, sharedWith: share(['grp_family', 'grp_office']) },
      { id: 4, name: 'Sample Side Income', nameKey: 'seedProjectIncome', type: 'direct', principal: 0, monthlyAmount: 3000, baseRent: 0, tenantLightBill: 0, notes: '', isStarter: false, sharedWith: share(['grp_friends'], ['mem_friend']) }
    ],
    properties: [
      {
        id: 501,
        assetType: 'real_estate',
        propertySubtype: 'flat',
        locality: 'Sample Area',
        areaSqft: 980,
        purchaseYear: 2019,
        purchasePrice: 2000000,
        appreciationRate: 7,
        manualValueOverride: null,
        linkedLoanId: null,
        icon: 'building',
        name: 'Sample Rental Property',
        nameKey: 'seedRentedProperty',
        value: 3211563,
        note: 'Sample monthly rent plus tenant utility bill',
        noteKey: 'seedRentedNote',
        isStarter: false,
        sharedWith: share(family, ['mem_m1'])
      },
      {
        id: 502,
        assetType: 'real_estate',
        propertySubtype: 'house',
        locality: 'Sample Locality',
        areaSqft: 1650,
        purchaseYear: 2018,
        purchasePrice: 2800000,
        appreciationRate: 7,
        manualValueOverride: null,
        linkedLoanId: 101,
        icon: 'home',
        name: 'Sample Home',
        nameKey: 'seedFamilyHome',
        value: 4810921,
        note: 'Sample primary residence',
        noteKey: 'seedFamilyNote',
        isStarter: false,
        sharedWith: share(family, ['mem_m1', 'mem_m2'])
      },
      {
        id: 507,
        assetType: 'vehicle',
        vehicleType: 'car',
        modelName: 'Sample Car Model',
        purchaseYear: 2023,
        purchasePrice: 1450000,
        manualValueOverride: null,
        icon: 'vehicle',
        name: 'Sample Vehicle',
        nameKey: 'seedVehicleAsset',
        value: 963090,
        note: 'Sample depreciating vehicle asset',
        noteKey: 'seedVehicleNote',
        isStarter: false,
        sharedWith: share(family)
      },
      { id: 503, assetType: 'fd_rd', icon: 'bank', name: 'Sample Fixed Deposit', nameKey: 'seedFdAsset', value: 450000, note: 'Sample 7.1% p.a. term deposit', noteKey: 'seedFdNote', isStarter: false, sharedWith: share(family) },
      { id: 504, assetType: 'equity', icon: 'chart', name: 'Sample Mutual Funds', nameKey: 'seedEquityAsset', value: 380000, note: 'Sample diversified equity portfolio', noteKey: 'seedEquityNote', isStarter: false, sharedWith: share(family) },
      { id: 505, assetType: 'gold', icon: 'gold', name: 'Sample Gold Reserve', nameKey: 'seedGoldAsset', value: 220000, note: 'Sample sovereign gold & bullion', noteKey: 'seedGoldNote', isStarter: false, sharedWith: share(family) },
      { id: 506, assetType: 'cash_bank', icon: 'wallet', name: 'Sample Savings Account', nameKey: 'seedCashAsset', value: 125000, note: 'Sample emergency liquid balance', noteKey: 'seedCashNote', isStarter: false, sharedWith: share(family) }
    ],
    loans: [
      {
        id: 101,
        icon: 'home',
        title: 'Sample Home Loan',
        nameKey: 'seedHouseLoan',
        lender: 'Sample Bank',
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
        notes: 'Sample floating-rate housing loan',
        open: false,
        isStarter: false,
        sharedWith: share(family, ['mem_m1'])
      },
      {
        id: 102,
        icon: 'hand',
        title: 'Sample Credit Line',
        nameKey: 'seedCreditLineLoan',
        lender: 'Sample Co-op Bank',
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
        notes: 'Sample interest-only monthly service',
        open: false,
        isStarter: false,
        sharedWith: share([], ['mem_m1'])
      },
      {
        id: 103,
        icon: 'device',
        title: 'Sample Gadget EMI',
        nameKey: 'seedGadgetLoan',
        lender: 'Sample Finance',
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
        notes: 'Sample flat-rate consumer loan',
        open: false,
        isStarter: false,
        sharedWith: share(['grp_office'])
      },
      {
        id: 104,
        icon: 'vehicle',
        title: 'Sample Vehicle Loan',
        nameKey: 'seedVehicleLoan',
        lender: 'Sample Auto Finance',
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
        notes: 'Sample quarterly-compounded auto loan',
        open: false,
        isStarter: false,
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
    insurances: [
      {
        id: 601,
        policyName: 'Sample Health Cover',
        nameKey: 'starterHealthInsurance',
        insurer: 'Sample Health Insurer',
        policyType: 'health',
        sumAssured: 1000000,
        premiumAmount: 18000,
        billingCycle: 'annual',
        renewalDate: isoDateDaysFromNow(140),
        notes: 'Sample family floater policy',
        isStarter: false,
        sharedWith: share(family)
      },
      {
        id: 602,
        policyName: 'Sample Term Life Cover',
        nameKey: 'starterLifeInsurance',
        insurer: 'Sample Life Insurer',
        policyType: 'life',
        sumAssured: 10000000,
        premiumAmount: 12000,
        billingCycle: 'annual',
        renewalDate: isoDateDaysFromNow(95),
        notes: 'Sample pure term policy',
        isStarter: false,
        sharedWith: share(family)
      },
      {
        id: 603,
        policyName: 'Sample Motor Cover',
        nameKey: 'starterVehicleInsurance',
        insurer: 'Sample Motor Insurer',
        policyType: 'vehicle',
        sumAssured: 950000,
        premiumAmount: 5400,
        billingCycle: 'quarterly',
        renewalDate: isoDateDaysFromNow(18),
        notes: 'Sample comprehensive motor policy',
        isStarter: false,
        sharedWith: share(family)
      }
    ],
    transactions: buildDemoTransactions(),
    smallExpenses: [],
    monthlyHistory: buildDemoMonthlyHistory(),
    updatedAt: new Date().toISOString()
  };
}

export const DEFAULT_STATE = buildDefaultState();
export const state = structuredClone(DEFAULT_STATE);

export function createPrivateStarterState() {
  const starter = buildDefaultState();
  const currentYear = new Date().getFullYear();
  starter.schemaVersion = 3;
  starter.activePage = 'overview';
  starter.viewerRole = 'self';
  starter.reminderDismissedMonth = '';
  starter.profile = structuredClone(DEFAULT_PROFILE);
  starter.members = [];
  starter.incomes = [
    { id: 1001, name: 'Primary Salary / Job Income', nameKey: 'starterSalaryIncome', type: 'direct', principal: 0, monthlyAmount: 0, baseRent: 0, tenantLightBill: 0, notes: '', isStarter: true, sharedWith: share(family) },
    { id: 1002, name: 'Rental / Side Income', nameKey: 'starterRentalIncome', type: 'rental', principal: 0, monthlyAmount: 0, baseRent: 0, tenantLightBill: 0, notes: '', isStarter: true, sharedWith: share(family) }
  ];
  starter.properties = [
    {
      id: 2001,
      assetType: 'real_estate',
      propertySubtype: 'house',
      locality: '',
      areaSqft: 0,
      purchaseYear: currentYear,
      purchasePrice: 0,
      appreciationRate: 7,
      manualValueOverride: null,
      linkedLoanId: null,
      icon: 'home',
      name: 'House / Plot',
      nameKey: 'starterHouseAsset',
      value: 0,
      note: '',
      isStarter: true,
      sharedWith: share(family)
    },
    {
      id: 2002,
      assetType: 'vehicle',
      vehicleType: 'bike',
      modelName: '',
      purchaseYear: currentYear,
      purchasePrice: 0,
      manualValueOverride: null,
      icon: 'vehicle',
      name: 'Bike / Vehicle',
      nameKey: 'starterVehicleAsset',
      value: 0,
      note: '',
      isStarter: true,
      sharedWith: share(family)
    },
    {
      id: 2003,
      assetType: 'fd_rd',
      icon: 'bank',
      name: 'Bank / FD Savings',
      nameKey: 'starterBankSavingsAsset',
      value: 0,
      note: '',
      isStarter: true,
      sharedWith: share(family)
    }
  ];
  starter.loans = [
    {
      id: 3001,
      icon: 'home',
      title: 'Home Loan',
      nameKey: 'starterHomeLoan',
      lender: '',
      loanType: 'reducing',
      originalPrincipal: 0,
      outstandingBalance: 0,
      totalNeeded: 0,
      amountPaid: 0,
      annualRate: 8.5,
      tenureMonths: 240,
      manualEmi: false,
      monthlyEmi: 0,
      startDate: '',
      compounding: 'monthly',
      notes: '',
      open: false,
      isStarter: true,
      sharedWith: share(family)
    },
    {
      id: 3002,
      icon: 'hand',
      title: 'Personal Loan',
      nameKey: 'starterPersonalLoan',
      lender: '',
      loanType: 'reducing',
      originalPrincipal: 0,
      outstandingBalance: 0,
      totalNeeded: 0,
      amountPaid: 0,
      annualRate: 11.5,
      tenureMonths: 60,
      manualEmi: false,
      monthlyEmi: 0,
      startDate: '',
      compounding: 'monthly',
      notes: '',
      open: false,
      isStarter: true,
      sharedWith: share(family)
    }
  ];
  starter.shortLoans = [];
  starter.buckets = [
    ...starter.buckets.filter(bucket => bucket.householdKey).map(bucket => ({
      ...bucket,
      amount: 0,
      isStarter: true,
      items: bucket.householdKey === 'groceries' ? [] : bucket.items
    })),
    { id: 209, householdKey: 'water', icon: 'droplet', name: 'Water Bill', nameKey: 'branchWater', amount: 0, notes: '', isStarter: true, sharedWith: share(family) },
    { id: 210, householdKey: 'wifi', icon: 'wifi', name: 'Wi-Fi / Broadband', nameKey: 'branchWifi', amount: 0, notes: '', isStarter: true, sharedWith: share(family) }
  ];
  starter.insurances = [
    { id: 4001, policyName: 'Health Insurance', nameKey: 'starterHealthInsurance', insurer: '', policyType: 'health', sumAssured: 0, premiumAmount: 0, billingCycle: 'annual', renewalDate: '', notes: '', isStarter: true, sharedWith: share(family) },
    { id: 4002, policyName: 'Life / Term Insurance', nameKey: 'starterLifeInsurance', insurer: '', policyType: 'life', sumAssured: 0, premiumAmount: 0, billingCycle: 'annual', renewalDate: '', notes: '', isStarter: true, sharedWith: share(family) },
    { id: 4003, policyName: 'Vehicle Insurance', nameKey: 'starterVehicleInsurance', insurer: '', policyType: 'vehicle', sumAssured: 0, premiumAmount: 0, billingCycle: 'annual', renewalDate: '', notes: '', isStarter: true, sharedWith: share(family) }
  ];
  starter.transactions = [];
  starter.smallExpenses = [];
  starter.monthlyHistory = [];
  starter.updatedAt = new Date().toISOString();
  return starter;
}

export function normalizeAsset(item = {}, loans = []) {
  const assetType = VALID_ASSET_TYPES.includes(item.assetType) ? item.assetType : 'real_estate';
  const base = {
    ...item,
    assetType,
    isStarter: Boolean(item.isStarter)
  };
  const normalizeEstimateMeta = meta => {
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) return null;
    const low = Math.max(0, Math.round(Number(meta.low) || 0));
    const mid = Math.max(0, Math.round(Number(meta.mid ?? meta.estimatedValue) || 0));
    const high = Math.max(0, Math.round(Number(meta.high) || 0));
    if (!mid && !low && !high) return null;
    return {
      low,
      mid,
      high,
      summary: String(meta.summary || '').trim().slice(0, 320),
      basis: String(meta.basis || '').trim().slice(0, 160),
      asOf: String(meta.asOf || '').trim().slice(0, 20),
      source: String(meta.source || 'builtin').trim().slice(0, 20)
    };
  };

  if (assetType === 'real_estate') {
    base.propertySubtype = PROPERTY_SUBTYPES.includes(item.propertySubtype) ? item.propertySubtype : 'house';
    base.locality = String(item.locality || '').trim();
    base.areaSqft = Math.max(0, Number(item.areaSqft) || 0);
    base.purchaseYear = Number(item.purchaseYear) || new Date().getFullYear();
    base.purchasePrice = Math.max(0, Number(item.purchasePrice) || 0);
    base.appreciationRate = Number.isFinite(Number(item.appreciationRate)) ? Number(item.appreciationRate) : 7;
    base.manualValueOverride = (item.manualValueOverride === null || item.manualValueOverride === undefined || item.manualValueOverride === '')
      ? null
      : Math.max(0, Number(item.manualValueOverride) || 0);
    base.linkedLoanId = item.linkedLoanId ? item.linkedLoanId : null;
    base.lastEstimatedAt = String(item.lastEstimatedAt || '').trim();
    base.lastEstimateMeta = normalizeEstimateMeta(item.lastEstimateMeta);
    if (base.purchasePrice > 0 || base.manualValueOverride !== null) {
      base.value = getAssetCurrentValue(base, loans);
    } else {
      base.value = Math.max(0, Number(item.value) || 0);
    }
  } else if (assetType === 'vehicle') {
    base.vehicleType = VEHICLE_TYPES.includes(item.vehicleType) ? item.vehicleType : 'bike';
    base.modelName = String(item.modelName || '').trim();
    base.purchaseYear = Number(item.purchaseYear) || new Date().getFullYear();
    base.purchasePrice = Math.max(0, Number(item.purchasePrice) || 0);
    base.manualValueOverride = (item.manualValueOverride === null || item.manualValueOverride === undefined || item.manualValueOverride === '')
      ? null
      : Math.max(0, Number(item.manualValueOverride) || 0);
    base.lastEstimatedAt = String(item.lastEstimatedAt || '').trim();
    base.lastEstimateMeta = normalizeEstimateMeta(item.lastEstimateMeta);
    if (base.purchasePrice > 0 || base.manualValueOverride !== null) {
      base.value = getAssetCurrentValue(base, loans);
    } else {
      base.value = Math.max(0, Number(item.value) || 0);
    }
  } else {
    base.value = Math.max(0, Number(item.value) || 0);
  }
  return base;
}

export function normalizeInsurance(item = {}) {
  const policyType = INSURANCE_TYPES.includes(item.policyType) ? item.policyType : 'health';
  const billingCycle = BILLING_CYCLES.includes(item.billingCycle) ? item.billingCycle : 'annual';
  return {
    ...item,
    policyName: String(item.policyName || item.name || '').trim(),
    insurer: String(item.insurer || '').trim(),
    policyType,
    sumAssured: Math.max(0, Number(item.sumAssured) || 0),
    premiumAmount: Math.max(0, Number(item.premiumAmount) || 0),
    billingCycle,
    renewalDate: String(item.renewalDate || '').trim(),
    notes: String(item.notes || '').trim(),
    isStarter: Boolean(item.isStarter),
    sharedWith: item.sharedWith || share(family)
  };
}

export function defaultReminderSchedule() {
  return {
    enabled: false,
    repeat: 'once',
    date: '',
    dayOfMonth: null,
    time: '10:00'
  };
}

export function normalizeReminderSchedule(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return defaultReminderSchedule();
  const repeat = raw.repeat === 'monthly' ? 'monthly' : 'once';
  const dateRaw = String(raw.date || '').trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateRaw) ? dateRaw : '';
  const dayRaw = raw.dayOfMonth;
  const dayNum = dayRaw === null || dayRaw === undefined || dayRaw === '' ? NaN : Number(dayRaw);
  const dayOfMonth = Number.isFinite(dayNum) && dayNum >= 1 && dayNum <= 31 ? Math.round(dayNum) : null;
  const timeRaw = String(raw.time || '').trim();
  const time = /^([01]\d|2[0-3]):[0-5]\d$/.test(timeRaw) ? timeRaw : '10:00';
  return {
    enabled: Boolean(raw.enabled),
    repeat,
    date,
    dayOfMonth,
    time
  };
}

export function normalizePaymentHistory(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter(entry => entry && typeof entry === 'object' && !Array.isArray(entry))
    .map((entry, idx) => {
      const amount = Math.max(0, Math.round(Number(entry.amount) || 0));
      const paidAt = String(entry.paidAt || '').trim();
      if (!paidAt || amount <= 0) return null;
      const normalized = {
        id: String(entry.id || `pay_${idx}_${Date.now()}`),
        amount,
        paidAt,
        note: String(entry.note || '').trim().slice(0, 200)
      };
      if (Number.isFinite(Number(entry.principalPaid))) normalized.principalPaid = Math.max(0, Math.round(Number(entry.principalPaid)));
      if (Number.isFinite(Number(entry.interestPaid))) normalized.interestPaid = Math.max(0, Math.round(Number(entry.interestPaid)));
      if (entry.txId) normalized.txId = String(entry.txId);
      return normalized;
    })
    .filter(Boolean)
    .sort((a, b) => String(b.paidAt).localeCompare(String(a.paidAt)));
}

export function normalizeReminderFields(item = {}) {
  return {
    borrowerPhone: String(item.borrowerPhone || '').trim().slice(0, 32),
    reminderMessage: String(item.reminderMessage ?? '').slice(0, 1500),
    reminderSchedule: normalizeReminderSchedule(item.reminderSchedule),
    lastRemindedAt: String(item.lastRemindedAt || '').trim(),
    paymentHistory: normalizePaymentHistory(item.paymentHistory)
  };
}

export function normalizeIncome(item = {}) {
  return {
    ...item,
    ...normalizeReminderFields(item)
  };
}

export function normalizeShortLoan(item = {}) {
  return {
    ...item,
    personName: String(item.personName || '').trim(),
    amount: Math.max(0, Number(item.amount) || 0),
    direction: item.direction === 'borrowed' ? 'borrowed' : 'given',
    dueDate: String(item.dueDate || '').trim(),
    notes: String(item.notes || '').trim(),
    settledAt: item.settledAt ? String(item.settledAt) : null,
    sharedWith: item.sharedWith || share(family),
    ...normalizeReminderFields(item)
  };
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
    open: Boolean(item.open),
    isStarter: Boolean(item.isStarter),
    ...normalizeReminderFields(item)
  };
}

function migrateHouseholdBucketsV1ToV2(buckets) {
  const seedBuckets = buildDefaultState().buckets;
  const oldMedical = buckets.filter(bucket => [205, 206].includes(Number(bucket.id)));
  const medicalAmount = oldMedical.length ? oldMedical.reduce((total, bucket) => total + (Number(bucket.amount) || 0), 0) : undefined;
  const medicalGroups = [...new Set(oldMedical.flatMap(bucket => bucket.sharedWith?.groups || []))];
  const medicalMembers = [...new Set(oldMedical.flatMap(bucket => bucket.sharedWith?.members || []))];
  const branchIds = new Set([201, 202, 203, 205, 207, 208]);
  const branches = seedBuckets.filter(bucket => bucket.householdKey).map(seed => {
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

function migrateSmallExpensesToTransactions(smallExpenses = [], existingTransactions = [], fallbackMonthKey = getMonthKey()) {
  const txs = Array.isArray(existingTransactions) ? [...existingTransactions] : [];
  if (!Array.isArray(smallExpenses) || !smallExpenses.length) return txs;
  const existingIds = new Set(txs.map(tx => String(tx.id)));
  const fallbackDate = `${fallbackMonthKey}-01`;
  smallExpenses.forEach(exp => {
    const txId = `tx_mig_${exp.id}`;
    if (existingIds.has(txId)) return;
    txs.push({
      id: txId,
      monthKey: fallbackMonthKey,
      kind: 'expense',
      linkedId: null,
      categoryId: exp.categoryId ?? null,
      title: String(exp.name || exp.title || 'Expense').trim(),
      ...(exp.nameKey ? { nameKey: exp.nameKey } : {}),
      amount: Math.max(0, Number(exp.amount) || 0),
      date: exp.date || fallbackDate,
      sharedWith: exp.sharedWith || share(family)
    });
  });
  return txs;
}

export function hydrateState(saved) {
  if (!saved || typeof saved !== 'object') return state;
  const freshDefault = buildDefaultState();
  const merged = { ...freshDefault, ...saved };
  for (const key of ['groups', 'members', 'incomes', 'properties', 'loans', 'shortLoans', 'buckets', 'monthlyHistory']) {
    if (!Array.isArray(merged[key])) merged[key] = freshDefault[key];
  }
  const version = Number(saved.schemaVersion) || 1;
  if (version < 2) {
    merged.buckets = migrateHouseholdBucketsV1ToV2(merged.buckets);
  }
  merged.profile = normalizeProfile(saved.profile ?? freshDefault.profile);
  merged.incomes = merged.incomes.map(normalizeIncome);
  merged.loans = merged.loans.map(migrateLoan);
  merged.shortLoans = merged.shortLoans.map(normalizeShortLoan);
  merged.properties = merged.properties.map(asset => normalizeAsset(asset, merged.loans));
  merged.insurances = Array.isArray(saved.insurances)
    ? saved.insurances.map(normalizeInsurance)
    : (version < 3 ? [] : freshDefault.insurances.map(normalizeInsurance));

  if (version < 3) {
    const baseTx = Array.isArray(saved.transactions) ? saved.transactions : [];
    merged.transactions = migrateSmallExpensesToTransactions(saved.smallExpenses, baseTx, getMonthKey());
    merged.smallExpenses = [];
  } else {
    merged.transactions = Array.isArray(saved.transactions) ? saved.transactions : [];
    if (Array.isArray(saved.smallExpenses) && saved.smallExpenses.length) {
      merged.transactions = migrateSmallExpensesToTransactions(saved.smallExpenses, merged.transactions, getMonthKey());
      merged.smallExpenses = [];
    } else {
      merged.smallExpenses = [];
    }
  }

  merged.reminderDismissedMonth = String(saved.reminderDismissedMonth || '');
  merged.schemaVersion = 3;
  if (merged.activePage === 'home') merged.activePage = 'overview';
  if (merged.activePage === 'people' || merged.activePage === 'legal') merged.activePage = 'settings';
  if (!['overview', 'incomes', 'assets', 'loans', 'bills', 'profile', 'settings'].includes(merged.activePage)) merged.activePage = 'overview';
  Object.assign(state, merged);
  return state;
}

export function resetState() {
  Object.assign(state, buildDefaultState(), { updatedAt: new Date().toISOString() });
  return state;
}

export function stateSnapshot() {
  return structuredClone(state);
}
