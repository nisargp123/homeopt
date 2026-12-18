import { cents, pointsCost } from "../finance/mortgage";
import { evaluateWithReasons, type LenderOffer, type OptimizationInput, type Strategy } from "./index";

export type HeatMetric = "cost" | "monthly" | "retained";
export type HeatAxis = "dollars" | "points";
export type HeatOption = { offer: LenderOffer; result: ReturnType<typeof evaluateWithReasons> };
export type HeatCell = {
  id: string; down: number; x: number; points: number; options: HeatOption[];
  kind: "feasible" | "unaffordable" | "ineligible"; best?: Strategy;
};
export type Heatmap = { downs: number[]; cells: HeatCell[]; lowest?: Strategy; lowestCell?: string };

/** Candidate down payments include the user's grid and important pricing/PMI boundaries. */
export function heatDowns(input: OptimizationInput, offers: LenderOffer[], selectedDown?: number) {
  const { price, minDown, maxDown, downStep, preferredDown, lockDown } = input;
  if (!Number.isFinite(downStep) || downStep <= 0 || !Number.isFinite(price) || price <= 0)
    throw new RangeError("Enter a positive price and down payment step.");
  if (lockDown) return preferredDown >= 0 && preferredDown <= price ? [cents(preferredDown)] : [];
  const low = Math.max(0, minDown), high = Math.min(price, maxDown);
  if (high < low) return [];
  const count = Math.floor((high-low)/downStep);
  if (count > 40) throw new RangeError("Heatmap has too many down-payment rows. Increase the grid step.");
  const values = [low, high, preferredDown, ...Array.from({length:count+1},(_,i)=>low+i*downStep)];
  if (selectedDown !== undefined) values.push(selectedDown);
  const thresholds = [0.2*price, ...offers.map(o=>price*(100-o.pmiCancelLtv)/100)];
  const boundaries = [...offers.flatMap(o => [
    price*o.minDownPercent/100,
    price*(100-o.maxLtv)/100, price*(o.maxDownPercent ?? (o.kind==="quote" ? o.minDownPercent : 100))/100,
    price*(100-(o.minLtv ?? 0))/100
  ])];
  for (const b of boundaries) values.push(b);
  for (const b of thresholds) values.push(b-0.01,b,b+0.01);
  return [...new Set(values.filter(v=>Number.isFinite(v) && v>=low-0.005 && v<=high+0.005).map(cents))].sort((a,b)=>a-b);
}

export function buildHeatmap(input: OptimizationInput, offers: LenderOffer[], years: number, extra: number, axis: HeatAxis, selectedDown?: number): Heatmap {
  const applicable = offers.filter(o=>o.years===years);
  const downs = heatDowns(input,applicable,selectedDown);
  if (downs.length * applicable.length * Math.max(years*12,input.horizonMonths) > 600000)
    throw new RangeError("Heatmap search is too large. Increase the down payment step or reduce offers.");
  const groups = new Map<string,HeatCell>();
  let lowest: Strategy | undefined, lowestCell: string | undefined;
  for (const down of downs) for (const offer of applicable) {
    // Coordinates describe the entered points schedule at this actual loan amount.
    const x = axis === "dollars" ? pointsCost(cents(input.price-down),offer.points) : offer.points;
    const id = JSON.stringify([down,x]);
    const result = evaluateWithReasons(input,offer,down,extra);
    let cell = groups.get(id);
    if (!cell) {
      cell = { id, down, x, points:offer.points, options:[], kind:"ineligible" };
      groups.set(id,cell);
    }
    cell.options.push({offer,result});
    if (result.kind === "feasible") {
      if (!cell.best || result.strategy.horizonCost < cell.best.horizonCost ||
        (result.strategy.horizonCost === cell.best.horizonCost && result.strategy.id < cell.best.id)) cell.best=result.strategy;
      cell.kind="feasible";
      if (!lowest || result.strategy.horizonCost < lowest.horizonCost ||
        (result.strategy.horizonCost === lowest.horizonCost && result.strategy.id < lowest.id)) {
        lowest=result.strategy; lowestCell=id;
      }
    } else if (result.kind === "unaffordable" && cell.kind !== "feasible") cell.kind="unaffordable";
  }
  return {downs,cells:[...groups.values()],lowest,lowestCell};
}
export function heatMetricValue(s: Strategy, metric: HeatMetric) {
  return metric === "cost" ? s.horizonCost : metric === "monthly" ? s.requiredMonthly : s.retained;
}
export function strategyDetails(s: Strategy, input: OptimizationInput) {
  const loan = cents(input.price-s.down);
  const rows = s.rows.slice(0,input.horizonMonths);
  return {
    downPercent: s.down/input.price*100, loan, pointsCost:pointsCost(loan,s.offer.points),
    effectiveAnnualRate: (Math.pow(1+s.offer.annualRate/1200,12)-1)*100,
    fees:s.offer.fees, credits:s.offer.credits, closingCosts:s.offer.closingCosts,
    netPoints:Math.max(0, pointsCost(loan,s.offer.points)-Math.max(0,s.offer.credits-s.offer.fees-s.offer.closingCosts)),
    netOther:Math.max(0, s.offer.fees+s.offer.closingCosts-s.offer.credits),
    cashToClose:s.upfront, retained:s.retained,
    monthlyPI: rows[0] ? cents(rows[0].principal+rows[0].interest) : 0,
    monthlyHousing:s.requiredMonthly, pmiMonthly:rows[0]?.pmi ?? 0,
    pmiHorizon:cents(rows.reduce((n,r)=>n+r.pmi,0)),
    pmiLastMonth: s.rows.filter(r=>r.pmi>0).at(-1)?.month ?? 0,
    interestHorizon:cents(rows.reduce((n,r)=>n+r.interest,0)),
    debt:s.debt, borrowingCost:s.horizonCost
  };
}

/** Resolve a marker or an individual overlapping offer to the same strategy used by the dashboard. */
export function selectHeatOption(cell: HeatCell, offerId?: string): Strategy | null {
  if (offerId === undefined) return cell.best ?? null;
  const option = cell.options.find(o=>o.offer.id===offerId);
  return option?.result.kind === "feasible" ? option.result.strategy : null;
}
