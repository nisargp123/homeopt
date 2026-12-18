import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import SimpleCalculator from "../app/simple-calculator";
import { benchmarkDifference, calculateSimple, cashInDollars, convertCashInput, defaultSimpleInputs,
  defaultSimpleSettings, dollarHeatmap, evaluateSimple, horizonYears, simplePointsBreakEven, simpleDetails, simpleOffers, type SimpleSettings } from "./simple-calculator";

const input={price:300000,cash:65000,baseRate:6,years:30,holdingYears:1};
const settings:SimpleSettings={...defaultSimpleSettings,pmiRate:0,minDownPercent:0,
  pricing:[{points:0,adjustment:0},{points:1,adjustment:-0.5}]};
describe("simple calculator",()=>{
  it("renders four primary inputs with collapsed advanced sections",()=>{
    const html=renderToStaticMarkup(createElement(SimpleCalculator));
    const primary=html.match(/<section class="simple-inputs"[^>]*>([\s\S]*?)<\/section>/)?.[1];
    expect(primary).toBeDefined();
    expect(primary?.match(/<(input|select)\b/g)).toHaveLength(4);
    expect(html).toContain("Illustrative pricing");
    expect(defaultSimpleSettings.pricing.map(p=>p.points)).toEqual([0,0.5,1,1.5,2,2.5,3,3.5,4]);
    expect(html).toContain("Best allocation");
    expect(html).toContain('aria-pressed="true">Full loan term');
    expect(html).toContain("Points break-even");
    expect(html).toContain("Cash as percentage of home price");
    expect(html).toContain('<details class="simple-advanced">');
  });
  it("limits evaluated pricing without extrapolating hypothetical or actual offers",()=>{
    const limited=calculateSimple(input,{...defaultSimpleSettings,maxPoints:2.5});
    expect(limited.points).toEqual([0,0.5,1,1.5,2,2.5]);
    const quote={...simpleOffers(input,settings)[1],id:"q",kind:"quote" as const,points:5,annualRate:5.7};
    const quoted={...settings,mode:"quotes" as const,maxPoints:6,quotes:[quote]};
    const result=calculateSimple(input,quoted);
    expect(result.points).toEqual([5]);
    expect(result.offers.map(o=>o.annualRate)).toEqual([5.7]);
    expect(()=>calculateSimple(input,{...quoted,maxPoints:4})).toThrow("within the points limit");
    expect(()=>calculateSimple(input,{...settings,maxPoints:-1})).toThrow();
  });
  it("uses the full term by default and bounds selected horizons to the loan term",()=>{
    expect(defaultSimpleInputs.holdingYears).toBe(defaultSimpleInputs.years);
    expect(horizonYears("full",30)).toBe(30);
    expect(horizonYears(5,30)).toBe(5);
    expect(horizonYears(10,15)).toBe(10);
    expect(horizonYears(15,10)).toBe(10);
    const short=calculateSimple({...input,holdingYears:5},settings);
    const full=calculateSimple({...input,holdingYears:30},settings);
    expect(short.best?.strategy?.horizonCost).not.toBe(full.best?.strategy?.horizonCost);
  });
  it("reports break-even against a comparable zero-point offer",()=>{
    const result=calculateSimple(input,settings);
    const paid=result.strategies.find(s=>s.down===60000&&s.offer.points===1)!;
    const zero=result.strategies.find(s=>s.down===60000&&s.offer.points===0)!;
    const comparison=simplePointsBreakEven(paid,result);
    expect(comparison.kind).toBe("compared");
    if(comparison.kind==="compared") {
      expect(comparison.cost).toBe(2400);
      expect(comparison.economic).toBeGreaterThan(0);
    }
    expect(simplePointsBreakEven(zero,result).kind).toBe("no-points");
    expect(simplePointsBreakEven(paid,{...result,strategies:[paid]}).kind).toBe("unavailable");
  });
  it("bins actual dollar costs without creating offers",()=>{
    const result=calculateSimple(input,settings);
    const view=dollarHeatmap(result);
    expect([...view.groups.values()].flat()).toHaveLength(result.cells.length);
    expect(view.cost(result.cells.find(c=>c.down===60000&&c.points===1)!)).toBe(2400);
    for(const [key,cells] of view.groups) {
      const [,index]=JSON.parse(key) as [number,number];
      for(const cell of cells) {
        const cost=view.cost(cell), bin=view.bins[index];
        expect(cost).toBeLessThanOrEqual(bin.high);
        if(index>0) expect(cost).toBeGreaterThan(bin.low);
      }
    }
  });
  it("converts cash units relative to the home price",()=>{
    expect(cashInDollars(20,"percent",300000)).toBe(60000);
    expect(convertCashInput("60000","dollars","percent",300000)).toBe("20");
    expect(convertCashInput("20","percent","dollars",300000)).toBe("60000");
    expect(cashInDollars(25,"percent",450000)).toBe(112500);
    expect(()=>cashInDollars(-1,"percent",300000)).toThrow();
  });
  it("matches independent 12-month Decimal benchmark costs",()=>{
    const result=calculateSimple(input,settings);
    const offer=result.offers.find(o=>o.points===1)!;
    const selected=evaluateSimple(input,offer,60000);
    expect(selected.kind).toBe("feasible");
    if(selected.kind!=="feasible") return;
    expect(result.benchmark?.horizonCost).toBe(14319.83);
    expect(selected.strategy.horizonCost).toBe(15519.31);
    expect(benchmarkDifference(selected.strategy,result.benchmark)).toBe(-1199.48);
    expect(simpleDetails(selected.strategy,input).pointsCost).toBe(2400);
    expect(benchmarkDifference(selected.strategy,null)).toBeNull();
  });
  it("keeps cash limits and selects the cheapest feasible cell",()=>{
    const result=calculateSimple({...defaultSimpleInputs,cash:100000},defaultSimpleSettings);
    expect(result.best?.strategy).toBeDefined();
    const feasible=result.cells.flatMap(c=>c.strategy?[c.strategy]:[]);
    expect(feasible.every(s=>s.down+simpleDetails(s,result.input).netPoints<=100000.01)).toBe(true);
    expect(result.best?.strategy?.horizonCost).toBe(Math.min(...feasible.map(s=>s.horizonCost)));
    expect(result.cells.some(c=>c.kind==="unaffordable")).toBe(true);
  });
  it("does not extrapolate quotes across loan terms or down payments",()=>{
    const quote={...simpleOffers(input,settings)[1],id:"q",kind:"quote" as const,years:15,
      minDownPercent:20,maxDownPercent:20,maxLtv:80};
    const quoted:SimpleSettings={...settings,mode:"quotes",quotes:[quote]};
    expect(()=>calculateSimple(input,quoted)).toThrow("selected loan term");
    const result=calculateSimple({...input,years:15},quoted);
    expect(result.cells.filter(c=>c.strategy).every(c=>c.down===60000)).toBe(true);
    expect(result.benchmark).toBeNull();
    expect(result.cells.some(c=>c.kind==="ineligible")).toBe(true);
  });
  it("includes quote LTV boundaries and compares actual closing cash for break-even",()=>{
    const base={...simpleOffers(input,settings)[0],kind:"quote" as const,minDownPercent:0,
      maxDownPercent:100,maxLtv:73,minLtv:70};
    const boundaries=calculateSimple(input,{...settings,mode:"quotes",quotes:[base]});
    expect(boundaries.downs).toContain(81000);
    expect(boundaries.downs).toContain(90000);
    const zero={...base,id:"zero",minDownPercent:20,maxDownPercent:20,maxLtv:80,minLtv:0};
    const paid={...zero,id:"paid",points:1,annualRate:5.5,fees:5000};
    const result=calculateSimple(input,{...settings,mode:"quotes",quotes:[zero,paid]});
    const selected=result.strategies.find(s=>s.offer.id==="paid"&&s.down===60000)!;
    const comparison=simplePointsBreakEven(selected,result);
    expect(comparison.kind).toBe("compared");
    if(comparison.kind==="compared") expect(comparison.cost).toBe(7400);
  });
  it("applies excess credits to points when finding the cash boundary",()=>{
    const quote={...simpleOffers(input,settings)[1],id:"credit",kind:"quote" as const,
      minDownPercent:0,maxDownPercent:100,maxLtv:100,credits:1000,fees:0,closingCosts:0};
    const r=calculateSimple(input,{...settings,mode:"quotes",quotes:[quote]});
    const best=r.best?.strategy;
    expect(best).toBeDefined();
    expect(best!.down+Math.max(0,simpleDetails(best!,input).pointsCost-1000)).toBeLessThanOrEqual(input.cash);
    expect(r.downs).toContain(63636.36);
  });
  it("separates closing costs from the earmarked cash budget",()=>{
    const quote={...simpleOffers(input,settings)[0],id:"q",kind:"quote" as const,fees:1000,closingCosts:3000,
      credits:500,minDownPercent:20,maxDownPercent:20,maxLtv:80};
    const evaluated=evaluateSimple(input,quote,60000);
    expect(evaluated.kind).toBe("feasible");
    if(evaluated.kind!=="feasible") return;
    expect(evaluated.strategy.upfront).toBe(63500);
    expect(evaluated.strategy.retained).toBe(5000);
  });
  it("shows no benchmark when 20% or a zero-point offer is unavailable",()=>{
    const result=calculateSimple({...input,cash:30000},settings);
    expect(result.benchmark).toBeNull();
    expect(result.cells.some(c=>c.strategy)).toBe(true);
  });
  it("rejects invalid inputs and pricing",()=>{
    expect(()=>calculateSimple({...input,price:0},settings)).toThrow();
    expect(()=>calculateSimple({...input,holdingYears:0},settings)).toThrow();
    expect(()=>calculateSimple(input,{...settings,pricing:[{points:101,adjustment:0}]})).toThrow();
  });
});
