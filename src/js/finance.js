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
