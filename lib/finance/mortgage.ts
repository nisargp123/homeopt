/** All monetary inputs and outputs are USD. Scheduled cash flows are rounded to cents. */
export type Mortgage = {
  price: number;
  downPayment: number;
  annualRate: number;
  years: number;
  points?: number;
  extraMonthly?: number;
  lumpSums?: Record<number, number>; // 1-indexed payment month
  taxAnnual?: number;
  insuranceAnnual?: number;
  hoaMonthly?: number;
  maintenanceAnnual?: number;
  pmi?: { annualRate: number; cancelLtv: number; maxMonths?: number };
  closingCosts?: number;
  prepaidItems?: number;
};
export type Row = {
  month: number;
  opening: number;
  payment: number;
  principal: number;
  interest: number;
  extra: number;
  balance: number;
  equity: number;
  pmi: number;
  housing: number;
};
export type Offer = { name: string; annualRate: number; points: number };

const finite = (n: number, name: string) => {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(name + " must be finite and nonnegative");
  return n;
};
const integer = (n: number, name: string, max: number) => {
  if (!Number.isInteger(n) || n < 1 || n > max) throw new RangeError(name + " must be an integer from 1 to " + max);
  return n;
};
const rate = (n: number) => {
  finite(n, "Annual rate");
  if (n > 100) throw new RangeError("Annual rate cannot exceed 100%");
  return n;
};
// Correct floating-point noise at half-cent boundaries before rounding.
export const cents = (n: number) => {
  const scaled = Math.abs(n) * 100;
  return Math.sign(n) * Math.round(scaled + Number.EPSILON * Math.max(1, scaled) * 4) / 100;
};
export function downPayment(price: number, value: number, unit: "dollars" | "percent") {
  finite(price, "Price"); finite(value, "Down payment");
  if (unit !== "dollars" && unit !== "percent") throw new RangeError("Invalid down payment unit");
  const amount = cents(unit === "percent" ? price * value / 100 : value);
  if (amount > price || (unit === "percent" && value > 100)) throw new RangeError("Down payment exceeds price");
  return { dollars: amount, percent: price ? amount / price * 100 : 0 };
}
export function monthlyPayment(principal: number, annualRate: number, months: number) {
  finite(principal, "Principal"); rate(annualRate); integer(months, "Months", 1200);
  const r = annualRate / 1200;
  return cents(r === 0 ? principal / months : principal * r / -Math.expm1(-months * Math.log1p(r)));
}
export function pointsCost(principal: number, points: number) {
  return cents(finite(principal, "Principal") * finite(points, "Points") / 100);
}
export function cashToClose(m: Mortgage) {
  validate(m);
  return cents(m.downPayment + pointsCost(m.price - m.downPayment, m.points ?? 0) + (m.closingCosts ?? 0) + (m.prepaidItems ?? 0));
}
function validate(m: Mortgage) {
  finite(m.price, "Price");
  if (!m.price) throw new RangeError("Price must be positive");
  downPayment(m.price, m.downPayment, "dollars");
  rate(m.annualRate);
  integer(m.years, "Years", 100);
  for (const key of ["points", "extraMonthly", "taxAnnual", "insuranceAnnual", "hoaMonthly", "maintenanceAnnual", "closingCosts", "prepaidItems"] as const) finite(m[key] ?? 0, key);
  if (m.pmi) {
    rate(m.pmi.annualRate);
    finite(m.pmi.cancelLtv, "PMI cancellation LTV");
    if (m.pmi.cancelLtv > 100 || !m.pmi.cancelLtv) throw new RangeError("PMI cancellation LTV must be in (0, 100]");
    if (m.pmi.maxMonths !== undefined) integer(m.pmi.maxMonths, "PMI maximum months", 1200);
  }
  for (const [month, amount] of Object.entries(m.lumpSums ?? {})) {
    integer(Number(month), "Lump-sum month", 1200); finite(amount, "Lump sum");
  }
}
export function amortize(m: Mortgage): Row[] {
  validate(m);
  const original = cents(m.price - m.downPayment);
  const months = m.years * 12;
  const scheduled = monthlyPayment(original, m.annualRate, months);
  const r = m.annualRate / 1200;
  const rows: Row[] = [];
  let balance = original;
  for (let month = 1; month <= months && balance > 0; month++) {
    const opening = balance;
    const interest = cents(opening * r);
    const principal = month === months ? opening : Math.min(opening, Math.max(0, cents(scheduled - interest)));
    const extra = Math.min(cents(opening - principal), cents((m.extraMonthly ?? 0) + (m.lumpSums?.[month] ?? 0)));
    balance = Math.max(0, cents(opening - principal - extra));
    const pmi = m.pmi && opening > m.price * m.pmi.cancelLtv / 100 + Number.EPSILON * m.price * 4 && month <= (m.pmi.maxMonths ?? months)
      ? cents(original * m.pmi.annualRate / 1200) : 0;
    const payment = cents(principal + interest + extra);
    const carrying = ((m.taxAnnual ?? 0) + (m.insuranceAnnual ?? 0) + (m.maintenanceAnnual ?? 0)) / 12 + (m.hoaMonthly ?? 0);
    rows.push({ month, opening, payment, principal, interest, extra, balance,
      equity: cents(m.price - balance), pmi, housing: cents(payment + pmi + carrying) });
  }
  return rows;
}
export function summarize(m: Mortgage) {
  const rows = amortize(m);
  const sum = (key: "principal" | "interest" | "extra" | "pmi" | "payment") => cents(rows.reduce((s, r) => s + r[key], 0));
  return { rows, loan: cents(m.price - m.downPayment), payment: monthlyPayment(cents(m.price - m.downPayment), m.annualRate, m.years * 12),
    principal: sum("principal"), interest: sum("interest"), extra: sum("extra"), pmi: sum("pmi"),
    payments: sum("payment"), payoffMonth: rows.length, cashToClose: cashToClose(m) };
}
export function balanceAt(rows: Row[], month: number, original: number) {
  if (!Number.isInteger(month) || month < 0) throw new RangeError("Month must be a nonnegative integer");
  return month === 0 ? original : (rows[Math.min(month, rows.length) - 1]?.balance ?? 0);
}
/** Upfront outflow plus discounted end-of-month cash flows. */
export function financingNpv(upfront: number, cashFlows: number[], annualDiscount: number) {
  finite(upfront, "Upfront"); rate(annualDiscount);
  return cents(upfront + cashFlows.reduce((s, v, i) => s + finite(v, "Cash flow") / Math.pow(1 + annualDiscount / 1200, i + 1), 0));
}
/** First month cumulative savings cover incremental points. Economic includes discounted
 * payments and the difference in outstanding balances at each possible sale date. */
export function pointsBreakEven(base: Mortgage, offer: Offer, discountRate: number) {
  rate(discountRate); rate(offer.annualRate); finite(offer.points, "Points");
  const a = amortize({ ...base, points: 0 });
  const b = amortize({ ...base, annualRate: offer.annualRate, points: offer.points });
  const cost = pointsCost(base.price - base.downPayment, offer.points);
  let simple: number | null = cost === 0 ? 0 : null;
  let economic: number | null = cost === 0 ? 0 : null;
  let cumulative = 0, discounted = 0;
  for (let t = 1; t <= Math.max(a.length, b.length); t++) {
    const savings = (a[t - 1]?.payment ?? 0) - (b[t - 1]?.payment ?? 0) + (a[t - 1]?.pmi ?? 0) - (b[t - 1]?.pmi ?? 0);
    cumulative += savings;
    discounted += savings / Math.pow(1 + discountRate / 1200, t);
    const balanceAdvantage = balanceAt(a, t, base.price - base.downPayment) - balanceAt(b, t, base.price - base.downPayment);
    if (simple === null && cumulative >= cost) simple = t;
    if (economic === null && discounted + balanceAdvantage / Math.pow(1 + discountRate / 1200, t) >= cost) economic = t;
  }
  return { cost, simple, economic };
}
/** Compare two uses of the same initial capital, including terminal debt at horizon. */
export function compareCapital(base: Mortgage, offer: Offer, horizon: number, discountRate: number) {
  integer(horizon, "Horizon", 1200); rate(discountRate);
  const loan = base.price - base.downPayment;
  const cost = pointsCost(loan, offer.points);
  if (cost > loan) throw new RangeError("Points cost exceeds available down payment capacity");
  const points = amortize({ ...base, annualRate: offer.annualRate, points: offer.points });
  const down = amortize({ ...base, downPayment: cents(base.downPayment + cost), points: 0 });
  const flows = (rows: Row[]) => Array.from({ length: horizon }, (_, i) => (rows[i]?.payment ?? 0) + (rows[i]?.pmi ?? 0));
  const terminal = (rows: Row[], principal: number) => balanceAt(rows, horizon, principal) / Math.pow(1 + discountRate / 1200, horizon);
  const initial = base.downPayment + cost;
  return { cost, pointsNpv: cents(financingNpv(initial, flows(points), discountRate) + terminal(points, loan)),
    downNpv: cents(financingNpv(initial, flows(down), discountRate) + terminal(down, loan - cost)) };
}

/** Payment date for a 1-indexed installment, clamped to the target month's last day. */
export function payoffDate(firstPayment: string, month: number) {
  integer(month, "Payment month", 1200);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(firstPayment)) throw new RangeError("Invalid first payment date");
  const [year, m, day] = firstPayment.split("-").map(Number);
  const date = new Date(Date.UTC(year, m - 1, day));
  if (year < 1000 || date.getUTCFullYear() !== year || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== day) throw new RangeError("Invalid first payment date");
  const target = new Date(Date.UTC(year, m - 1 + month - 1, 1));
  const last = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(day, last));
  return target.toISOString().slice(0, 10);
}
/** Evaluate any number of actual lender quotes against the same baseline. */
export function evaluateOffers(base: Mortgage, offers: Offer[], horizon: number, discountRate: number) {
  return offers.map(offer => ({
    offer,
    comparison: compareCapital(base, offer, horizon, discountRate),
    breakEven: pointsBreakEven(base, offer, discountRate),
    payment: monthlyPayment(base.price - base.downPayment, offer.annualRate, base.years * 12)
  }));
}
