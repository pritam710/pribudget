const MAX_MONTHS = 600; // 50-year safety cap for amortization loops

export function effectiveMonthlyRate(annualRate = 0, compounding = 'monthly') {
  const rate = Math.max(0, Number(annualRate) || 0) / 100;
  if (rate === 0) return 0;
  if (compounding === 'quarterly') return Math.pow(1 + rate / 4, 4 / 12) - 1;
  if (compounding === 'annually') return Math.pow(1 + rate, 1 / 12) - 1;
  return rate / 12;
}

export function calculateStandardEmi(principal, annualRate, tenureMonths, compounding = 'monthly') {
  const P = Math.max(0, Number(principal) || 0);
  const n = Math.max(1, Math.round(Number(tenureMonths) || 1));
  if (P <= 0) return 0;
  const r = effectiveMonthlyRate(annualRate, compounding);
  if (r === 0) return P / n;
  const factor = Math.pow(1 + r, n);
  return (P * r * factor) / (factor - 1);
}

export function calculateFlatTotalInterest(originalPrincipal, annualRate, tenureMonths) {
  const P = Math.max(0, Number(originalPrincipal) || 0);
  const rate = Math.max(0, Number(annualRate) || 0) / 100;
  const years = Math.max(0, Number(tenureMonths) || 0) / 12;
  return P * rate * years;
}

export function calculateAutoEmi({
  loanType = 'reducing',
  originalPrincipal = 0,
  outstandingBalance = 0,
  annualRate = 0,
  tenureMonths = 60,
  compounding = 'monthly'
}) {
  const P = Math.max(0, Number(originalPrincipal) || Number(outstandingBalance) || 0);
  const bal = Math.max(0, Number(outstandingBalance) || P);
  const n = Math.max(1, Math.round(Number(tenureMonths) || 60));
  const rate = Math.max(0, Number(annualRate) || 0);

  if (loanType === 'interest_only') {
    const r = effectiveMonthlyRate(rate, compounding);
    return Math.round(bal * r);
  }
  if (loanType === 'flat') {
    if (P <= 0) return 0;
    const totalInterest = calculateFlatTotalInterest(P, rate, n);
    return Math.round((P + totalInterest) / n);
  }
  // Reducing balance standard EMI
  return Math.round(calculateStandardEmi(P, rate, n, compounding));
}

export function estimateEffectiveAprFromFlat(principal, totalMonthlyPayment, tenureMonths) {
  const P = Math.max(0, Number(principal) || 0);
  const pmt = Math.max(0, Number(totalMonthlyPayment) || 0);
  const n = Math.max(1, Math.round(Number(tenureMonths) || 1));
  if (P <= 0 || pmt * n <= P) return 0;
  let low = 0;
  let high = 1.5; // 150% p.a. upper bound
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    const r = mid / 12;
    const factor = Math.pow(1 + r, n);
    const est = (P * r * factor) / (factor - 1);
    if (est > pmt) high = mid;
    else low = mid;
  }
  return Math.round(((low + high) / 2) * 10000) / 100;
}

export function normalizeLoan(loan = {}) {
  const loanType = ['reducing', 'interest_only', 'flat'].includes(loan.loanType) ? loan.loanType : 'reducing';
  const compounding = ['monthly', 'quarterly', 'annually'].includes(loan.compounding) ? loan.compounding : 'monthly';
  const originalPrincipal = Math.max(0, Number(loan.originalPrincipal ?? loan.totalNeeded) || 0);
  const legacyPaid = Math.max(0, Number(loan.amountPaid) || 0);
  const hasExplicitBalance = loan.outstandingBalance !== undefined && loan.outstandingBalance !== null && loan.outstandingBalance !== '';
  const outstandingBalance = hasExplicitBalance
    ? Math.max(0, Number(loan.outstandingBalance) || 0)
    : Math.max(0, originalPrincipal - legacyPaid);
  const annualRate = Math.max(0, Number(loan.annualRate) || 0);
  const tenureMonths = Math.max(1, Math.round(Number(loan.tenureMonths) || estimateTenureFromEmi(originalPrincipal, outstandingBalance, loan.monthlyEmi, annualRate, compounding)));
  const manualEmi = Boolean(loan.manualEmi);
  const computedEmi = calculateAutoEmi({ loanType, originalPrincipal, outstandingBalance, annualRate, tenureMonths, compounding });
  const monthlyEmi = manualEmi && Number(loan.monthlyEmi) > 0
    ? Math.max(0, Number(loan.monthlyEmi))
    : (Number(loan.monthlyEmi) > 0 && loan.manualEmi === undefined ? Number(loan.monthlyEmi) : computedEmi);

  return {
    ...loan,
    loanType,
    compounding,
    lender: String(loan.lender || '').trim(),
    originalPrincipal,
    outstandingBalance,
    annualRate,
    tenureMonths,
    manualEmi,
    monthlyEmi: Math.round(monthlyEmi),
    autoEmi: computedEmi,
    startDate: String(loan.startDate || '').trim(),
    notes: String(loan.notes || '').trim()
  };
}

function estimateTenureFromEmi(originalPrincipal, balance, emi, annualRate, compounding) {
  const P = balance > 0 ? balance : originalPrincipal;
  const pmt = Number(emi) || 0;
  if (P <= 0 || pmt <= 0) return 60;
  const r = effectiveMonthlyRate(annualRate, compounding);
  if (r === 0) return Math.max(1, Math.min(MAX_MONTHS, Math.ceil(P / pmt)));
  if (pmt <= P * r) return 120;
  const n = -Math.log(1 - (P * r) / pmt) / Math.log(1 + r);
  return Number.isFinite(n) && n > 0 ? Math.max(1, Math.min(MAX_MONTHS, Math.ceil(n))) : 60;
}

export function elapsedMonthsSince(startDate, referenceDate = new Date()) {
  if (!startDate) return 0;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(startDate);
  if (!match) return 0;
  const startYear = Number(match[1]);
  const startMonth = Number(match[2]) - 1;
  const diff = (referenceDate.getFullYear() - startYear) * 12 + (referenceDate.getMonth() - startMonth);
  return Math.max(0, diff);
}

export function addMonthsToDate(months, baseDate = new Date()) {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), 1);
  d.setMonth(d.getMonth() + Math.max(0, Math.round(months)));
  return d;
}

export function formatPayoffDate(months, locale = 'en', baseDate = new Date()) {
  const date = addMonthsToDate(months, baseDate);
  return new Intl.DateTimeFormat(`${locale}-IN`, { month: 'short', year: 'numeric' }).format(date);
}

export function getLoanRemainingTenureMonths(rawLoan, referenceDate = new Date()) {
  const loan = normalizeLoan(rawLoan);
  const elapsed = elapsedMonthsSince(loan.startDate, referenceDate);
  return Math.max(1, loan.tenureMonths - elapsed);
}

export function simulateAmortization(rawLoan, { extraMonthly = 0, initialLumpSum = 0, fixedMonths = null, referenceDate = new Date() } = {}) {
  const loan = normalizeLoan(rawLoan);
  const startYear = referenceDate.getFullYear();
  const startMonth = referenceDate.getMonth();
  const extra = Math.max(0, Number(extraMonthly) || 0);
  const lump = Math.max(0, Number(initialLumpSum) || 0);

  let balance = Math.max(0, loan.outstandingBalance - lump);
  const startBalance = balance;
  const r = effectiveMonthlyRate(loan.annualRate, loan.compounding);

  if (startBalance <= 0) {
    return {
      months: 0,
      totalInterest: 0,
      totalPrincipalPaid: 0,
      monthlyPayment: 0,
      schedule: [],
      neverPaysOff: false,
      payoffDate: formatPayoffDate(0, 'en', referenceDate),
      effectiveApr: 0
    };
  }

  let totalInterest = 0;
  let totalPrincipalPaid = lump > 0 ? Math.min(loan.outstandingBalance, lump) : 0;
  let neverPaysOff = false;
  let months = 0;
  const yearlyMap = new Map();

  function recordYear(monthIndex, principalPart, interestPart, closingBalance) {
    const d = new Date(startYear, startMonth + monthIndex, 1);
    const calYear = d.getFullYear();
    const row = yearlyMap.get(calYear) || { year: calYear, principalPaid: 0, interestPaid: 0, closingBalance };
    row.principalPaid += principalPart;
    row.interestPaid += interestPart;
    row.closingBalance = closingBalance;
    yearlyMap.set(calYear, row);
  }

  if (loan.loanType === 'interest_only') {
    const remainingMonths = Math.max(1, fixedMonths || getLoanRemainingTenureMonths(loan, referenceDate));
    for (let m = 1; m <= remainingMonths && balance > 0.01; m += 1) {
      months = m;
      const interest = balance * r;
      let principalPaid = Math.min(balance, extra);
      if (m === remainingMonths && balance - principalPaid > 0.01) {
        // Bullet principal repayment at maturity
        principalPaid = balance;
      }
      balance = Math.max(0, balance - principalPaid);
      totalInterest += interest;
      totalPrincipalPaid += principalPaid;
      recordYear(m - 1, principalPaid, interest, balance);
    }
    const ongoingPayment = Math.round(startBalance * r) + extra;
    return {
      months,
      totalInterest: Math.round(totalInterest),
      totalPrincipalPaid: Math.round(totalPrincipalPaid),
      monthlyPayment: Math.round(ongoingPayment),
      schedule: Array.from(yearlyMap.values()).map(row => ({
        year: row.year,
        principalPaid: Math.round(row.principalPaid),
        interestPaid: Math.round(row.interestPaid),
        closingBalance: Math.round(row.closingBalance)
      })),
      neverPaysOff: false,
      effectiveApr: loan.annualRate
    };
  }

  if (loan.loanType === 'flat') {
    const baseP = loan.originalPrincipal > 0 ? loan.originalPrincipal : loan.outstandingBalance;
    const totalFlatInterest = calculateFlatTotalInterest(baseP, loan.annualRate, loan.tenureMonths);
    const monthlyFlatInterest = totalFlatInterest / loan.tenureMonths;
    const basePrincipalPortion = Math.max(1, (loan.monthlyEmi || (baseP + totalFlatInterest) / loan.tenureMonths) - monthlyFlatInterest);
    const monthlyTotalOutflow = basePrincipalPortion + monthlyFlatInterest + extra;
    const effectiveApr = estimateEffectiveAprFromFlat(baseP, loan.monthlyEmi || (baseP + totalFlatInterest) / loan.tenureMonths, loan.tenureMonths);

    for (let m = 1; m <= MAX_MONTHS && balance > 0.01; m += 1) {
      months = m;
      const interest = monthlyFlatInterest;
      const principalPaid = Math.min(balance, basePrincipalPortion + extra);
      if (principalPaid <= 0.0001) {
        neverPaysOff = true;
        break;
      }
      balance = Math.max(0, balance - principalPaid);
      totalInterest += interest;
      totalPrincipalPaid += principalPaid;
      recordYear(m - 1, principalPaid, interest, balance);
    }
    return {
      months,
      totalInterest: Math.round(totalInterest),
      totalPrincipalPaid: Math.round(totalPrincipalPaid),
      monthlyPayment: Math.round(monthlyTotalOutflow),
      schedule: Array.from(yearlyMap.values()).map(row => ({
        year: row.year,
        principalPaid: Math.round(row.principalPaid),
        interestPaid: Math.round(row.interestPaid),
        closingBalance: Math.round(row.closingBalance)
      })),
      neverPaysOff,
      effectiveApr
    };
  }

  // Standard Reducing Balance
  let basePayment = fixedMonths
    ? calculateStandardEmi(balance, loan.annualRate, fixedMonths, loan.compounding)
    : (loan.monthlyEmi > 0 ? loan.monthlyEmi : calculateStandardEmi(balance, loan.annualRate, loan.tenureMonths, loan.compounding));
  const totalPayment = basePayment + extra;

  for (let m = 1; m <= MAX_MONTHS && balance > 0.01; m += 1) {
    const interest = balance * r;
    if (totalPayment <= interest + 0.001) {
      neverPaysOff = true;
      months = MAX_MONTHS;
      recordYear(m - 1, 0, interest, balance);
      totalInterest += interest;
      break;
    }
    months = m;
    const principalPaid = Math.min(balance, totalPayment - interest);
    balance = Math.max(0, balance - principalPaid);
    totalInterest += interest;
    totalPrincipalPaid += principalPaid;
    recordYear(m - 1, principalPaid, interest, balance);
    if (fixedMonths && m >= fixedMonths && balance > 0.01) {
      // Absorb rounding residual on final scheduled payment
      totalPrincipalPaid += balance;
      const lastRow = yearlyMap.get(new Date(startYear, startMonth + m - 1, 1).getFullYear());
      if (lastRow) {
        lastRow.principalPaid += balance;
        lastRow.closingBalance = 0;
      }
      balance = 0;
      break;
    }
  }

  return {
    months,
    totalInterest: Math.round(totalInterest),
    totalPrincipalPaid: Math.round(totalPrincipalPaid),
    monthlyPayment: Math.round(totalPayment),
    schedule: Array.from(yearlyMap.values()).map(row => ({
      year: row.year,
      principalPaid: Math.round(row.principalPaid),
      interestPaid: Math.round(row.interestPaid),
      closingBalance: Math.round(row.closingBalance)
    })),
    neverPaysOff,
    effectiveApr: Math.round(((Math.pow(1 + r, 12) - 1) * 100) * 100) / 100
  };
}

export function simulatePrepayment(rawLoan, { extraMonthly = 0, mode = 'tenure', referenceDate = new Date() } = {}) {
  const loan = normalizeLoan(rawLoan);
  const extra = Math.max(0, Number(extraMonthly) || 0);
  const baseline = simulateAmortization(loan, { extraMonthly: 0, referenceDate });

  if (extra <= 0 || baseline.months === 0) {
    return {
      mode,
      extraMonthly: extra,
      baseline,
      simulated: baseline,
      monthsSaved: 0,
      interestSaved: 0,
      newMonthlyEmi: baseline.monthlyPayment,
      emiReduction: 0,
      lumpSumEquivalent: 0
    };
  }

  if (mode === 'reduce_emi' && loan.loanType === 'reducing' && !baseline.neverPaysOff) {
    // Banker recast simulation: apply 12 months' extra as an immediate part-prepayment
    // and recalculate the mandatory EMI over the remaining original tenure.
    const lumpSumEquivalent = Math.min(loan.outstandingBalance, extra * 12);
    const simulated = simulateAmortization(loan, {
      extraMonthly: 0,
      initialLumpSum: lumpSumEquivalent,
      fixedMonths: baseline.months,
      referenceDate
    });
    const newMonthlyEmi = Math.round(
      calculateStandardEmi(
        Math.max(0, loan.outstandingBalance - lumpSumEquivalent),
        loan.annualRate,
        baseline.months,
        loan.compounding
      )
    );
    return {
      mode: 'reduce_emi',
      extraMonthly: extra,
      baseline,
      simulated,
      monthsSaved: Math.max(0, baseline.months - simulated.months),
      interestSaved: Math.max(0, baseline.totalInterest - simulated.totalInterest),
      newMonthlyEmi,
      emiReduction: Math.max(0, baseline.monthlyPayment - newMonthlyEmi),
      lumpSumEquivalent: Math.round(lumpSumEquivalent)
    };
  }

  // Reduce Tenure (works across reducing, interest_only, and flat)
  const simulated = simulateAmortization(loan, { extraMonthly: extra, referenceDate });
  return {
    mode: 'tenure',
    extraMonthly: extra,
    baseline,
    simulated,
    monthsSaved: baseline.neverPaysOff ? 0 : Math.max(0, baseline.months - simulated.months),
    interestSaved: baseline.neverPaysOff ? 0 : Math.max(0, baseline.totalInterest - simulated.totalInterest),
    newMonthlyEmi: simulated.monthlyPayment,
    emiReduction: 0,
    lumpSumEquivalent: 0
  };
}

export function calculateFoir(totalMonthlyEmi, totalMonthlyInflow) {
  const emi = Math.max(0, Number(totalMonthlyEmi) || 0);
  const inflow = Math.max(0, Number(totalMonthlyInflow) || 0);
  if (inflow <= 0) {
    return { percent: emi > 0 ? 100 : 0, status: emi > 0 ? 'high' : 'healthy', valid: emi === 0 };
  }
  const percent = (emi / inflow) * 100;
  const rounded = Math.round(percent * 10) / 10;
  const status = rounded < 35 ? 'healthy' : rounded <= 50 ? 'moderate' : 'high';
  return { percent: rounded, status, valid: true };
}

export function applyOneEmiPayment(rawLoan) {
  const loan = normalizeLoan(rawLoan);
  const r = effectiveMonthlyRate(loan.annualRate, loan.compounding);
  let interestPortion = 0;
  let principalPortion = 0;

  if (loan.loanType === 'interest_only') {
    interestPortion = loan.outstandingBalance * r;
    principalPortion = Math.max(0, loan.monthlyEmi - interestPortion);
  } else if (loan.loanType === 'flat') {
    const baseP = loan.originalPrincipal > 0 ? loan.originalPrincipal : loan.outstandingBalance;
    const monthlyFlatInterest = calculateFlatTotalInterest(baseP, loan.annualRate, loan.tenureMonths) / loan.tenureMonths;
    interestPortion = monthlyFlatInterest;
    principalPortion = Math.max(0, loan.monthlyEmi - monthlyFlatInterest);
  } else {
    interestPortion = loan.outstandingBalance * r;
    principalPortion = Math.max(0, loan.monthlyEmi - interestPortion);
  }

  principalPortion = Math.min(loan.outstandingBalance, Math.max(0, principalPortion));
  const nextBalance = Math.max(0, Math.round(loan.outstandingBalance - principalPortion));
  return {
    outstandingBalance: nextBalance,
    amountPaid: Math.max(0, Math.round(loan.originalPrincipal - nextBalance)),
    principalPaid: Math.round(principalPortion),
    interestPaid: Math.round(interestPortion)
  };
}

/* Sprint 2: Month helpers, Property & Vehicle Valuation, Insurance Reserve & Unified Ledger */

export function getMonthKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(d.getTime())) {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function getPreviousMonthKey(monthKey = getMonthKey()) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) return getMonthKey();
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  d.setMonth(d.getMonth() - 1);
  return getMonthKey(d);
}

export function formatMonthLabel(monthKey = getMonthKey(), locale = 'en') {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthKey || ''));
  if (!match) return String(monthKey || '');
  const d = new Date(Number(match[1]), Number(match[2]) - 1, 1);
  return new Intl.DateTimeFormat(`${locale}-IN`, { month: 'long', year: 'numeric' }).format(d);
}

export function getRenewalStatus(dateStr = '', referenceDate = new Date()) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || '').trim());
  if (!match) return { days: null, status: 'none' };
  const due = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  const today = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate());
  const days = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (days < 0) return { days, status: 'overdue' };
  if (days === 0) return { days: 0, status: 'today' };
  if (days <= 30) return { days, status: 'soon' };
  return { days, status: 'upcoming' };
}

function hasManualOverrideValue(raw) {
  if (raw === null || raw === undefined || raw === '') return false;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0;
}

export function calculatePropertyValuation(asset = {}, referenceYear = new Date().getFullYear(), linkedLoan = null) {
  const purchasePrice = Math.max(0, Number(asset.purchasePrice) || 0);
  const parsedYear = Math.round(Number(asset.purchaseYear) || 0);
  const purchaseYear = parsedYear >= 1900 && parsedYear <= referenceYear + 1 ? parsedYear : referenceYear;
  const yearsOwned = Math.max(0, referenceYear - purchaseYear);
  const rawRate = Number(asset.appreciationRate);
  const appreciationRate = Number.isFinite(rawRate) ? Math.max(-50, Math.min(50, rawRate)) : 7;

  const estimatedValue = purchasePrice > 0
    ? Math.round(purchasePrice * Math.pow(1 + appreciationRate / 100, yearsOwned))
    : Math.max(0, Math.round(Number(asset.value) || 0));

  const hasManualOverride = hasManualOverrideValue(asset.manualValueOverride);
  const currentValue = hasManualOverride ? Math.round(Number(asset.manualValueOverride)) : estimatedValue;
  const appreciationAmount = purchasePrice > 0 ? Math.round(currentValue - purchasePrice) : 0;
  const appreciationPercent = purchasePrice > 0
    ? Math.round(((currentValue - purchasePrice) / purchasePrice) * 1000) / 10
    : 0;

  const linkedLoanBalance = linkedLoan ? normalizeLoan(linkedLoan).outstandingBalance : 0;
  const netEquity = Math.round(currentValue - linkedLoanBalance);
  const isLoanFree = !linkedLoan || linkedLoanBalance <= 0;

  return {
    purchasePrice,
    purchaseYear,
    yearsOwned,
    appreciationRate,
    estimatedValue,
    hasManualOverride,
    currentValue,
    appreciationAmount,
    appreciationPercent,
    linkedLoanBalance,
    netEquity,
    isLoanFree
  };
}

export function calculateVehicleValuation(asset = {}, referenceYear = new Date().getFullYear()) {
  const purchasePrice = Math.max(0, Number(asset.purchasePrice) || 0);
  const parsedYear = Math.round(Number(asset.purchaseYear) || 0);
  const purchaseYear = parsedYear >= 1900 && parsedYear <= referenceYear + 1 ? parsedYear : referenceYear;
  const yearsOwned = Math.max(0, referenceYear - purchaseYear);

  let estimatedValue = Math.max(0, Math.round(Number(asset.value) || 0));
  if (purchasePrice > 0) {
    if (yearsOwned === 0) {
      estimatedValue = Math.round(purchasePrice);
    } else {
      // Realistic Indian vehicle resale curve: 18% Year 1, 10% each subsequent year, floor 15%
      const raw = purchasePrice * 0.82 * Math.pow(0.90, Math.max(0, yearsOwned - 1));
      estimatedValue = Math.round(Math.max(purchasePrice * 0.15, raw));
    }
  }

  const hasManualOverride = hasManualOverrideValue(asset.manualValueOverride);
  const currentValue = hasManualOverride ? Math.round(Number(asset.manualValueOverride)) : estimatedValue;
  const depreciationAmount = purchasePrice > 0 ? Math.round(currentValue - purchasePrice) : 0;
  const depreciationPercent = purchasePrice > 0
    ? Math.round(((currentValue - purchasePrice) / purchasePrice) * 1000) / 10
    : 0;

  return {
    purchasePrice,
    purchaseYear,
    yearsOwned,
    estimatedValue,
    hasManualOverride,
    currentValue,
    depreciationAmount,
    depreciationPercent,
    floorValue: Math.round(purchasePrice * 0.15)
  };
}

export function getAssetCurrentValue(asset = {}, loans = [], referenceYear = new Date().getFullYear()) {
  if (asset.assetType === 'real_estate') {
    const linkedLoan = asset.linkedLoanId
      ? (loans || []).find(l => String(l.id) === String(asset.linkedLoanId)) || null
      : null;
    return calculatePropertyValuation(asset, referenceYear, linkedLoan).currentValue;
  }
  if (asset.assetType === 'vehicle') {
    return calculateVehicleValuation(asset, referenceYear).currentValue;
  }
  return Math.max(0, Math.round(Number(asset.value) || 0));
}

export function calculateInsuranceMonthlyReserve(policy = {}) {
  const premium = Math.max(0, Number(policy.premiumAmount) || 0);
  const cycle = String(policy.billingCycle || 'annual').toLowerCase();
  if (cycle === 'monthly') return Math.round(premium);
  if (cycle === 'quarterly') return Math.round(premium / 3);
  return Math.round(premium / 12);
}

export function summarizeMonthLedger({
  monthKey = getMonthKey(),
  incomes = [],
  loans = [],
  buckets = [],
  insurances = [],
  transactions = [],
  netWorth = 0
} = {}) {
  const monthlyInflow = incomes.reduce((sum, inc) => {
    if (inc?.type === 'rental') return sum + (Number(inc.baseRent) || 0) + (Number(inc.tenantLightBill) || 0);
    return sum + (Number(inc?.monthlyAmount) || 0);
  }, 0);

  const scheduledEmisTotal = loans.reduce((sum, l) => sum + (Number(normalizeLoan(l).monthlyEmi) || 0), 0);
  const fixedBillsBudget = buckets.reduce((sum, b) => sum + (Number(b?.amount) || 0), 0);
  const monthlyInsuranceReserve = insurances.reduce((sum, p) => sum + calculateInsuranceMonthlyReserve(p), 0);

  const monthTxs = (transactions || []).filter(tx => tx && tx.monthKey === monthKey);
  const emiTxs = monthTxs.filter(tx => tx.kind === 'emi');
  const billTxs = monthTxs.filter(tx => tx.kind === 'bill');
  const insuranceTxs = monthTxs.filter(tx => tx.kind === 'insurance');
  const expenseTxs = monthTxs.filter(tx => tx.kind === 'expense');

  const paidEmisTotal = emiTxs.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const paidBillsTotal = billTxs.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const paidInsurancesTotal = insuranceTxs.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);
  const dailyExpensesTotal = expenseTxs.reduce((sum, tx) => sum + (Number(tx.amount) || 0), 0);

  const paidBillIds = new Set(billTxs.map(tx => String(tx.linkedId)));
  const paidInsuranceIds = new Set(insuranceTxs.map(tx => String(tx.linkedId)));
  const paidEmiIds = new Set(emiTxs.map(tx => String(tx.linkedId)));

  const categoryTotalsMap = new Map();
  expenseTxs.forEach(tx => {
    const key = tx.categoryId !== null && tx.categoryId !== undefined && tx.categoryId !== '' ? String(tx.categoryId) : 'uncategorized';
    categoryTotalsMap.set(key, (categoryTotalsMap.get(key) || 0) + (Number(tx.amount) || 0));
  });

  const actualOutflow = paidEmisTotal + paidBillsTotal + paidInsurancesTotal + dailyExpensesTotal;
  const plannedOutflow = scheduledEmisTotal + fixedBillsBudget + monthlyInsuranceReserve;
  const netSaved = monthlyInflow - actualOutflow;
  const savingsRate = monthlyInflow > 0 ? Math.round(((netSaved / monthlyInflow) * 100) * 10) / 10 : 0;

  return {
    monthKey,
    monthlyInflow: Math.round(monthlyInflow),
    scheduledEmisTotal: Math.round(scheduledEmisTotal),
    fixedBillsBudget: Math.round(fixedBillsBudget),
    monthlyInsuranceReserve: Math.round(monthlyInsuranceReserve),
    plannedOutflow: Math.round(plannedOutflow),
    paidEmisTotal: Math.round(paidEmisTotal),
    paidBillsTotal: Math.round(paidBillsTotal),
    paidInsurancesTotal: Math.round(paidInsurancesTotal),
    dailyExpensesTotal: Math.round(dailyExpensesTotal),
    actualOutflow: Math.round(actualOutflow),
    netSaved: Math.round(netSaved),
    savingsRate,
    netWorth: Math.round(netWorth),
    paidBillIds,
    paidInsuranceIds,
    paidEmiIds,
    categoryTotals: Object.fromEntries(categoryTotalsMap.entries()),
    counts: {
      emis: emiTxs.length,
      bills: billTxs.length,
      insurances: insuranceTxs.length,
      expenses: expenseTxs.length,
      total: monthTxs.length
    }
  };
}

export function archiveMonthRecord(existingHistory = [], summary, buckets = [], { clearExpenses = false, transactions = [], nowIso = new Date().toISOString() } = {}) {
  const bucketLookup = new Map((buckets || []).map(b => [String(b.id), b.name || '']));
  const categories = Object.entries(summary.categoryTotals || {}).map(([catId, amount]) => ({
    categoryId: catId,
    label: catId === 'uncategorized' ? 'Other' : (bucketLookup.get(catId) || 'Other'),
    amount: Math.round(Number(amount) || 0)
  })).sort((a, b) => b.amount - a.amount);

  const entry = {
    id: `hist_${summary.monthKey}`,
    monthKey: summary.monthKey,
    month: formatMonthLabel(summary.monthKey, 'en'),
    income: summary.monthlyInflow,
    emisPaid: summary.paidEmisTotal,
    billsPaid: summary.paidBillsTotal,
    insurancesPaid: summary.paidInsurancesTotal,
    dailyExpenses: summary.dailyExpensesTotal,
    totalOutflow: summary.actualOutflow,
    netSaved: summary.netSaved,
    netWorth: summary.netWorth,
    categories,
    archivedAt: nowIso,
    sharedWith: { private: false, groups: ['grp_family'], members: [] }
  };

  const nextHistory = [
    entry,
    ...(existingHistory || []).filter(item => item.monthKey !== summary.monthKey && String(item.id) !== String(entry.id))
  ];

  const nextTransactions = clearExpenses
    ? (transactions || []).filter(tx => !(tx.monthKey === summary.monthKey && tx.kind === 'expense'))
    : [...(transactions || [])];

  return { entry, history: nextHistory, transactions: nextTransactions };
}

export function shouldShowMonthCloseReminder({
  referenceDate = new Date(),
  monthlyHistory = [],
  transactions = [],
  dismissedMonth = ''
} = {}) {
  const day = referenceDate.getDate();
  if (day < 1 || day > 5) return { show: false, monthKey: '' };
  const prevMonthKey = getPreviousMonthKey(getMonthKey(referenceDate));
  if (dismissedMonth === prevMonthKey) return { show: false, monthKey: prevMonthKey };
  const alreadyArchived = (monthlyHistory || []).some(h => h.monthKey === prevMonthKey);
  if (alreadyArchived) return { show: false, monthKey: prevMonthKey };
  const hasPrevData = (transactions || []).some(tx => tx.monthKey === prevMonthKey);
  return { show: hasPrevData, monthKey: prevMonthKey };
}

/* Reminders, Scheduling, Manual Payment Logging & .ics Export */

export function isLendingIncome(income) {
  return Boolean(income && (income.type === 'lending' || (Number(income.principal) || 0) > 0));
}

export function getShortLoanPaidTotal(item) {
  const history = Array.isArray(item?.paymentHistory) ? item.paymentHistory : [];
  return history.reduce((sum, entry) => sum + Math.max(0, Math.round(Number(entry?.amount) || 0)), 0);
}

export function getShortLoanRemaining(item) {
  const total = Math.max(0, Math.round(Number(item?.amount) || 0));
  const paid = getShortLoanPaidTotal(item);
  if (item?.settledAt && paid === 0) return 0;
  return Math.max(0, total - paid);
}

export function applyCustomLoanPayment(rawLoan, amountPaidInput) {
  const loan = normalizeLoan(rawLoan);
  const amount = Math.max(0, Math.round(Number(amountPaidInput) || 0));
  const r = effectiveMonthlyRate(loan.annualRate, loan.compounding);
  let interestPortion = 0;

  if (loan.loanType === 'flat') {
    const baseP = loan.originalPrincipal > 0 ? loan.originalPrincipal : loan.outstandingBalance;
    interestPortion = loan.tenureMonths > 0
      ? calculateFlatTotalInterest(baseP, loan.annualRate, loan.tenureMonths) / loan.tenureMonths
      : 0;
  } else {
    interestPortion = loan.outstandingBalance * r;
  }

  const appliedInterest = Math.min(amount, Math.max(0, interestPortion));
  const principalPortion = Math.min(loan.outstandingBalance, Math.max(0, amount - appliedInterest));
  const nextBalance = Math.max(0, Math.round(loan.outstandingBalance - principalPortion));
  return {
    amount,
    outstandingBalance: nextBalance,
    amountPaid: Math.max(0, Math.round(loan.originalPrincipal - nextBalance)),
    principalPaid: Math.round(principalPortion),
    interestPaid: Math.round(appliedInterest)
  };
}

export function clampDayToMonth(year, monthIndex, day) {
  const maxDay = new Date(year, monthIndex + 1, 0).getDate();
  const safeDay = Math.round(Number(day) || 1);
  return Math.max(1, Math.min(maxDay, safeDay));
}

export function parseTimeParts(timeStr = '10:00') {
  const match = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(String(timeStr || '').trim());
  if (!match) return { hours: 10, minutes: 0 };
  return { hours: Number(match[1]), minutes: Number(match[2]) };
}

export function formatLocalDateInput(date = new Date()) {
  const d = date instanceof Date ? date : parseLocalDateTime(date) || new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function formatLocalTimeInput(date = new Date()) {
  const d = date instanceof Date ? date : parseLocalDateTime(date) || new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function formatLocalDateTimeValue(date = new Date()) {
  return `${formatLocalDateInput(date)}T${formatLocalTimeInput(date)}`;
}

export function parseLocalDateTime(value) {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const raw = String(value).trim();
  const localMatch = /^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?$/.exec(raw);
  if (localMatch) {
    const d = new Date(
      Number(localMatch[1]),
      Number(localMatch[2]) - 1,
      Number(localMatch[3]),
      Number(localMatch[4] || 0),
      Number(localMatch[5] || 0),
      Number(localMatch[6] || 0)
    );
    return Number.isNaN(d.getTime()) ? null : d;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatDateTimeDisplay(value, locale = 'en') {
  const d = parseLocalDateTime(value);
  if (!d) return String(value || '');
  try {
    return new Intl.DateTimeFormat(`${locale}-IN`, {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    }).format(d);
  } catch {
    return `${formatLocalDateInput(d)} ${formatLocalTimeInput(d)}`;
  }
}

export function formatShortDateDisplay(value, locale = 'en') {
  const d = parseLocalDateTime(value);
  if (!d) return String(value || '');
  try {
    return new Intl.DateTimeFormat(`${locale}-IN`, {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    }).format(d);
  } catch {
    return formatLocalDateInput(d);
  }
}

export function getScheduledDateTimeForCycle(schedule, referenceDate = new Date()) {
  if (!schedule || !schedule.enabled) return null;
  const { hours, minutes } = parseTimeParts(schedule.time);
  if (schedule.repeat === 'monthly') {
    const year = referenceDate.getFullYear();
    const month = referenceDate.getMonth();
    const day = clampDayToMonth(year, month, schedule.dayOfMonth || referenceDate.getDate());
    return new Date(year, month, day, hours, minutes, 0, 0);
  }
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(schedule.date || '').trim());
  if (!match) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hours, minutes, 0, 0);
}

function isSameLocalDay(a, b) {
  return Boolean(a && b && a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate());
}

export function isPaymentSettlingCycle(paymentHistory = [], schedule, scheduledDate, referenceDate = new Date()) {
  if (!Array.isArray(paymentHistory) || !paymentHistory.length || !scheduledDate) return false;
  if (schedule?.repeat === 'monthly') {
    const currentMk = getMonthKey(referenceDate);
    return paymentHistory.some(entry => {
      const paidDate = parseLocalDateTime(entry?.paidAt);
      return paidDate && getMonthKey(paidDate) === currentMk;
    });
  }
  const schedDayKey = formatLocalDateInput(scheduledDate);
  return paymentHistory.some(entry => {
    const paidDate = parseLocalDateTime(entry?.paidAt);
    return paidDate && formatLocalDateInput(paidDate) >= schedDayKey;
  });
}

export function getReminderStatus(collection, item, referenceDate = new Date()) {
  const schedule = item?.reminderSchedule;
  if (collection === 'shortLoans' && item?.settledAt) {
    return { status: 'settled', nextDate: null, scheduledDate: null, cycleKey: '' };
  }
  if (collection === 'loans') {
    const orig = Number(item?.originalPrincipal ?? item?.totalNeeded) || 0;
    const bal = Number(item?.outstandingBalance) || 0;
    if (orig > 0 && bal <= 0) {
      return { status: 'settled', nextDate: null, scheduledDate: null, cycleKey: '' };
    }
  }
  if (!schedule || !schedule.enabled) {
    return { status: 'off', nextDate: null, scheduledDate: null, cycleKey: '' };
  }

  const scheduledDate = getScheduledDateTimeForCycle(schedule, referenceDate);
  if (!scheduledDate) {
    return { status: 'off', nextDate: null, scheduledDate: null, cycleKey: '' };
  }

  const settled = isPaymentSettlingCycle(item?.paymentHistory || [], schedule, scheduledDate, referenceDate);
  const cycleKey = `${collection}:${item.id}:${schedule.repeat}:${formatLocalDateInput(scheduledDate)}`;

  if (settled) {
    if (schedule.repeat === 'monthly') {
      const nextMonthRef = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1);
      const nextDate = getScheduledDateTimeForCycle(schedule, nextMonthRef);
      return { status: 'scheduled', nextDate, scheduledDate: nextDate, cycleKey };
    }
    return { status: 'settled', nextDate: null, scheduledDate, cycleKey };
  }

  if (referenceDate.getTime() >= scheduledDate.getTime()) {
    const isToday = isSameLocalDay(scheduledDate, referenceDate);
    return {
      status: isToday ? 'due_today' : 'overdue',
      nextDate: scheduledDate,
      scheduledDate,
      cycleKey
    };
  }

  return { status: 'scheduled', nextDate: scheduledDate, scheduledDate, cycleKey };
}

export function getRecordPendingAmount(collection, item) {
  if (!item) return 0;
  if (collection === 'loans') {
    const norm = normalizeLoan(item);
    return Math.max(0, Math.round(norm.monthlyEmi || norm.outstandingBalance || 0));
  }
  if (collection === 'shortLoans') {
    return getShortLoanRemaining(item);
  }
  if (collection === 'incomes') {
    const monthly = Math.max(0, Math.round(Number(item.monthlyAmount) || 0));
    return monthly > 0 ? monthly : Math.max(0, Math.round(Number(item.principal) || 0));
  }
  return 0;
}

export function getDueReminders(stateObj, viewerFilterFn = () => true, referenceDate = new Date()) {
  const results = [];
  const pushIfDue = (collection, item) => {
    if (!item || !viewerFilterFn(item)) return;
    const info = getReminderStatus(collection, item, referenceDate);
    if (info.status === 'due_today' || info.status === 'overdue') {
      results.push({
        collection,
        id: item.id,
        item,
        status: info.status,
        scheduledDate: info.scheduledDate,
        cycleKey: info.cycleKey,
        amount: getRecordPendingAmount(collection, item)
      });
    }
  };

  (stateObj?.incomes || []).filter(isLendingIncome).forEach(item => pushIfDue('incomes', item));
  (stateObj?.shortLoans || []).forEach(item => pushIfDue('shortLoans', item));
  (stateObj?.loans || []).forEach(item => pushIfDue('loans', item));

  results.sort((a, b) => {
    const rank = s => (s === 'overdue' ? 0 : 1);
    const diff = rank(a.status) - rank(b.status);
    if (diff !== 0) return diff;
    return (a.scheduledDate?.getTime() || 0) - (b.scheduledDate?.getTime() || 0);
  });
  return results;
}

export function normalizePhoneDigits(raw = '', { defaultIndiaPrefix = false } = {}) {
  const digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (defaultIndiaPrefix && digits.length === 10) return `91${digits}`;
  return digits;
}

export function buildWhatsAppUrl(phone, message) {
  const digits = normalizePhoneDigits(phone, { defaultIndiaPrefix: true });
  const encoded = encodeURIComponent(String(message || ''));
  return digits ? `https://wa.me/${digits}?text=${encoded}` : `https://wa.me/?text=${encoded}`;
}

export function buildSmsUrl(phone, message) {
  const digits = normalizePhoneDigits(phone, { defaultIndiaPrefix: false });
  const encoded = encodeURIComponent(String(message || ''));
  return digits ? `sms:${digits}?body=${encoded}` : `sms:?body=${encoded}`;
}

function escapeIcsText(value = '') {
  return String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

function formatIcsLocalDateTime(date) {
  return `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}T${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}00`;
}

function formatIcsUtcStamp(date = new Date()) {
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, '0')}${String(date.getUTCDate()).padStart(2, '0')}T${String(date.getUTCHours()).padStart(2, '0')}${String(date.getUTCMinutes()).padStart(2, '0')}${String(date.getUTCSeconds()).padStart(2, '0')}Z`;
}

export function buildReminderIcs({ id = 'item', title = 'PriBudget Reminder', description = '', schedule = {}, referenceDate = new Date() } = {}) {
  const isMonthly = schedule.repeat === 'monthly';
  const { hours, minutes } = parseTimeParts(schedule.time);
  let start;
  if (isMonthly) {
    const targetDay = Math.max(1, Math.min(31, Math.round(Number(schedule.dayOfMonth) || referenceDate.getDate())));
    start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), clampDayToMonth(referenceDate.getFullYear(), referenceDate.getMonth(), targetDay), hours, minutes, 0, 0);
    if (start.getTime() < referenceDate.getTime()) {
      const nextMonth = new Date(referenceDate.getFullYear(), referenceDate.getMonth() + 1, 1);
      start = new Date(nextMonth.getFullYear(), nextMonth.getMonth(), clampDayToMonth(nextMonth.getFullYear(), nextMonth.getMonth(), targetDay), hours, minutes, 0, 0);
    }
  } else {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(schedule.date || '').trim());
    if (match) {
      start = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), hours, minutes, 0, 0);
    } else {
      start = new Date(referenceDate.getFullYear(), referenceDate.getMonth(), referenceDate.getDate(), hours, minutes, 0, 0);
    }
  }

  const end = new Date(start.getTime() + 15 * 60 * 1000);
  const safeId = String(id).replace(/[^a-zA-Z0-9_-]/g, '-');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//PriBudget//Payment Reminders//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:pribudget-reminder-${safeId}@pribudget.app`,
    `DTSTAMP:${formatIcsUtcStamp(referenceDate)}`,
    `DTSTART:${formatIcsLocalDateTime(start)}`,
    `DTEND:${formatIcsLocalDateTime(end)}`,
    `SUMMARY:${escapeIcsText(title)}`,
    `DESCRIPTION:${escapeIcsText(description)}`
  ];

  if (isMonthly) {
    const byDay = Math.max(1, Math.min(31, Math.round(Number(schedule.dayOfMonth) || start.getDate())));
    lines.push(`RRULE:FREQ=MONTHLY;BYMONTHDAY=${byDay}`);
  }

  lines.push(
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeIcsText(title)}`,
    'TRIGGER:PT0S',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR'
  );
  return `${lines.join('\r\n')}\r\n`;
}

export function sanitizeFilename(name = 'reminder') {
  const slug = String(name || 'reminder')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return slug || 'reminder';
}
