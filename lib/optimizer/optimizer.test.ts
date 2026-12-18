import { describe, expect, it } from "vitest";
import { optimize, pareto, type OptimizationInput, type LenderOffer } from "./index";

const input: OptimizationInput = {
  price: 300000, capital: 90000, minDown: 60000, maxDown: 60000,
  downStep: 1000, preferredDown: 60000, lockDown: true, reserves: 10000,
  monthlyBudget: 2500, horizonMonths: 12, maxExtra: 0, extraStep: 100,
  lumpSums: {}, investmentRate: 0, taxAnnual: 0, insuranceAnnual: 0,
  hoaMonthly: 0, maintenanceAnnual: 0,
};
const offer: LenderOffer = {
  id: "a", lender: "Bank A", name: "Fixed", kind: "quote", annualRate: 6,
  years: 30, points: 1, credits: 1000, fees: 2000, closingCosts: 0,
  minDownPercent: 20, maxLtv: 100, pmiRate: 0, pmiCancelLtv: 80,
};
describe("optimizer reference and constraints", () => {
  it("matches independent 45-digit Decimal reference", () => {
    const [s] = optimize(input, [offer], "horizonCost");
    expect(s).toBeDefined();
    expect(s.upfront).toBeCloseTo(63400, 2);
    expect(s.retained).toBeCloseTo(26600, 2);
    expect(s.rows[0].housing).toBeCloseTo(1438.92, 2);
    expect(s.debt).toBeCloseTo(237052.79, 2);
    expect(s.horizonCost).toBeCloseTo(17719.83, 2);
  });
  it("rejects insufficient reserves, budget and lender eligibility", () => {
    expect(optimize({...input, capital:70000}, [offer], "horizonCost")).toHaveLength(0);
    expect(optimize({...input, monthlyBudget:1000}, [offer], "horizonCost")).toHaveLength(0);
    expect(optimize(input, [{...offer,minDownPercent:25}], "horizonCost")).toHaveLength(0);
    expect(optimize(input, [{...offer,maxLtv:75}], "horizonCost")).toHaveLength(0);
  });
  it("locks the preferred down payment", () => {
    const strategies = optimize({...input,minDown:30000,maxDown:90000,preferredDown:65000}, [{...offer,kind:"hypothetical"}], "horizonCost");
    expect(strategies.length).toBeGreaterThan(0);
    expect(strategies.every(s => s.down === 65000)).toBe(true);
  });
  it("charges points on loan principal and subtracts credits", () => {
    const [a] = optimize(input,[offer],"horizonCost");
    const [b] = optimize(input,[{...offer,credits:2000}],"horizonCost");
    expect(a.upfront-b.upfront).toBeCloseTo(1000,2);
    expect(a.horizonCost-b.horizonCost).toBeCloseTo(1000,2);
  });
  it("applies PMI above the threshold", () => {
    const [a] = optimize(input,[{...offer,pmiRate:1,pmiCancelLtv:75}],"horizonCost");
    const [b] = optimize(input,[{...offer,pmiRate:1,pmiCancelLtv:85}],"horizonCost");
    expect(a.rows[0].pmi-b.rows[0].pmi).toBeCloseTo(200,2);
  });
  it("ranks by objective and accounts for remaining debt", () => {
    const options = optimize(input,[offer,{...offer,id:"b",annualRate:5,points:0}],"horizonCost");
    expect(options[0].offer.id).toBe("b");
    expect(options[0].horizonCost).toBeLessThan(options[1].horizonCost);
    expect(options[0].debt).toBeGreaterThan(0);
  });
  it("supports early payoff and bounded extra principal", () => {
    const options=optimize({...input,maxExtra:1000,extraStep:1000,lumpSums:{2:5000}} ,[offer],"payoff");
    expect(options[0].payoffMonths).toBeLessThan(360);
    expect(options[0].extra).toBe(1000);
    expect(options[0].rows.at(-1)?.balance).toBe(0);
  });
  it("handles empty offers and equal outcomes", () => {
    expect(optimize(input,[],"wealth")).toEqual([]);
    const options=optimize(input,[offer,{...offer,id:"b"}],"horizonCost");
    expect(pareto(options).length).toBeGreaterThan(0);
  });
  it("does not count principal as borrowing expense", () => {
    const [s]=optimize(input,[{...offer,annualRate:0,points:0,fees:0,credits:0}],"horizonCost");
    expect(s.horizonCost).toBe(0);
    expect(s.lifetimeCost).toBe(0);
  });
});
describe("Pareto efficiency", () => {
  it("removes dominated outcomes and retains trade-offs", () => {
    const [base] = optimize(input,[offer],"horizonCost");
    const strategies = [
      {...base,id:"a",horizonCost:100,retained:100},
      {...base,id:"b",horizonCost:90,retained:80},
      {...base,id:"c",horizonCost:110,retained:90},
      {...base,id:"d",horizonCost:100,retained:70},
    ];
    expect(pareto(strategies).map(s=>s.id).sort()).toEqual(["a","b"]);
  });
  it("handles equal cost with different liquidity", () => {
    const [base] = optimize(input,[offer],"horizonCost");
    const result=pareto([{...base,id:"low",horizonCost:10,retained:20},
      {...base,id:"high",horizonCost:10,retained:30}]);
    expect(result.map(s=>s.id)).toEqual(["high"]);
  });
  it("does not discard every identical outcome", () => {
    const [base] = optimize(input,[offer],"horizonCost");
    expect(pareto([{...base,id:"one"},{...base,id:"two"}]).length).toBeGreaterThan(0);
  });
});

describe("boundary accounting", () => {
  it("includes exact quoted down payments between grid points", () => {
    const s=optimize({...input,lockDown:false,minDown:30000,maxDown:80000,downStep:10000},
      [{...offer,minDownPercent:21.5}],"horizonCost");
    expect(s).toHaveLength(1);
    expect(s[0].down).toBe(64500);
  });
  it("respects quote upper bounds and rejects excessive credits", () => {
    const s=optimize({...input,lockDown:false,minDown:30000,maxDown:80000},
      [{...offer,maxDownPercent:21}],"horizonCost");
    expect(s.every(x=>x.down>=60000 && x.down<=63000)).toBe(true);
    expect(optimize(input,[{...offer,credits:100000}],"horizonCost")).toHaveLength(0);
  });
  it("rejects lump sums that consume required reserves", () => {
    expect(optimize({...input,lumpSums:{1:30000}},[offer],"horizonCost")).toHaveLength(0);
    expect(optimize({...input,lumpSums:{1:5000}},[offer],"horizonCost")).toHaveLength(1);
  });
  it("accounts for unused budget and debt at zero investment return", () => {
    const [s]=optimize(input,[offer],"wealth");
    const paid=s.rows.slice(0,12).reduce((n,r)=>n+r.housing,0);
    expect(s.investments).toBeCloseTo(s.retained+12*input.monthlyBudget-paid,2);
    expect(s.wealth).toBeCloseTo(input.price-s.debt+s.investments,2);
    expect(s.debt).toBe(s.rows[11].balance);
  });
  it("keeps distinct equal outcomes while removing duplicate IDs", () => {
    const [s]=optimize(input,[offer],"horizonCost");
    expect(pareto([s,s,{...s,id:"other"}])).toHaveLength(2);
  });
  it("rejects invalid grid parameters", () => {
    expect(()=>optimize({...input,downStep:0},[offer],"wealth")).toThrow();
    expect(()=>optimize(input,[offer,offer],"wealth")).toThrow();
  });
});

describe("monthly payment objective", () => {
  it("ranks required housing independently of voluntary extra payments", () => {
    const strategies = optimize({...input,maxExtra:1000,extraStep:1000},[offer],"monthlyPayment");
    expect(strategies).toHaveLength(2);
    expect(strategies[0].requiredMonthly).toBe(strategies[1].requiredMonthly);
    const extra = strategies.find(s=>s.extra===1000)!;
    expect(extra.monthly).toBeGreaterThanOrEqual(extra.requiredMonthly+1000);
  });
});

it("matches pairwise Pareto dominance on reproducible cent-valued outcomes",()=>{
  const base=optimize(input,[offer],"horizonCost")[0];
  let seed=1234567;
  const random=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const sample=Array.from({length:200},(_,i)=>({...base,id:String(i),
    horizonCost:Math.floor(random()*30)/100,retained:Math.floor(random()*30)/100}));
  const expected=sample.filter(b=>!sample.some(a=>a.id!==b.id &&
    a.horizonCost<=b.horizonCost && a.retained>=b.retained &&
    (a.horizonCost<b.horizonCost || a.retained>b.retained)));
  expect(pareto(sample).map(s=>s.id).sort()).toEqual(expected.map(s=>s.id).sort());
});
