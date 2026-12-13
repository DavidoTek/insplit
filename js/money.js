// Pure money logic: parsing, formatting and splitting.
// All amounts are integers in the currency's minor unit (e.g. cents),
// so no floating point rounding errors can creep into the sums.

const digitsCache = new Map();

/** Number of fraction digits of a currency (EUR → 2, JPY → 0). */
export function currencyDigits(currency) {
  if (!digitsCache.has(currency)) {
    let d = 2;
    try {
      d = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits;
    } catch { /* unknown currency code → 2 */ }
    digitsCache.set(currency, d);
  }
  return digitsCache.get(currency);
}

/**
 * Parses user input into minor units.
 * Accepts "12,50", "12.50", "1.234,56", "1,234.56", "12" and sums like "4,50+3".
 * Returns 0 for empty input and null for invalid input.
 */
export function parseAmount(input, digits = 2) {
  if (input == null) return 0;
  const s = String(input).replace(/[\s\u00a0\u202f']/g, '');
  if (s === '') return 0;
  if (!/^[\d.,+]+$/.test(s)) return null;
  let total = 0;
  for (const term of s.split('+')) {
    const v = parseTerm(term, digits);
    if (v === null) return null;
    total += v;
  }
  return Number.isSafeInteger(total) ? total : null;
}

function parseTerm(term, digits) {
  if (!/\d/.test(term)) return null;
  const dots = (term.match(/\./g) || []).length;
  const commas = (term.match(/,/g) || []).length;
  let decSep = null;
  if (dots && commas) {
    // The separator that comes last is the decimal separator.
    decSep = term.lastIndexOf('.') > term.lastIndexOf(',') ? '.' : ',';
    if ((decSep === '.' ? dots : commas) > 1) return null;
  } else if (dots + commas === 1) {
    const sep = dots ? '.' : ',';
    const after = term.length - term.indexOf(sep) - 1;
    // "1.500" is a thousands separator unless the currency has 3 decimals.
    decSep = after === 3 && digits !== 3 ? null : sep;
  }
  let intStr = term;
  let fracStr = '';
  if (decSep) {
    const i = term.lastIndexOf(decSep);
    intStr = term.slice(0, i);
    fracStr = term.slice(i + 1);
  }
  // Thousands groups after the first one must have exactly 3 digits ("12,345,6" is a typo).
  const groups = intStr.split(/[.,]/);
  if (groups.slice(1).some((g) => g.length !== 3)) return null;
  intStr = groups.join('');
  if (fracStr.length > digits) return null;
  if (!/^\d*$/.test(intStr) || !/^\d*$/.test(fracStr)) return null;
  if (intStr === '' && fracStr === '') return null;
  const value = Number(intStr || '0') * 10 ** digits + Number((fracStr + '0'.repeat(digits)).slice(0, digits) || '0');
  return Number.isSafeInteger(value) ? value : null;
}

const fmtCache = new Map();
function formatter(locale, options) {
  const key = locale + JSON.stringify(options);
  if (!fmtCache.has(key)) fmtCache.set(key, new Intl.NumberFormat(locale, options));
  return fmtCache.get(key);
}

/** Formats minor units as a currency string, e.g. 1250 → "12,50 €". */
export function formatMoney(minor, currency, locale, currencyDisplay = 'symbol') {
  const d = currencyDigits(currency);
  try {
    return formatter(locale, { style: 'currency', currency, currencyDisplay }).format(minor / 10 ** d);
  } catch {
    return `${formatPlain(minor, d, locale)} ${currency}`;
  }
}

/** The currency symbol as shown next to amount inputs, e.g. "€" or "CHF". */
export function currencySymbol(currency, locale) {
  try {
    return formatter(locale, { style: 'currency', currency, currencyDisplay: 'narrowSymbol' })
      .formatToParts(0).find((p) => p.type === 'currency')?.value || currency;
  } catch {
    return currency;
  }
}

/** Formats minor units for an input field (no grouping), e.g. 1250 → "12,50". Empty for 0. */
export function formatInput(minor, digits, locale) {
  if (!minor) return '';
  return formatPlain(minor, digits, locale);
}

function formatPlain(minor, digits, locale) {
  return formatter(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits, useGrouping: false })
    .format(minor / 10 ** digits);
}

/**
 * Splits an amount evenly between ids. The remainder (at most n-1 minor units)
 * goes one unit each to the first ids, so the parts always add up exactly.
 */
export function splitEven(amount, ids) {
  const result = {};
  const n = ids.length;
  if (!n || !amount) return result;
  const base = Math.floor(amount / n);
  let rest = amount - base * n;
  for (const id of ids) {
    result[id] = base + (rest > 0 ? 1 : 0);
    if (rest > 0) rest--;
  }
  return result;
}

/** Total of an invoice = evenly split part + all individual amounts. */
export function invoiceTotal(inv) {
  let sum = inv.shared || 0;
  for (const v of Object.values(inv.amounts || {})) sum += v || 0;
  return sum;
}

/**
 * Share of each person in an invoice: individual amount + part of the even split.
 * personOrder (the event's people order) makes the cent distribution deterministic.
 */
export function invoiceShares(inv, personOrder) {
  const shares = {};
  for (const [id, v] of Object.entries(inv.amounts || {})) {
    if (v) shares[id] = (shares[id] || 0) + v;
  }
  if (inv.shared > 0) {
    const among = new Set(inv.splitAmong || []);
    const order = personOrder.filter((id) => among.has(id));
    for (const id of among) if (!order.includes(id)) order.push(id);
    for (const [id, v] of Object.entries(splitEven(inv.shared, order))) {
      shares[id] = (shares[id] || 0) + v;
    }
  }
  return shares;
}

/** Sum per person over all invoices of an event. */
export function personTotals(people, invoices) {
  const order = people.map((p) => p.id);
  const totals = Object.fromEntries(order.map((id) => [id, 0]));
  for (const inv of invoices) {
    for (const [id, v] of Object.entries(invoiceShares(inv, order))) {
      totals[id] = (totals[id] || 0) + v;
    }
  }
  return totals;
}

/** "individual" = exactly one person and no evenly split part; otherwise "shared". */
export function invoiceKind(inv) {
  const involved = Object.values(inv.amounts || {}).filter((v) => v > 0).length;
  return !inv.shared && involved === 1 ? 'individual' : 'shared';
}

/** Ids of persons who have a non-zero share in an invoice, in event order. */
export function involvedPeople(inv, personOrder) {
  const shares = invoiceShares(inv, personOrder);
  return personOrder.filter((id) => shares[id] > 0);
}

/**
 * Who paid vs. who consumed. Only invoices with a known payer (a person of the event)
 * are counted, so the balances always add up to zero.
 * Returns { paid, share, balance } (per person id) and unpaid (number of invoices without payer).
 * balance > 0: the person gets money back; balance < 0: the person owes money.
 */
export function balances(people, invoices) {
  const order = people.map((p) => p.id);
  const zero = () => Object.fromEntries(order.map((id) => [id, 0]));
  const paid = zero();
  const share = zero();
  let unpaid = 0;
  for (const inv of invoices) {
    if (!inv.paidBy || !(inv.paidBy in paid)) { unpaid++; continue; }
    paid[inv.paidBy] += invoiceTotal(inv);
    for (const [id, v] of Object.entries(invoiceShares(inv, order))) if (id in share) share[id] += v;
  }
  const balance = Object.fromEntries(order.map((id) => [id, paid[id] - share[id]]));
  return { paid, share, balance, unpaid };
}

/**
 * Transfers that settle all balances: [{from, to, amount}].
 * Greedy: the biggest debtor pays the biggest creditor, which needs at most n-1 transfers.
 * Ties keep the event's people order, so the result is stable.
 */
export function settle(balance, personOrder) {
  const byAmount = (list) => list.sort((a, b) => b.amount - a.amount || a.idx - b.idx);
  const debtors = byAmount(personOrder.map((id, idx) => ({ id, idx, amount: -(balance[id] || 0) })).filter((x) => x.amount > 0));
  const creditors = byAmount(personOrder.map((id, idx) => ({ id, idx, amount: balance[id] || 0 })).filter((x) => x.amount > 0));
  const transfers = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amount, creditors[j].amount);
    transfers.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].amount -= amount;
    creditors[j].amount -= amount;
    if (!debtors[i].amount) i++;
    if (!creditors[j].amount) j++;
  }
  return transfers;
}
