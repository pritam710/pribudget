import { getTotals, itemDisplayName, loanRemaining, monthlyIncome } from './access.js';
import { calculateAutoEmi, calculateInsuranceMonthlyReserve, getAssetCurrentValue, normalizeLoan } from './finance.js';
import { state } from './state.js';

const GEMINI_KEY_STORAGE = 'pribudget_gemini_api_key_v1';
const GEMINI_MODEL_STORAGE = 'pribudget_gemini_model_v1';
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/interactions';

export const GEMINI_MODELS = [
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Fast, free-tier friendly)' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogen (General purpose)' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash (Complex reasoning)' }
];

export const DEFAULT_GEMINI_MODEL = 'gemini-3.5-flash-lite';

export function getGeminiApiKey() {
  try {
    return (localStorage.getItem(GEMINI_KEY_STORAGE) || '').trim();
  } catch {
    return '';
  }
}

export function saveGeminiApiKey(key) {
  const cleaned = String(key || '').trim();
  if (!cleaned) {
    clearGeminiApiKey();
    return;
  }
  localStorage.setItem(GEMINI_KEY_STORAGE, cleaned);
}

export function clearGeminiApiKey() {
  try {
    localStorage.removeItem(GEMINI_KEY_STORAGE);
  } catch {
    // Ignore storage errors.
  }
}

export function getGeminiModel() {
  try {
    const saved = (localStorage.getItem(GEMINI_MODEL_STORAGE) || '').trim();
    return GEMINI_MODELS.some(m => m.id === saved) ? saved : DEFAULT_GEMINI_MODEL;
  } catch {
    return DEFAULT_GEMINI_MODEL;
  }
}

export function saveGeminiModel(model) {
  const valid = GEMINI_MODELS.some(m => m.id === model) ? model : DEFAULT_GEMINI_MODEL;
  localStorage.setItem(GEMINI_MODEL_STORAGE, valid);
  return valid;
}

export function hasGeminiKey() {
  return Boolean(getGeminiApiKey());
}

function extractInteractionText(data) {
  if (typeof data?.output_text === 'string' && data.output_text.trim()) return data.output_text;
  const outputs = Array.isArray(data?.outputs) ? data.outputs : [];
  for (let i = outputs.length - 1; i >= 0; i -= 1) {
    const item = outputs[i];
    if (typeof item?.text === 'string' && item.text.trim()) return item.text;
    if (Array.isArray(item?.content)) {
      const part = item.content.find(c => typeof c?.text === 'string' && c.text.trim());
      if (part) return part.text;
    }
  }
  return '';
}

function safeParseJson(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    const fenced = /```(?:json)?\s*([\s\S]*?)```/i.exec(raw);
    if (fenced) {
      try { return JSON.parse(fenced[1].trim()); } catch { return null; }
    }
    const objStart = raw.indexOf('{');
    const objEnd = raw.lastIndexOf('}');
    if (objStart >= 0 && objEnd > objStart) {
      try { return JSON.parse(raw.slice(objStart, objEnd + 1)); } catch { return null; }
    }
    return null;
  }
}

async function callGeminiStructured({ apiKey, model, systemInstruction, input, schema }) {
  const key = (apiKey ?? getGeminiApiKey()).trim();
  if (!key) {
    const err = new Error('NO_API_KEY');
    err.code = 'NO_API_KEY';
    throw err;
  }
  const chosenModel = model || getGeminiModel();
  const response = await fetch(GEMINI_ENDPOINT, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': key
    },
    body: JSON.stringify({
      model: chosenModel,
      system_instruction: systemInstruction,
      input,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema
      }
    })
  });
  if (!response.ok) {
    let detail = `HTTP ${response.status}`;
    try {
      const errBody = await response.json();
      if (errBody?.error?.message) detail = errBody.error.message;
    } catch {
      // Keep HTTP status detail.
    }
    const err = new Error(detail);
    err.status = response.status;
    throw err;
  }
  const data = await response.json();
  const text = extractInteractionText(data);
  const parsed = safeParseJson(text);
  if (!parsed) {
    const err = new Error('INVALID_AI_JSON');
    err.code = 'INVALID_AI_JSON';
    throw err;
  }
  return parsed;
}

export async function testGeminiApiKey(apiKey, model = getGeminiModel()) {
  const started = performance.now();
  try {
    const parsed = await callGeminiStructured({
      apiKey,
      model,
      systemInstruction: 'Return JSON confirming connectivity.',
      input: 'Reply with {"status":"ok"}.',
      schema: {
        type: 'object',
        properties: { status: { type: 'string' } },
        required: ['status']
      }
    });
    const latencyMs = Math.round(performance.now() - started);
    if (parsed?.status) {
      return { ok: true, latencyMs, model };
    }
    return { ok: false, message: 'Unexpected response from Gemini.' };
  } catch (error) {
    return { ok: false, message: error?.message || 'Connection failed.' };
  }
}

export function buildLedgerSummaryContext() {
  const totals = getTotals(false);
  return {
    currency: 'INR',
    summary: {
      netWorth: Math.round(totals.netWorth),
      totalAssets: Math.round(totals.combinedAssets),
      totalDebt: Math.round(totals.totalDebt),
      monthlyInflow: Math.round(totals.monthlyInflow),
      monthlyEmi: Math.round(totals.monthlyEmi),
      householdBills: Math.round(totals.householdBills),
      fixedBills: Math.round(totals.fixedBills),
      dailyExpenses: Math.round(totals.smallTotal),
      netSaved: Math.round(totals.netSaved),
      foirPercent: totals.foir.valid ? totals.foir.percent : null,
      foirStatus: totals.foir.status,
      totalFutureInterest: Math.round(totals.totalFutureInterest)
    },
    loans: state.loans.map(raw => {
      const l = normalizeLoan(raw);
      return { id: String(l.id), title: itemDisplayName(l), lender: l.lender, loanType: l.loanType, outstandingBalance: l.outstandingBalance, annualRate: l.annualRate, monthlyEmi: l.monthlyEmi, tenureMonths: l.tenureMonths };
    }),
    incomes: state.incomes.map(i => ({ id: String(i.id), name: itemDisplayName(i), type: i.type, monthlyAmount: monthlyIncome(i) })),
    assets: state.properties.map(a => ({ id: String(a.id), name: itemDisplayName(a), assetType: a.assetType || 'real_estate', value: Number(a.value) || 0 })),
    bills: state.buckets.map(b => ({ id: String(b.id), name: itemDisplayName(b), amount: Number(b.amount) || 0 })),
    expenses: state.smallExpenses.slice(0, 15).map(e => ({ id: String(e.id), name: itemDisplayName(e), amount: Number(e.amount) || 0 }))
  };
}

const ACTION_SCHEMA = {
  type: 'object',
  properties: {
    action: {
      type: 'string',
      enum: [
        'add_loan',
        'edit_loan',
        'delete_loan',
        'add_income',
        'add_asset',
        'add_bill',
        'edit_bill',
        'add_expense',
        'log_emi',
        'log_part_payment',
        'answer_question'
      ]
    },
    summary: { type: 'string' },
    answer: { type: 'string' },
    targetId: { type: 'string' },
    matchName: { type: 'string' },
    fields: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        name: { type: 'string' },
        lender: { type: 'string' },
        loanType: { type: 'string', enum: ['reducing', 'interest_only', 'flat'] },
        compounding: { type: 'string', enum: ['monthly', 'quarterly', 'annually'] },
        originalPrincipal: { type: 'number' },
        outstandingBalance: { type: 'number' },
        annualRate: { type: 'number' },
        tenureMonths: { type: 'number' },
        monthlyEmi: { type: 'number' },
        amount: { type: 'number' },
        monthlyAmount: { type: 'number' },
        principal: { type: 'number' },
        baseRent: { type: 'number' },
        tenantLightBill: { type: 'number' },
        incomeType: { type: 'string', enum: ['direct', 'rental', 'lending'] },
        assetType: { type: 'string', enum: ['real_estate', 'fd_rd', 'equity', 'gold', 'cash_bank', 'other'] },
        value: { type: 'number' },
        note: { type: 'string' },
        notes: { type: 'string' },
        startDate: { type: 'string' },
        icon: { type: 'string' }
      }
    }
  },
  required: ['action', 'summary']
};

function parseIndianNumber(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
  const text = String(raw || '').trim().toLowerCase().replace(/[₹,\s]/g, '');
  const lakh = /^([\d.]+)(?:l|lac|lakh|lakhs)$/.exec(text);
  if (lakh) return Math.round(Number(lakh[1]) * 100000);
  const cr = /^([\d.]+)(?:cr|crore|crores)$/.exec(text);
  if (cr) return Math.round(Number(cr[1]) * 10000000);
  const k = /^([\d.]+)k$/.exec(text);
  if (k) return Math.round(Number(k[1]) * 1000);
  const num = Number(text);
  return Number.isFinite(num) ? num : NaN;
}

function findBestMatch(collection, queryText) {
  const needle = String(queryText || '').trim().toLowerCase();
  if (!needle) return null;
  const list = state[collection] || [];
  let exact = list.find(item => String(item.id) === needle || itemDisplayName(item).toLowerCase() === needle);
  if (exact) return exact;
  return list.find(item => {
    const label = itemDisplayName(item).toLowerCase();
    return label.includes(needle) || needle.includes(label);
  }) || null;
}

function offlineFormatInr(amount) {
  const n = Math.round(Number(amount) || 0);
  return `${n < 0 ? '−' : ''}₹${new Intl.NumberFormat('en-IN').format(Math.abs(n))}`;
}

export function parseOfflinePrompt(promptText) {
  const text = String(promptText || '').trim();
  const lower = text.toLowerCase();
  const totals = getTotals(false);

  // Q&A on current totals / ratios
  if (/^(what|how|show|tell|check|summary|total|my)\b/.test(lower) || /\b(foir|net worth|cashflow|debt|emi ratio|saved|savings|future interest)\b/.test(lower) && !/^(add|create|update|change|set|log|record|delete|remove)\b/.test(lower)) {
    const foirStr = totals.foir.valid ? `${totals.foir.percent.toFixed(1)}% (${totals.foir.status})` : 'No income recorded';
    return {
      source: 'offline',
      action: 'answer_question',
      summary: 'Portfolio summary',
      answer: `Net Worth: ${offlineFormatInr(totals.netWorth)} (Assets ${offlineFormatInr(totals.combinedAssets)} − Debt ${offlineFormatInr(totals.totalDebt)}). FOIR: ${foirStr}. Monthly Inflow: ${offlineFormatInr(totals.monthlyInflow)}, Monthly EMIs: ${offlineFormatInr(totals.monthlyEmi)}, Bills & Expenses: ${offlineFormatInr(totals.householdBills)}, Net Saved: ${offlineFormatInr(totals.netSaved)}.`
    };
  }

  // Delete loan
  const delLoanMatch = /(?:delete|remove)\s+(?:the\s+)?(.+?)(?:\s+loan|\s+emi)?$/i.exec(text);
  if (/^(delete|remove)\b/i.test(text) && delLoanMatch) {
    const candidateName = delLoanMatch[1].replace(/\b(the|my|loan|emi)\b/gi, '').trim();
    const matched = findBestMatch('loans', candidateName || delLoanMatch[1]);
    if (matched) {
      return {
        source: 'offline',
        action: 'delete_loan',
        summary: `Delete loan "${itemDisplayName(matched)}"`,
        targetId: String(matched.id),
        matchName: itemDisplayName(matched),
        fields: { title: itemDisplayName(matched), outstandingBalance: loanRemaining(matched) }
      };
    }
    return {
      source: 'offline',
      action: 'answer_question',
      summary: 'No matching loan found',
      answer: `Could not find a loan matching "${candidateName || delLoanMatch[1]}". Available loans: ${state.loans.map(l => itemDisplayName(l)).join(', ') || 'none'}.`
    };
  }

  // Reject negative amounts cleanly in offline mode
  if (/(?:^|\s|₹|rs\.?|inr)-\s*\d/i.test(text) && /\b(log|add|spent|spend|record|update|set|change|create|new)\b/i.test(text)) {
    return {
      source: 'offline',
      action: 'answer_question',
      summary: 'Invalid negative amount',
      answer: 'Amounts must be zero or positive. Please enter a positive amount like "Log ₹500 grocery expense".'
    };
  }

  // Update bill
  if (/(update|set|change)\b/i.test(text) && /\bbill\b/i.test(text)) {
    const amtMatch = /(?:to|as)\s*(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?(?:\s*(?:l|lac|lakh|lakhs|cr|crore|crores|k)\b)?)/i.exec(text);
    const amount = amtMatch ? Math.round(parseIndianNumber(amtMatch[1])) : NaN;
    const nameMatch = /(?:update|set|change)\s+(?:my\s+|the\s+)?(.+?)\s+bill/i.exec(text);
    const billQuery = nameMatch ? nameMatch[1].trim() : '';
    const existing = findBestMatch('buckets', billQuery);
    if (Number.isFinite(amount) && existing) {
      return {
        source: 'offline',
        action: 'edit_bill',
        summary: `Update "${itemDisplayName(existing)}" bill to ${offlineFormatInr(amount)}`,
        targetId: String(existing.id),
        matchName: itemDisplayName(existing),
        fields: { name: itemDisplayName(existing), amount }
      };
    }
  }

  // Add loan
  if (/\b(add|create|new)\b/i.test(text) && /\b(loan|emi|mortgage)\b/i.test(text)) {
    const amtMatch = /(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d+)?(?:\s*(?:l|lac|lakh|lakhs|cr|crore|crores|k)\b)?)|([\d,]+(?:\.\d+)?\s*(?:l|lac|lakh|lakhs|cr|crore|crores|k)\b)/i.exec(text);
    const principal = amtMatch ? Math.round(parseIndianNumber(amtMatch[1] || amtMatch[2])) : 0;
    const rateMatch = /([\d.]+)\s*%/i.exec(text);
    const annualRate = rateMatch ? Number(rateMatch[1]) : 9.0;
    const yearsMatch = /([\d.]+)\s*(?:yr|yrs|year|years)\b/i.exec(text);
    const monthsMatch = /(\d+)\s*(?:mo|mos|month|months)\b/i.exec(text);
    const tenureMonths = monthsMatch ? Number(monthsMatch[1]) : yearsMatch ? Math.round(Number(yearsMatch[1]) * 12) : 60;
    const lenderMatch = /\bfrom\s+([A-Za-z][A-Za-z0-9 &.-]{1,32}?)(?=\s+(?:at|for|@|with|interest|,|$))/i.exec(text);
    const lender = lenderMatch ? lenderMatch[1].trim() : '';
    const loanType = /\b(interest[- ]only|bullet)\b/i.test(text) ? 'interest_only' : /\bflat\b/i.test(text) ? 'flat' : 'reducing';
    let title = 'New Loan';
    if (/\bcar|auto|vehicle|bike\b/i.test(text)) title = lender ? `${lender} Car Loan` : 'Car Loan';
    else if (/\bhome|house|housing|mortgage\b/i.test(text)) title = lender ? `${lender} Home Loan` : 'Home Loan';
    else if (/\bpersonal\b/i.test(text)) title = lender ? `${lender} Personal Loan` : 'Personal Loan';
    else if (/\bgadget|laptop|phone\b/i.test(text)) title = 'Device EMI';
    else if (lender) title = `${lender} Loan`;
    const monthlyEmi = calculateAutoEmi({ loanType, originalPrincipal: principal, outstandingBalance: principal, annualRate, tenureMonths, compounding: 'monthly' });
    return {
      source: 'offline',
      action: 'add_loan',
      summary: `Add ${title} (${offlineFormatInr(principal)} @ ${annualRate}% for ${tenureMonths} mos)`,
      fields: {
        title,
        lender,
        loanType,
        compounding: 'monthly',
        originalPrincipal: principal,
        outstandingBalance: principal,
        annualRate,
        tenureMonths,
        monthlyEmi,
        startDate: new Date().toISOString().slice(0, 10),
        icon: /\bcar|auto|vehicle|bike\b/i.test(text) ? 'vehicle' : /\bhome|house\b/i.test(text) ? 'home' : 'bank'
      }
    };
  }

  // Log / add expense
  if (/\b(log|add|spent|spend|record)\b/i.test(text) && !/\b(loan|emi|asset|property|fd|gold|income|salary|rent)\b/i.test(text)) {
    const amtMatch = /(?:₹|rs\.?|inr)?\s*([\d,]+(?:\.\d+)?)/i.exec(text);
    const amount = amtMatch ? Math.round(parseIndianNumber(amtMatch[1])) : NaN;
    if (Number.isFinite(amount) && amount > 0) {
      const cleaned = text
        .replace(/₹/g, ' ')
        .replace(/\b(log|add|spent|spend|record|expense|on|for|rs\.?|inr|a|an|my)\b/gi, '')
        .replace(/[\d,]+(?:\.\d+)?/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const name = cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Daily expense';
      return {
        source: 'offline',
        action: 'add_expense',
        summary: `Log expense "${name}" for ${offlineFormatInr(amount)}`,
        fields: { name, amount }
      };
    }
  }

  return {
    source: 'offline',
    action: 'answer_question',
    summary: 'Add a free Gemini key for full natural language support',
    answer: 'Offline mode supports totals/FOIR questions and structured phrases like "Add a ₹6,00,000 car loan from SBI at 9.2% for 60 months", "Update electricity bill to ₹1,850", "Log ₹500 grocery expense", or "Delete the test loan". Add your free Gemini API key in Settings → AI Assistant for full natural language understanding.'
  };
}

export async function runAiAssistantPrompt(promptText) {
  const prompt = String(promptText || '').trim();
  if (!prompt) throw new Error('Empty prompt');

  if (!hasGeminiKey()) {
    return parseOfflinePrompt(prompt);
  }

  const context = buildLedgerSummaryContext();
  const systemInstruction = [
    'You are PriBudget AI, a precise personal-finance ledger assistant for an Indian household finance app (currency: INR ₹).',
    'Always return a single JSON object matching the required schema.',
    'If the user asks a question about their balances, net worth, FOIR, EMIs, bills, savings, or interest, set action to "answer_question" and provide a concise, accurate answer using the supplied ledger JSON.',
    'If the user asks to add, edit, delete, or log an entry, choose the matching mutation action and populate fields accurately (use existing item IDs/names from the ledger context when editing, deleting, logging EMI, or logging part-payments).',
    'Convert lakhs/crores cleanly to full numbers (e.g. "6 lakh" -> 600000). Never invent missing balances; default startDate to today when adding a loan.',
    `Today: ${new Date().toISOString().slice(0, 10)}.`,
    `Current ledger JSON: ${JSON.stringify(context)}`
  ].join('\n');

  const result = await callGeminiStructured({
    systemInstruction,
    input: prompt,
    schema: ACTION_SCHEMA
  });

  return { ...result, source: 'gemini' };
}

// --- Offline Smart Bank SMS & CSV Parser ---

const BANK_PATTERNS = [
  ['SBI', /\b(sbi|state bank)\b/i],
  ['HDFC', /\bhdfc\b/i],
  ['ICICI', /\bicici\b/i],
  ['Axis', /\baxis\b/i],
  ['Kotak', /\bkotak\b/i],
  ['PNB', /\bpnb|punjab national\b/i],
  ['Bank of Baroda', /\b(bob|bank of baroda)\b/i],
  ['Canara', /\bcanara\b/i],
  ['IndusInd', /\bindusind\b/i],
  ['IDFC First', /\bidfc\b/i],
  ['Federal', /\bfederal bank\b/i],
  ['Yes Bank', /\byes bank\b/i]
];

const MONTHS_MAP = {
  jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5,
  jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11
};

function parseFlexibleDate(text) {
  const s = String(text || '');
  // YYYY-MM-DD
  let m = /\b(\d{4})[-/](\d{1,2})[-/](\d{1,2})\b/.exec(s);
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`;
  // DD-MMM-YYYY or DD MMM YY
  m = /\b(\d{1,2})[-\s/](Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*[-\s/'.,]*(\d{2,4})\b/i.exec(s);
  if (m) {
    const year = m[3].length === 2 ? `20${m[3]}` : m[3];
    const mon = String(MONTHS_MAP[m[2].slice(0, 3).toLowerCase()] + 1).padStart(2, '0');
    return `${year}-${mon}-${m[1].padStart(2, '0')}`;
  }
  // DD-MM-YYYY or DD/MM/YY
  m = /\b(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})\b/.exec(s);
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    if (day >= 1 && day <= 31 && month >= 1 && month <= 12) {
      const year = m[3].length === 2 ? `20${m[3]}` : m[3];
      return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
    }
  }
  return new Date().toISOString().slice(0, 10);
}

function classifyTransaction(description, direction) {
  const lower = String(description || '').toLowerCase();
  if (direction === 'credit') {
    if (/\b(salary|payroll|rent|interest|dividend|bonus|refund|cashback|credit)\b/.test(lower)) {
      return { kind: 'income', target: 'income' };
    }
    return { kind: 'income', target: 'income' };
  }
  if (/\b(emi|auto[- ]?debit|nach|ecs|loan repayment|home loan|car loan|personal loan|bajaj finserv|hdfc ltd)\b/.test(lower)) {
    return { kind: 'emi', target: 'emi' };
  }
  if (/\b(electric|bescom|msedcl|tata power|adani electricity|power|gas|igl|mgl|indane|bharat gas|broadband|fiber|jio|airtel|vodafone|vi\b|water bill|insurance|lic|maintenance|society)\b/.test(lower)) {
    return { kind: 'bill', target: 'bill' };
  }
  return { kind: 'expense', target: 'expense' };
}

function detectBank(text) {
  for (const [bank, regex] of BANK_PATTERNS) {
    if (regex.test(text)) return bank;
  }
  return '';
}

function matchLoanOrBillId(target, text) {
  const lower = String(text || '').toLowerCase();
  if (target === 'emi' || target === 'part_payment') {
    const found = state.loans.find(l => {
      const n = normalizeLoan(l);
      const title = itemDisplayName(n).toLowerCase();
      const lender = (n.lender || '').toLowerCase();
      return (lender && lower.includes(lender)) || (title && title.split(/\s+/).some(w => w.length > 3 && lower.includes(w)));
    });
    return found ? String(found.id) : (state.loans[0] ? String(state.loans[0].id) : '');
  }
  if (target === 'bill') {
    const found = state.buckets.find(b => {
      const name = itemDisplayName(b).toLowerCase();
      return name.split(/[\s/]+/).some(w => w.length > 3 && lower.includes(w));
    });
    return found ? String(found.id) : '';
  }
  return '';
}

function extractMerchant(text, bank) {
  const patterns = [
    /\binfo[:\s]+([A-Za-z0-9][A-Za-z0-9 &._*/@-]{2,48}?)(?=\s*(?:\bon\b|\bref\b|\bavl\b|\bbal\b|\bvia\b|\bnot you\b|\.|$|,|\n))/gi,
    /\btowards\s+([A-Za-z0-9][A-Za-z0-9 &._*/@-]{2,44}?)(?=\s*(?:\bon\b|\bref\b|\bavl\b|\bbal\b|\bvia\b|\bupi[:\s]|\bnot you\b|;|\.|$|,|\n))/gi,
    /\bat\s+([A-Za-z0-9][A-Za-z0-9 &._*/@-]{2,44}?)(?=\s*(?:\bon\b|\bref\b|\bavl\b|\bbal\b|\bvia\b|\bupi[:\s]|\bnot you\b|;|\.|$|,|\n))/gi,
    /\bfor\s+([A-Za-z0-9][A-Za-z0-9 &._*/@-]{2,42}?)(?=\s*(?:\bon\b|\bref\b|\bavl\b|\bbal\b|\bvia\b|\bupi[:\s]|\bnot you\b|;|\.|$|,|\n))/gi,
    /\bto\s+([A-Za-z0-9][A-Za-z0-9 &._*/@-]{2,42}?)(?=\s*(?:\bon\b|\bref\b|\bavl\b|\bbal\b|\bvia\b|\bupi[:\s]|\bnot you\b|;|\.|$|,|\n))/gi,
    /\bfrom\s+([A-Za-z0-9][A-Za-z0-9 &._*/@-]{2,40}?)(?=\s*(?:\bon\b|\bref\b|\bavl\b|\bbal\b|;|\.|$|,|\n))/gi
  ];
  for (const rx of patterns) {
    let m;
    while ((m = rx.exec(text)) !== null) {
      const clean = m[1]
        .replace(/\b(a\/c|acct|account|card|ending|no\.?|xx+\d+|\*+\d+)\b/gi, '')
        .replace(/\s+/g, ' ')
        .replace(/^[-:/.\s]+|[-:/.\s]+$/g, '')
        .trim();
      if (clean.length >= 2) return clean;
    }
  }
  if (/\bemi\b/i.test(text)) return bank ? `${bank} Loan EMI` : 'Loan EMI';
  if (/\bsalary\b/i.test(text)) return 'Salary credit';
  return bank ? `${bank} transaction` : 'Bank transaction';
}

export function parseBankSmsText(rawText) {
  const input = String(rawText || '').trim();
  if (!input) return [];

  // Split multi-SMS pastes by blank lines or single lines that each contain an amount
  let chunks = input.split(/\n\s*\n+/).map(c => c.trim()).filter(Boolean);
  if (chunks.length === 1) {
    const lines = input.split(/\n+/).map(l => l.trim()).filter(Boolean);
    const amountLines = lines.filter(l => /(?:rs\.?|inr|₹)\s*[\d,]/i.test(l));
    if (amountLines.length >= 2) chunks = lines;
  }

  const parsed = [];
  chunks.forEach((chunk, idx) => {
    const amtMatch = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)|(?:debited|credited|spent|paid)\s+(?:by|with|for)?\s*([\d,]+(?:\.\d{1,2})?)/i.exec(chunk);
    if (!amtMatch) return;
    const rawNum = amtMatch[1] || amtMatch[2];
    const amount = Math.round(Number(String(rawNum).replace(/,/g, '')));
    if (!Number.isFinite(amount) || amount <= 0) return;

    const isReversal = /\b(credited\s+back|reversed|refunded|reversal|chargeback)\b/i.test(chunk);
    const isCredit = isReversal || (/\b(credited|received|deposited|salary|refund)\b/i.test(chunk) && !/\bdebited\b/i.test(chunk));
    const direction = isCredit ? 'credit' : 'debit';
    const bank = detectBank(chunk);
    const date = parseFlexibleDate(chunk);
    const merchant = extractMerchant(chunk, bank);
    const { target } = classifyTransaction(`${chunk} ${merchant}`, direction);

    parsed.push({
      id: `sms_${Date.now()}_${idx}`,
      selected: true,
      date,
      merchant: bank && !merchant.toLowerCase().includes(bank.toLowerCase()) ? `${bank} · ${merchant}` : merchant,
      amount,
      direction,
      target,
      matchId: matchLoanOrBillId(target, chunk),
      raw: chunk.slice(0, 180)
    });
  });

  return parsed;
}

function splitCsvLine(line) {
  const cells = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === ',' && !inQuotes) {
      cells.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  cells.push(current.trim());
  return cells;
}

function cleanCsvAmount(raw) {
  const cleaned = String(raw || '').replace(/[₹,\s"']/g, '').replace(/\b(cr|dr|inr|rs\.?)\b/gi, '');
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) ? Math.abs(num) : 0;
}

export function parseBankCsv(csvText) {
  const lines = String(csvText || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n').filter(l => l.trim());
  if (lines.length < 2) return [];

  let headerIdx = -1;
  let headers = [];
  for (let i = 0; i < Math.min(lines.length, 20); i += 1) {
    const cols = splitCsvLine(lines[i]).map(c => c.toLowerCase());
    const hasDate = cols.some(c => c.includes('date'));
    const hasDesc = cols.some(c => /desc|narr|partic|remark|detail|merchant/.test(c));
    const hasAmt = cols.some(c => /debit|credit|withdraw|deposit|amount|\bdr\b|\bcr\b/.test(c));
    if (hasDate && (hasDesc || hasAmt)) {
      headerIdx = i;
      headers = cols;
      break;
    }
  }

  if (headerIdx < 0) return [];

  const isCombinedTypeCol = h => /dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|^type$|txn type/.test(h);
  const idxOf = (rx, excludeCombined = false) => headers.findIndex(h => (!excludeCombined || !isCombinedTypeCol(h)) && rx.test(h));
  const dateCol = idxOf(/txn date|transaction date|value date|date/);
  const descCol = idxOf(/desc|narr|partic|remark|detail|merchant/);
  const debitCol = idxOf(/debit|withdraw|\bdr\b|paid out/, true);
  const creditCol = idxOf(/credit|deposit|\bcr\b|paid in/, true);
  const amountCol = idxOf(/^amount$|txn amount|transaction amount|amount\s*\(/);
  const typeCol = idxOf(/^type$|dr\s*\/\s*cr|cr\s*\/\s*dr|debit\s*\/\s*credit|txn type/);

  const results = [];
  for (let i = headerIdx + 1; i < lines.length; i += 1) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 2) continue;
    const desc = (descCol >= 0 ? cols[descCol] : cols[1] || '').trim();
    if (!desc || /^(opening|closing)\s+balance|total/i.test(desc)) continue;

    let amount = 0;
    let direction = 'debit';

    if (debitCol >= 0 || creditCol >= 0) {
      const dr = debitCol >= 0 ? cleanCsvAmount(cols[debitCol]) : 0;
      const cr = creditCol >= 0 ? cleanCsvAmount(cols[creditCol]) : 0;
      if (cr > 0 && dr === 0) {
        amount = cr;
        direction = 'credit';
      } else if (dr > 0) {
        amount = dr;
        direction = 'debit';
      }
    } else if (amountCol >= 0) {
      const rawAmt = String(cols[amountCol] || '');
      amount = cleanCsvAmount(rawAmt);
      const tVal = typeCol >= 0 ? String(cols[typeCol] || '').toLowerCase() : '';
      direction = /\b(cr|credit)\b/.test(tVal) || /\bcr\b/i.test(rawAmt) || (!tVal && !rawAmt.trim().startsWith('-') && /salary|credit|refund/i.test(desc)) ? 'credit' : 'debit';
    }

    amount = Math.round(amount);
    if (amount <= 0) continue;

    const date = dateCol >= 0 ? parseFlexibleDate(cols[dateCol]) : new Date().toISOString().slice(0, 10);
    const { target } = classifyTransaction(desc, direction);

    results.push({
      id: `csv_${Date.now()}_${i}`,
      selected: true,
      date,
      merchant: desc.slice(0, 72),
      amount,
      direction,
      target,
      matchId: matchLoanOrBillId(target, desc),
      raw: lines[i].slice(0, 180)
    });
  }

  return results;
}

export async function enhanceParsedTransactionsWithGemini(items) {
  if (!hasGeminiKey() || !items.length) return items;
  const schema = {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            id: { type: 'string' },
            merchant: { type: 'string' },
            target: { type: 'string', enum: ['expense', 'bill', 'income', 'emi', 'part_payment'] }
          },
          required: ['id', 'merchant', 'target']
        }
      }
    },
    required: ['items']
  };
  const compact = items.slice(0, 40).map(item => ({
    id: item.id,
    date: item.date,
    amount: item.amount,
    direction: item.direction,
    merchant: item.merchant,
    raw: item.raw
  }));
  const enhanced = await callGeminiStructured({
    systemInstruction: 'Clean merchant/lender names and pick the best PriBudget import target (expense, bill, income, emi, part_payment) for each Indian bank transaction. Return JSON matching the schema.',
    input: JSON.stringify(compact),
    schema
  });
  const byId = new Map((enhanced?.items || []).map(x => [x.id, x]));
  return items.map(item => {
    const upd = byId.get(item.id);
    if (!upd) return item;
    const nextTarget = ['expense', 'bill', 'income', 'emi', 'part_payment'].includes(upd.target) ? upd.target : item.target;
    return {
      ...item,
      merchant: String(upd.merchant || item.merchant).slice(0, 72),
      target: nextTarget,
      matchId: matchLoanOrBillId(nextTarget, `${upd.merchant} ${item.raw}`)
    };
  });
}

export function sanitizeCsvCell(value) {
  let str = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t\r]/.test(str)) str = `'${str}`;
  if (/[",]/.test(str)) return `"${str.replace(/"/g, '""')}"`;
  return str;
}

export function buildLedgerCsvExport() {
  const rows = [
    ['Section', 'Name', 'Type / Structure', 'Lender / Note', 'Amount / Balance (INR)', 'Original / Principal (INR)', 'Rate (% p.a.)', 'Monthly Payment / Value (INR)', 'Tenure / Compounding', 'Date']
  ];
  state.loans.forEach(raw => {
    const l = normalizeLoan(raw);
    rows.push(['Loan', itemDisplayName(l), l.loanType, l.lender || l.notes, l.outstandingBalance, l.originalPrincipal, l.annualRate, l.monthlyEmi, `${l.tenureMonths}m / ${l.compounding}`, l.startDate]);
  });
  state.properties.forEach(a => {
    const val = getAssetCurrentValue(a, state.loans);
    rows.push(['Asset', itemDisplayName(a), a.assetType || 'real_estate', a.locality || a.modelName || a.note || '', val, Number(a.purchasePrice) || '', Number(a.appreciationRate) || '', '', a.purchaseYear || '', '']);
  });
  state.incomes.forEach(i => {
    rows.push(['Income', itemDisplayName(i), i.type, i.notes || '', monthlyIncome(i), Number(i.principal) || 0, '', monthlyIncome(i), '', '']);
  });
  state.buckets.forEach(b => {
    rows.push(['Bill', itemDisplayName(b), 'fixed_bill', b.notes || '', Number(b.amount) || 0, '', '', Number(b.amount) || 0, '', '']);
  });
  (state.insurances || []).forEach(p => {
    rows.push(['Insurance', itemDisplayName(p), p.policyType || 'health', p.insurer || p.notes || '', Number(p.premiumAmount) || 0, Number(p.sumAssured) || 0, '', calculateInsuranceMonthlyReserve(p), p.billingCycle || 'annual', p.renewalDate || '']);
  });
  (state.transactions || []).forEach(tx => {
    rows.push(['Transaction', tx.title || itemDisplayName(tx), tx.kind || 'expense', tx.monthKey || '', Number(tx.amount) || 0, '', '', '', tx.categoryId || '', tx.date || '']);
  });
  // UTF-8 BOM so Microsoft Excel renders ₹ cleanly
  return '\uFEFF' + rows.map(row => row.map(sanitizeCsvCell).join(',')).join('\r\n');
}

const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function sanitizeBackupValue(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeBackupValue);
  }
  if (value && typeof value === 'object') {
    const clean = {};
    for (const key of Object.keys(value)) {
      if (UNSAFE_KEYS.has(key)) continue;
      clean[key] = sanitizeBackupValue(value[key]);
    }
    return clean;
  }
  return value;
}

export function validateBackupPayload(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { valid: false, error: 'Backup file must be a JSON object.' };
  }
  const requiredArrays = ['incomes', 'properties', 'loans', 'buckets'];
  for (const key of requiredArrays) {
    if (!Array.isArray(parsed[key])) {
      return { valid: false, error: `Missing or invalid "${key}" array in backup.` };
    }
    if (parsed[key].some(entry => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
      return { valid: false, error: `Invalid non-object entry inside "${key}" array.` };
    }
  }
  const optionalArrays = ['smallExpenses', 'groups', 'members', 'shortLoans', 'monthlyHistory', 'insurances', 'transactions'];
  for (const key of optionalArrays) {
    if (parsed[key] === undefined) continue;
    if (!Array.isArray(parsed[key])) {
      return { valid: false, error: `Invalid "${key}" array in backup.` };
    }
    if (parsed[key].some(entry => !entry || typeof entry !== 'object' || Array.isArray(entry))) {
      return { valid: false, error: `Invalid non-object entry inside "${key}" array.` };
    }
  }
  if (parsed.profile !== undefined && (!parsed.profile || typeof parsed.profile !== 'object' || Array.isArray(parsed.profile))) {
    return { valid: false, error: 'Invalid "profile" object in backup.' };
  }
  const sanitized = sanitizeBackupValue(parsed);
  return {
    valid: true,
    sanitized,
    counts: {
      loans: sanitized.loans.length,
      assets: sanitized.properties.length,
      incomes: sanitized.incomes.length,
      bills: sanitized.buckets.length,
      expenses: Array.isArray(sanitized.transactions)
        ? sanitized.transactions.filter(tx => tx.kind === 'expense').length
        : (Array.isArray(sanitized.smallExpenses) ? sanitized.smallExpenses.length : 0)
    }
  };
}
