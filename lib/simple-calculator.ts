import { cents, pointsCost } from "./finance/mortgage";
import { evaluateWithReasons, pareto, type LenderOffer, type OptimizationInput, type Strategy } from "./optimizer";
import { strategyDetails } from "./optimizer/heatmap";

export type CashUnit = "dollars" | "percent";
export function cashInDollars(value:number, unit:CashUnit, price:number) {
  if(!Number.isFinite(value)||value<0||!Number.isFinite(price)||price<=0) throw new RangeError("Enter valid cash and home price.");
  return cents(unit==="percent" ? price*value/100 : value);
}
export function convertCashInput(value:string, from:CashUnit, to:CashUnit, price:number) {
  if(from===to || value.trim()==="" || !Number.isFinite(price) || price<=0) return value;
  const dollars=cashInDollars(Number(value),from,price);
  return to==="dollars" ? String(dollars) : String(Number((dollars/price*100).toFixed(8)));
}
export type SimpleInputs = { price:number; cash:number; baseRate:number; years:number; holdingYears:number };
export type SimpleSettings = {
  mode:"hypothetical"|"quotes"; maxPoints:number; pmiRate:number; pmiCancelLtv:number; minDownPercent:number;
  pricing:{points:number; adjustment:number}[]; quotes:LenderOffer[];
};
export type SimpleCell = {
  id:string; down:number; points:number; kind:"feasible"|"unaffordable"|"ineligible";
  strategy?:Strategy; reasons:string[]; offers:LenderOffer[];
};
export type SimpleResult = {
  cells:SimpleCell[]; downs:number[]; points:number[]; best:SimpleCell|null; benchmark:Strategy|null;
  strategies:Strategy[]; offers:LenderOffer[]; input:SimpleInputs;
};
export const defaultSimpleSettings:SimpleSettings = {
  mode:"hypothetical",maxPoints:4,pmiRate:0.5,pmiCancelLtv:80,minDownPercent:3,
  pricing:[{points:0,adjustment:0},{points:0.5,adjustment:-0.125},{points:1,adjustment:-0.25},
    {points:1.5,adjustment:-0.3125},{points:2,adjustment:-0.375},
    {points:2.5,adjustment:-0.4375},{points:3,adjustment:-0.5},
    {points:3.5,adjustment:-0.53125},{points:4,adjustment:-0.5625}],quotes:[]
};
export const defaultSimpleInputs:SimpleInputs = {price:450000,cash:100000,baseRate:6.5,years:30,holdingYears:30};
export function simpleOffers(input:SimpleInputs, settings:SimpleSettings):LenderOffer[] {
  if(settings.mode==="quotes") return settings.quotes.filter(q=>q.years===input.years && q.points<=settings.maxPoints)
    .map(q=>({...q,kind:"quote",pmiRate:settings.pmiRate,pmiCancelLtv:settings.pmiCancelLtv}));
  return settings.pricing.map((p,i)=>({
    id:"example-"+i,lender:"Illustrative pricing",name:p.points+" points",kind:"hypothetical" as const,
    annualRate:Math.max(0,input.baseRate+p.adjustment),years:input.years,points:p.points,
    fees:0,credits:0,closingCosts:0,minDownPercent:settings.minDownPercent,
    maxDownPercent:100,maxLtv:100-settings.minDownPercent,pmiRate:settings.pmiRate,pmiCancelLtv:settings.pmiCancelLtv
  })).filter(o=>o.points<=settings.maxPoints);
}
/** Adapt the existing evaluator to cash earmarked for down payment and points.
 * Other closing charges are funded separately. Credits offset those charges first. */
export function simpleEngineInput(i:SimpleInputs, o:LenderOffer):OptimizationInput {
  return {price:i.price,capital:cents(i.cash+Math.max(0,o.fees+o.closingCosts-o.credits)),minDown:0,maxDown:i.price,
    downStep:1,preferredDown:cents(i.price*0.2),lockDown:false,reserves:0,
    monthlyBudget:i.price*2+1,horizonMonths:Math.round(i.holdingYears*12),maxExtra:0,extraStep:1,
    lumpSums:{},investmentRate:0,taxAnnual:0,insuranceAnnual:0,hoaMonthly:0,maintenanceAnnual:0};
}
export function evaluateSimple(i:SimpleInputs, o:LenderOffer, down:number) {
  const engine=simpleEngineInput(i,o);
  if(down>i.cash || engine.capital<0) return {kind:"unaffordable" as const,reason:"Insufficient cash for this allocation."};
  if(down>=i.price && o.points>0) return {kind:"ineligible" as const,reason:"No mortgage remains to purchase points."};
  return evaluateWithReasons(engine,o,down,0);
}
/** Find the largest cent-denominated down payment affordable at the entered points price. */
function maxAffordable(i:SimpleInputs,o:LenderOffer) {
  let lo=0, hi=Math.floor(Math.min(i.price,i.cash)*100);
  const credit=Math.max(0,o.credits-o.fees-o.closingCosts);
  while(lo<hi) {
    const mid=Math.ceil((lo+hi)/2), down=mid/100;
    if(cents(down+Math.max(0,pointsCost(cents(i.price-down),o.points)-credit))<=i.cash) lo=mid;
    else hi=mid-1;
  }
  return lo/100;
}
export function calculateSimple(i:SimpleInputs, settings:SimpleSettings):SimpleResult {
  if(!Number.isFinite(i.price)||i.price<=0||i.price>100000000||!Number.isFinite(i.cash)||i.cash<0||
    !Number.isFinite(i.baseRate)||i.baseRate<0||i.baseRate>100||!Number.isInteger(i.years)||i.years<1||i.years>100||
    !Number.isInteger(i.holdingYears)||i.holdingYears<1||i.holdingYears>100)
    throw new RangeError("Enter a positive price, nonnegative cash, a valid rate and whole years.");
  if(!Number.isFinite(settings.maxPoints)||settings.maxPoints<0||settings.maxPoints>100)
    throw new RangeError("Maximum points must be between 0 and 100.");
  if(settings.mode==="hypothetical" && settings.pricing.some(p=>!Number.isFinite(p.points)||p.points<0||p.points>100||
    !Number.isFinite(p.adjustment))) throw new RangeError("Enter valid rates and point prices.");
  const offers=simpleOffers(i,settings);
  if(!offers.length) throw new RangeError(settings.mode==="quotes" ? "Add a quote for the selected loan term within the points limit." : "Add a pricing offer within the points limit.");
  if(offers.some(o=>!Number.isFinite(o.points)||o.points<0||o.points>100||
    !Number.isFinite(o.annualRate)||o.annualRate<0||o.annualRate>100))
    throw new RangeError("Enter valid rates and point prices.");
  if(offers.length>100) throw new RangeError("Use up to 100 pricing offers.");
  const max=Math.min(i.price,i.cash);
  const step=max/i.price>0.4?0.1:0.05;
  const candidates=[0, i.price*0.2, max];
  for(let p=step;p<max/i.price-1e-9;p+=step) candidates.push(i.price*p);
  for(const o of offers) {
    candidates.push(maxAffordable(i,o));
    // Credits may not exceed charges. Include the boundary where points cover
    // the portion of credits not absorbed by other closing charges.
    if(o.points>0 && o.credits>o.fees+o.closingCosts)
      candidates.push(i.price-(o.credits-o.fees-o.closingCosts)*100/o.points);
    candidates.push(i.price*o.minDownPercent/100, i.price*(100-o.maxLtv)/100);
    if(o.minLtv!==undefined) candidates.push(i.price*(100-o.minLtv)/100);
    if(o.maxDownPercent!==undefined && o.kind==="quote") candidates.push(i.price*o.maxDownPercent/100);
    candidates.push(i.price*(100-o.pmiCancelLtv)/100);
  }
  const downs=[...new Set(candidates.filter(d=>d>=0&&d<=i.price).map(cents))].sort((a,b)=>b-a);
  const points=[...new Set(offers.map(o=>o.points))].sort((a,b)=>a-b);
  const cells:SimpleCell[]=[], strategies:Strategy[]=[];
  for(const down of downs) for(const p of points) {
    const matching=offers.filter(o=>o.points===p);
    let strategy:Strategy|undefined, kind:SimpleCell["kind"]="ineligible";
    const reasons:string[]=[];
    for(const o of matching) {
      const result=evaluateSimple(i,o,down);
      if(result.kind==="feasible") {
        strategies.push(result.strategy);
        if(!strategy||result.strategy.horizonCost<strategy.horizonCost) strategy=result.strategy;
        kind="feasible";
      } else {
        reasons.push(result.reason);
        if(result.kind==="unaffordable"&&kind!=="feasible") kind="unaffordable";
      }
    }
    cells.push({id:JSON.stringify([down,p]),down,points:p,kind,strategy,reasons:[...new Set(reasons)],offers:matching});
  }
  const best=cells.filter(c=>c.strategy).sort((a,b)=>a.strategy!.horizonCost-b.strategy!.horizonCost||a.points-b.points||b.down-a.down)[0]??null;
  const benchmarks=offers.filter(o=>o.points===0).flatMap(o=>{
    const r=evaluateSimple(i,o,cents(i.price*0.2)); return r.kind==="feasible"?[r.strategy]:[];
  }).sort((a,b)=>a.horizonCost-b.horizonCost);
  return {cells,downs,points,best,benchmark:benchmarks[0]??null,strategies,offers,input:i};
}
export function simpleDetails(strategy:Strategy, input:SimpleInputs) {
  return strategyDetails(strategy,{...simpleEngineInput(input,strategy.offer),capital:0});
}
export function benchmarkDifference(selected:Strategy, benchmark:Strategy|null) {
  return benchmark ? cents(benchmark.horizonCost-selected.horizonCost) : null;
}
export function simpleFrontier(result:SimpleResult) { return pareto(result.strategies); }


/** Dollar bins group actual evaluated point costs without synthesizing quotes. */
export function dollarHeatmap(result:SimpleResult) {
  const cost=(cell:SimpleCell)=>pointsCost(cents(result.input.price-cell.down),cell.points);
  const max=Math.max(0,...result.cells.map(cost));
  const raw=Math.max(1,max/5);
  const magnitude=Math.pow(10,Math.floor(Math.log10(raw)));
  const width=Math.ceil(raw/magnitude)*magnitude;
  const count=Math.max(1,Math.ceil(max/width));
  const bins=[{low:0,high:0},...Array.from({length:count},(_,i)=>({low:i*width,high:(i+1)*width}))];
  const index=(amount:number)=>amount===0?0:Math.min(count,Math.ceil(amount/width));
  const groups=new Map<string,SimpleCell[]>();
  for(const cell of result.cells) {
    const key=JSON.stringify([cell.down,index(cost(cell))]);
    groups.set(key,[...(groups.get(key)??[]),cell]);
  }
  return {bins,groups,cost};
}

export type AnalysisHorizon = 5 | 10 | 15 | "full";
/** A holding horizon cannot extend borrowing costs beyond the loan term. */
export function horizonYears(horizon:AnalysisHorizon, term:number) {
  return horizon==="full" ? term : Math.min(horizon,term);
}
/** Compare points with an eligible zero-point offer at the same down payment. */
export function simplePointsBreakEven(strategy:Strategy, result:SimpleResult) {
  if(strategy.offer.points===0) return {kind:"no-points" as const};
  const zero=result.strategies.filter(s=>s.down===strategy.down&&s.offer.points===0)
    .sort((a,b)=>a.horizonCost-b.horizonCost||a.offer.annualRate-b.offer.annualRate)[0];
  if(!zero) return {kind:"unavailable" as const};
  // Compare actual closing cash and payment streams, including offer-specific
  // PMI, fees and credits. The same down payment makes principal comparable.
  const cost=cents(strategy.upfront-zero.upfront);
  let simple:number|null=cost<=0?0:null, economic:number|null=cost<=0?0:null;
  let cumulative=0;
  for(let t=1;t<=Math.max(zero.rows.length,strategy.rows.length);t++) {
    const a=zero.rows[t-1], b=strategy.rows[t-1];
    cumulative+=(a?.payment??0)+(a?.pmi??0)-(b?.payment??0)-(b?.pmi??0);
    const advantage=(a?.balance??0)-(b?.balance??0);
    if(simple===null && cumulative+0.000001>=cost) simple=t;
    if(economic===null && cumulative+advantage+0.000001>=cost) economic=t;
  }
  return {kind:"compared" as const,cost,simple,economic};
}
