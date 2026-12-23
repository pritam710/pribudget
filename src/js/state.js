const family = ['grp_family'];
const share = (groups = family, members = []) => ({ private: false, groups: [...groups], members: [...members] });

export const DEFAULT_STATE = {
  activePage: 'overview',
  viewerRole: 'self',
  language: 'en',
  theme: 'beige',
  largeText: false,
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
    { id: 1, name: 'Example lending', nameKey: 'seedLending', type: 'lending', principal: 125000, monthlyAmount: 4500, baseRent: 0, tenantLightBill: 0, sharedWith: share([], ['mem_m1']) },
    { id: 2, name: 'Example rental', nameKey: 'seedRental', type: 'rental', principal: 0, monthlyAmount: 10700, baseRent: 9500, tenantLightBill: 1200, sharedWith: share(family, ['mem_m1', 'mem_m2']) },
    { id: 3, name: 'Example monthly income', nameKey: 'seedSalary', type: 'direct', principal: 0, monthlyAmount: 55000, baseRent: 0, tenantLightBill: 0, sharedWith: share(['grp_family', 'grp_office']) },
    { id: 4, name: 'Example project income', nameKey: 'seedProjectIncome', type: 'direct', principal: 0, monthlyAmount: 3000, baseRent: 0, tenantLightBill: 0, sharedWith: share(['grp_friends'], ['mem_friend']) }
  ],
  properties: [
    { id: 501, icon: 'building', name: 'Example rental property', nameKey: 'seedRentedProperty', value: 3200000, note: 'Sample monthly rent plus tenant utility bill', noteKey: 'seedRentedNote', sharedWith: share(family, ['mem_m1']) },
    { id: 502, icon: 'home', name: 'Example home', nameKey: 'seedFamilyHome', value: 4700000, note: 'Sample primary residence', noteKey: 'seedFamilyNote', sharedWith: share(family, ['mem_m1', 'mem_m2']) },
    { id: 503, icon: 'land', name: 'Example land', nameKey: 'seedFamilyPlot', value: 900000, note: 'Sample land holding', noteKey: 'seedPlotNote', sharedWith: share(family) }
  ],
  loans: [
    { id: 101, icon: 'home', title: 'Example home loan', nameKey: 'seedHouseLoan', totalNeeded: 1100000, amountPaid: 320000, monthlyEmi: 12500, open: false, sharedWith: share(family, ['mem_m1']) },
    { id: 102, icon: 'hand', title: 'Example personal loan', nameKey: 'seedPersonalLoan', totalNeeded: 90000, amountPaid: 25000, monthlyEmi: 3500, open: false, sharedWith: share([], ['mem_m1']) },
    { id: 103, icon: 'device', title: 'Example device EMI', nameKey: 'seedGadgetLoan', totalNeeded: 48000, amountPaid: 12000, monthlyEmi: 3000, open: false, sharedWith: share(['grp_office']) },
    { id: 104, icon: 'vehicle', title: 'Example vehicle EMI', nameKey: 'seedVehicleLoan', totalNeeded: 95000, amountPaid: 24000, monthlyEmi: 2800, open: false, sharedWith: share(family) }
  ],
  shortLoans: [],
  buckets: [
    { id: 203, householdKey: 'groceries', icon: 'basket', name: 'Example groceries', nameKey: 'branchGroceries', amount: 7200, items: [], sharedWith: share(family) },
    { id: 207, householdKey: 'fuel', icon: 'vehicle', name: 'Example transport', nameKey: 'branchFuel', amount: 1800, sharedWith: share(family) },
    { id: 201, householdKey: 'electricity', icon: 'bolt', name: 'Example electricity', nameKey: 'branchElectricity', amount: 1850, sharedWith: share(family) },
    { id: 202, householdKey: 'gas', icon: 'flame', name: 'Example gas', nameKey: 'branchGas', amount: 1050, sharedWith: share(family) },
    { id: 208, householdKey: 'allowance', icon: 'wallet', name: 'Example allowance', nameKey: 'branchAllowance', amount: 1800, sharedWith: share(family) },
    { id: 205, householdKey: 'medical', icon: 'medical', name: 'Example medical reserve', nameKey: 'branchMedical', amount: 4000, sharedWith: share(family, ['mem_m1', 'mem_m2']) },
    { id: 204, icon: 'activity', name: 'Example fitness', nameKey: 'gymDiet', amount: 2100, sharedWith: share(['grp_friends']) }
  ],
  smallExpenses: [
    { id: 301, name: 'Example water and milk', nameKey: 'seedWaterExpense', amount: 540, sharedWith: share(family) },
    { id: 302, name: 'Example servicing', nameKey: 'seedPetrolExpense', amount: 780, sharedWith: share(family) },
    { id: 303, name: 'Example repairs', nameKey: 'seedRepairExpense', amount: 350, sharedWith: share(family) }
  ],
  monthlyHistory: [],
  updatedAt: new Date().toISOString()
};

export const state = structuredClone(DEFAULT_STATE);

export function createPrivateStarterState() {
  const starter = structuredClone(DEFAULT_STATE);
  starter.activePage = 'overview';
  starter.viewerRole = 'self';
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

function migrateHouseholdBuckets(buckets) {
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
  const merged = { ...DEFAULT_STATE, ...saved };
  for (const key of ['groups', 'members', 'incomes', 'properties', 'loans', 'shortLoans', 'buckets', 'smallExpenses', 'monthlyHistory']) {
    if (!Array.isArray(merged[key])) merged[key] = structuredClone(DEFAULT_STATE[key]);
  }
  merged.buckets = migrateHouseholdBuckets(merged.buckets);
  if (merged.activePage === 'home') merged.activePage = 'overview';
  if (merged.activePage === 'people' || merged.activePage === 'legal') merged.activePage = 'settings';
  if (!['overview', 'incomes', 'assets', 'loans', 'bills', 'settings'].includes(merged.activePage)) merged.activePage = 'overview';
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
