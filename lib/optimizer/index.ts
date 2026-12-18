import { amortize, cents, pointsCost, type Row } from "../finance/mortgage";

export type Objective = "horizonCost" | "lifetimeCost" | "monthlyPayment" | "liquidity" | "payoff" | "wealth";
export type LenderOffer = {
  id: string; lender: string; name: string; kind: "quote" | "hypothetical";
  annualRate: number; years: number; points: number; credits: number;
  fees: number; closingCosts: number; minDownPercent: number; maxLtv: number;
  maxDownPercent?: number; minLtv?: number; pmiRate: number; pmiCancelLtv: number;
};
export type OptimizationInput = {
  price: number; capital: number; minDown: number; maxDown: number; downStep: number;
  preferredDown: number; lockDown: boolean; reserves: number; monthlyBudget: number;
  horizonMonths: number; maxExtra: number; extraStep: number; lumpSums: Record<number, number>;
  investmentRate: number; taxAnnual: number; insuranceAnnual: number; hoaMonthly: number; maintenanceAnnual: number;
};
export type Strategy = {
  id: string; offer: LenderOffer; down: number; extra: number; upfront: number; retained: number;
  monthly: number; requiredMonthly: number; horizonCost: number; lifetimeCost: number; payoffMonths: number; wealth: number;
  debt: number; investments: number; rows: Row[];
};
const EPS = 0.005;
function nonnegative(n: number, name: string) {
  if (!Number.isFinite(n) || n < 0) throw new RangeError(name + " must be finite and nonnegative");
}
function whole(n: number, name: string, max: number) {
  if (!Number.isInteger(n) || n < 1 || n > max) throw new RangeError(name + " is outside the supported range");
}
function grid(min: number, max: number, step: number, preferred?: number) {
  if (step <= 0) throw new RangeError("Grid step must be positive");
  if (max < min) return [];
  const count = Math.floor((max - min) / step);
  if (count > 3000) throw new RangeError("Grid is too large; increase the step size");
  const values = Array.from({ length: count + 1 }, (_, i) => cents(min + i * step));
  values.push(cents(max));
  if (preferred !== undefined && preferred >= min && preferred <= max) values.push(cents(preferred));
  return [...new Set(values)].sort((a,b) => a-b);
}
function validateInput(i: OptimizationInput) {
  for (const key of ["price","capital","minDown","maxDown","downStep","preferredDown","reserves","monthlyBudget","maxExtra","extraStep","investmentRate","taxAnnual","insuranceAnnual","hoaMonthly","maintenanceAnnual"] as const) nonnegative(i[key], key);
  if (!i.price || !i.downStep || !i.extraStep || i.investmentRate > 100) throw new RangeError("Price and grid steps must be positive; investment rate must be at most 100%");
  whole(i.horizonMonths, "Horizon", 1200);
  for (const [month, amount] of Object.entries(i.lumpSums)) { whole(Number(month), "Lump month", 1200); nonnegative(amount, "Lump sum"); }
}
function validateOffer(o: LenderOffer) {
  for (const key of ["annualRate","points","credits","fees","closingCosts","minDownPercent","maxLtv","pmiRate","pmiCancelLtv"] as const) nonnegative(o[key], key);
  whole(o.years, "Loan years", 100);
  if (o.annualRate > 100 || o.pmiRate > 100 || o.minDownPercent > 100 || o.maxLtv > 100 || o.pmiCancelLtv > 100 || !o.pmiCancelLtv) throw new RangeError("Invalid offer rate or LTV");
  if (o.maxDownPercent !== undefined && (!Number.isFinite(o.maxDownPercent) || o.maxDownPercent < o.minDownPercent || o.maxDownPercent > 100)) throw new RangeError("Invalid maximum down percentage");
  if (o.minLtv !== undefined && (!Number.isFinite(o.minLtv) || o.minLtv < 0 || o.minLtv > o.maxLtv)) throw new RangeError("Invalid minimum LTV");
  if (o.kind !== "quote" && o.kind !== "hypothetical") throw new RangeError("Invalid offer type");
}
/** Evaluate a single explicitly priced offer and allocation. Returns null when infeasible. */
export type Evaluation = { kind: "feasible"; strategy: Strategy } | { kind: "ineligible" | "unaffordable"; reason: string };
export function evaluateWithReasons(i: OptimizationInput, o: LenderOffer, down: number, extra: number): Evaluation {
  validateInput(i); validateOffer(o); nonnegative(down, "Down"); nonnegative(extra, "Extra");
  if (down < i.minDown - EPS || down > Math.min(i.maxDown, i.price) + EPS) return {kind:"unaffordable", reason:"Outside your minimum or maximum down payment."};
  if (extra > i.maxExtra + EPS || (i.lockDown && Math.abs(down-i.preferredDown)>EPS)) return {kind:"unaffordable", reason:"Outside your locked payment or extra-payment limit."};
  // Quotes default to exact confirmed down payment. A wider band requires an explicit maximum.
  const maxDown = o.maxDownPercent ?? (o.kind === "quote" ? o.minDownPercent : 100);
  const minimum = Math.max(cents(i.price * o.minDownPercent / 100), cents(i.price * (100-o.maxLtv) / 100));
  const maximum = Math.min(cents(i.price * maxDown / 100), cents(i.price * (100-(o.minLtv ?? 0)) / 100));
  if (down < minimum - EPS || down > maximum + EPS) return {kind:"ineligible", reason:"No eligible pricing at this down payment or LTV for this offer."};
  const loan = cents(i.price-down);
  const charges = cents(pointsCost(loan,o.points)+o.fees+o.closingCosts);
  // Lender credits cannot pay down payment or produce cash back.
  if (o.credits > charges + EPS) return {kind:"unaffordable", reason:"Lender credits exceed modeled closing charges."};
  const upfront = cents(down + charges - o.credits);
  const retained = cents(i.capital-upfront);
  if (retained < i.reserves - EPS) return {kind:"unaffordable", reason:retained < 0 ? "Cash to close exceeds available capital." : "Cash after closing is below required reserves."};
  const rows = amortize({price:i.price, downPayment:down, annualRate:o.annualRate, years:o.years,
    points:o.points, extraMonthly:extra, lumpSums:i.lumpSums, taxAnnual:i.taxAnnual,
    insuranceAnnual:i.insuranceAnnual, hoaMonthly:i.hoaMonthly, maintenanceAnnual:i.maintenanceAnnual,
    pmi:{annualRate:o.pmiRate,cancelLtv:o.pmiCancelLtv} });
  const carrying = (i.taxAnnual+i.insuranceAnnual+i.maintenanceAnnual)/12+i.hoaMonthly;
  let account = retained, horizonAccount = retained, horizonDebt = loan;
  let horizonCost = cents(pointsCost(loan,o.points)+o.fees-o.credits), lifetimeCost = horizonCost, monthly = cents(carrying), requiredMonthly = cents(carrying);
  const months = Math.max(rows.length,i.horizonMonths);
  for (let t=1;t<=months;t++) {
    const row = rows[t-1];
    const lump = row ? Math.min(i.lumpSums[t] ?? 0, Math.max(0, row.extra-extra)) : 0;
    const regular = row ? cents(row.housing-lump) : cents(carrying);
    if (t === 1 && row) requiredMonthly = cents(row.housing - row.extra);
    monthly = Math.max(monthly, regular);
    if (regular > i.monthlyBudget + EPS) return {kind:"unaffordable", reason:"Monthly housing costs exceed your budget in month " + t + "."};
    // Monthly budget is allocated first to housing. Remaining cash is saved; lump sums
    // come from this same liquid account. Interest is applied before end-month flows.
    account = cents(account * (1+i.investmentRate/1200) + i.monthlyBudget-regular-lump);
    if (account < i.reserves - EPS) return {kind:"unaffordable", reason:"Cash falls below required reserves in month " + t + "."};
    if (row) {
      const cost = row.interest+row.pmi;
      lifetimeCost = cents(lifetimeCost+cost);
      if (t<=i.horizonMonths) horizonCost = cents(horizonCost+cost);
    }
    if (t===i.horizonMonths) { horizonAccount=account; horizonDebt=row?.balance ?? 0; }
  }
  return {kind:"feasible",strategy:{id:JSON.stringify([o.id,down,extra]),offer:o,down,extra,upfront,retained,monthly:cents(monthly),requiredMonthly,
    horizonCost,lifetimeCost,payoffMonths:rows.length,wealth:cents(i.price-horizonDebt+horizonAccount),
    debt:horizonDebt,investments:horizonAccount,rows}};
}
/** Backwards-compatible convenience wrapper. */
export function evaluate(i: OptimizationInput, o: LenderOffer, down: number, extra: number): Strategy | null {
  const result = evaluateWithReasons(i,o,down,extra);
  return result.kind === "feasible" ? result.strategy : null;
}
export function optimize(i: OptimizationInput, offers: LenderOffer[], objective: Objective): Strategy[] {
  validateInput(i);
  if (!["horizonCost","lifetimeCost","monthlyPayment","liquidity","payoff","wealth"].includes(objective)) throw new RangeError("Unknown objective");
  const downs = i.lockDown ? [i.preferredDown] : grid(i.minDown,Math.min(i.maxDown,i.price),i.downStep,i.preferredDown);
  const extras = grid(0,i.maxExtra,i.extraStep);
  if (downs.length*extras.length*offers.length > 5000) throw new RangeError("Too many strategies; increase grid steps");
  const maxMonths = Math.max(i.horizonMonths, ...offers.map(o => o.years * 12), 1);
  if ((downs.length+2)*extras.length*offers.length*maxMonths > 600000) throw new RangeError("Search is too large; increase grid steps");
  const strategies: Strategy[] = [];
  const ids = new Set<string>();
  for (const o of offers) {
    if (ids.has(o.id)) throw new RangeError("Offer IDs must be unique");
    ids.add(o.id); validateOffer(o);
    // Include confirmed quote boundaries even when they fall between grid points.
    const quoteDowns = o.kind === "quote" ? [
      cents(i.price * o.minDownPercent / 100),
      cents(i.price * (o.maxDownPercent ?? o.minDownPercent) / 100)
    ] : [];
    const offerDowns = i.lockDown ? downs : [...new Set([...downs, ...quoteDowns])];
    for (const down of offerDowns) for (const extra of extras) {
      const s = evaluate(i,o,down,extra); if (s) strategies.push(s);
    }
  }
  const metric = (s: Strategy) => {
    switch (objective) {
      case "horizonCost": return s.horizonCost;
      case "lifetimeCost": return s.lifetimeCost;
      case "monthlyPayment": return s.requiredMonthly;
      case "liquidity": return -s.retained;
      case "payoff": return s.payoffMonths;
      case "wealth": return -s.wealth;
      default: throw new RangeError("Unknown objective");
    }
  };
  return strategies.sort((a,b) => metric(a)-metric(b) || a.id.localeCompare(b.id));
}
/** Non-dominated strategies for minimizing horizon cost and maximizing initial liquidity.
 * Equal outcomes remain efficient; exact duplicate strategy IDs are removed. */
export function pareto(strategies: Strategy[]): Strategy[] {
  const seen = new Set<string>();
  const unique = strategies.filter(s => { if (seen.has(s.id)) return false; seen.add(s.id); return true; });
  const sorted = [...unique].sort((a,b) => a.horizonCost-b.horizonCost);
  const prefix: number[] = [];
  for (const s of sorted) prefix.push(Math.max(prefix.at(-1) ?? -Infinity, s.retained));
  // Number of costs strictly below a boundary, or at/below it.
  function bound(value: number, inclusive: boolean) {
    let lo=0, hi=sorted.length;
    while (lo<hi) {
      const mid=(lo+hi) >>> 1;
      if (sorted[mid].horizonCost < value || (inclusive && sorted[mid].horizonCost === value)) lo=mid+1;
      else hi=mid;
    }
    return lo;
  }
  return unique.filter(b => {
    const cheaper = bound(b.horizonCost-EPS, false);
    const noMoreExpensive = bound(b.horizonCost+EPS, true);
    return !((cheaper > 0 && prefix[cheaper-1] >= b.retained-EPS) ||
      (noMoreExpensive > 0 && prefix[noMoreExpensive-1] > b.retained+EPS));
  });
}
