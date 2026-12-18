import { describe, expect, it } from "vitest";
import { buildHeatmap, heatDowns, heatMetricValue, selectHeatOption, strategyDetails } from "./heatmap";
import { evaluateWithReasons, type LenderOffer, type OptimizationInput } from "./index";

const input: OptimizationInput = {
  price:100000,capital:50000,minDown:10000,maxDown:30000,downStep:10000,
  preferredDown:20000,lockDown:false,reserves:5000,monthlyBudget:15000,
  horizonMonths:12,maxExtra:0,extraStep:100,lumpSums:{},investmentRate:0,
  taxAnnual:0,insuranceAnnual:0,hoaMonthly:0,maintenanceAnnual:0
};
const offer: LenderOffer = {
  id:"a",lender:"Bank A",name:"One point",kind:"quote",annualRate:6,years:1,
  points:1,fees:1000,closingCosts:2000,credits:500,minDownPercent:10,
  maxDownPercent:30,maxLtv:90,pmiRate:0.5,pmiCancelLtv:80
};
describe("heatmap candidates and pricing", () => {
  it("includes grid, preferred, PMI threshold and neighboring cents", () => {
    const downs=heatDowns(input,[offer]);
    expect(downs).toEqual(expect.arrayContaining([10000,19999.99,20000,20000.01,30000]));
    expect(heatDowns({...input,lockDown:true},[offer])).toEqual([20000]);
  });
  it("uses actual loan size for dollar coordinates and points cost", () => {
    const map=buildHeatmap(input,[offer],1,0,"dollars");
    expect(map.cells.find(c=>c.down===10000)?.x).toBe(900);
    expect(map.cells.find(c=>c.down===30000)?.x).toBe(700);
    const pts=buildHeatmap(input,[offer],1,0,"points");
    expect(pts.cells.every(c=>c.x===1)).toBe(true);
  });
  it("uses each entered rate schedule without inventing intermediate offers", () => {
    const b={...offer,id:"b",annualRate:5,points:2};
    const map=buildHeatmap(input,[offer,b],1,0,"points");
    expect([...new Set(map.cells.map(c=>c.x))].sort()).toEqual([1,2]);
    const a=map.cells.find(c=>c.down===20000 && c.x===1)!;
    const other=map.cells.find(c=>c.down===20000 && c.x===2)!;
    expect(selectHeatOption(a)?.offer.annualRate).toBe(6);
    expect(selectHeatOption(other)?.offer.annualRate).toBe(5);
  });
  it("separates missing eligibility from unaffordable cash or budget", () => {
    const exact={...offer,minDownPercent:20,maxDownPercent:20};
    const map=buildHeatmap({...input,capital:10000},[exact],1,0,"points");
    expect(map.cells.find(c=>c.down===10000)?.kind).toBe("ineligible");
    expect(map.cells.find(c=>c.down===20000)?.kind).toBe("unaffordable");
    expect(map.cells.find(c=>c.down===20000)?.options[0].result).toMatchObject({kind:"unaffordable",reason:expect.stringContaining("capital")});
    expect(map.lowest).toBeUndefined();
    expect(evaluateWithReasons({...input,monthlyBudget:1},offer,20000,0)).toMatchObject({kind:"unaffordable",reason:expect.stringContaining("budget")});
  });
  it("enforces reserves, down limits and locked payments", () => {
    expect(evaluateWithReasons({...input,capital:25000,reserves:10000},offer,20000,0)).toMatchObject({kind:"unaffordable"});
    expect(evaluateWithReasons({...input,lockDown:true},offer,10000,0)).toMatchObject({kind:"unaffordable"});
    expect(evaluateWithReasons(input,{...offer,maxLtv:70},20000,0)).toMatchObject({kind:"ineligible"});
  });
  it("changes PMI at the exact threshold", () => {
    const below=evaluateWithReasons(input,offer,19999.99,0);
    const at=evaluateWithReasons(input,offer,20000,0);
    expect(below.kind).toBe("feasible"); expect(at.kind).toBe("feasible");
    if(below.kind==="feasible" && at.kind==="feasible") {
      expect(below.strategy.rows[0].pmi).toBeGreaterThan(0);
      expect(at.strategy.rows[0].pmi).toBe(0);
    }
  });
  it("calculates cash to close and borrowing expense separately", () => {
    const result=evaluateWithReasons(input,offer,20000,0);
    expect(result.kind).toBe("feasible");
    if(result.kind!=="feasible") return;
    const s=result.strategy, d=strategyDetails(s,input);
    expect(d.cashToClose).toBe(23300);
    expect(d.retained).toBe(26700);
    const interest=s.rows.reduce((n,r)=>n+r.interest+r.pmi,0);
    expect(s.horizonCost).toBeCloseTo(interest+800+1000-500,2);
    expect(d.loan).toBe(80000);
    expect(d.netPoints+d.netOther+s.down+d.retained).toBeCloseTo(input.capital,2);
  });
  it("allocates credits without negative chart segments", () => {
    const result=evaluateWithReasons(input,{...offer,credits:3500},20000,0);
    if(result.kind!=="feasible") throw new Error("Expected feasible");
    const d=strategyDetails(result.strategy,input);
    expect(d.netPoints).toBe(300); expect(d.netOther).toBe(0);
    expect(result.strategy.down+d.netPoints+d.netOther+d.retained).toBe(input.capital);
  });
  it("identifies the lowest-cost feasible strategy and synchronizes selections", () => {
    const b={...offer,id:"b",lender:"Bank B",annualRate:4};
    const map=buildHeatmap(input,[offer,b],1,0,"points");
    const cell=map.cells.find(c=>c.id===map.lowestCell)!;
    const best=selectHeatOption(cell)!;
    expect(best.id).toBe(map.lowest?.id);
    expect(best.offer.id).toBe("b");
    const alternate=selectHeatOption(cell,"a")!;
    const details=strategyDetails(alternate,input);
    expect(details.borrowingCost).toBe(alternate.horizonCost);
    expect(details.debt).toBe(alternate.rows.at(-1)?.balance);
    expect(heatMetricValue(alternate,"retained")).toBe(alternate.retained);
    expect(selectHeatOption(cell,"missing")).toBeNull();
  });
  it("rejects oversized grids and handles empty offers", () => {
    expect(()=>heatDowns({...input,downStep:1},[offer])).toThrow();
    expect(buildHeatmap(input,[],1,0,"points").cells).toEqual([]);
  });
});
