import { describe, expect, it } from "vitest";
import { amortize, balanceAt, cashToClose, compareCapital, downPayment, evaluateOffers, financingNpv, monthlyPayment, payoffDate, pointsBreakEven, pointsCost, summarize, type Mortgage } from "./mortgage";
const base: Mortgage = { price: 375000, downPayment: 75000, annualRate: 6, years: 30 };
describe("independent payment references", () => {
  // Decimal arithmetic at 45 digits: 300000*.005/(1-1.005^-360)
  it("matches the 6% reference payment and first installment", () => {
    expect(monthlyPayment(300000, 6, 360)).toBe(1798.65);
    expect(amortize(base)[0]).toMatchObject({ interest: 1500, principal: 298.65, balance: 299701.35 });
  });
  it("handles zero interest and final cent adjustments", () => {
    const s = summarize({ price: 200000, downPayment: 0, annualRate: 0, years: 20 });
    expect(s.payment).toBe(833.33); expect(s.interest).toBe(0);
    expect(s.principal).toBe(200000); expect(s.rows.at(-1)?.balance).toBe(0);
    expect(s.rows.at(-1)?.principal).toBe(834.13);
  });
  it("matches the independent decimal schedule", () => {
    const s = summarize(base);
    expect(s.rows[11].balance).toBe(296316);
    expect(s.rows[359]).toMatchObject({principal:1791.13,interest:8.96,balance:0});
    expect(s.interest).toBe(347515.44);
  });
  it("matches a one-year 12% reference", () => {
    expect(monthlyPayment(100000, 12, 12)).toBe(8884.88);
    expect(amortize({price:100000,downPayment:0,annualRate:12,years:1})[0].principal).toBe(7884.88);
  });
});
describe("reconciliation", () => {
  it.each([0, 0.01, 3.25, 6, 18, 100])("reconciles at %s percent", annualRate => {
    const s = summarize({...base,annualRate,extraMonthly:123.45,lumpSums:{12:10000,30:1000000}});
    expect(s.principal+s.extra).toBeCloseTo(s.loan, 2);
    expect(s.payments).toBeCloseTo(s.loan+s.interest, 2);
    expect(s.rows.every(r => r.balance >= 0 && r.balance <= r.opening)).toBe(true);
    for (const r of s.rows) expect(r.opening-r.principal-r.extra).toBeCloseTo(r.balance, 2);
    expect(s.rows.at(-1)?.balance).toBe(0);
  });
  it("caps extra payments and stops at payoff", () => {
    const s = summarize({...base,extraMonthly:1000000});
    expect(s.payoffMonth).toBe(1); expect(s.principal+s.extra).toBe(300000);
    expect(s.interest).toBe(1500);
  });
  it("supports cash purchase and balance lookups", () => {
    expect(amortize({...base,downPayment:base.price})).toEqual([]);
    expect(balanceAt([], 1, 0)).toBe(0);
    const rows=amortize(base); expect(balanceAt(rows,0,300000)).toBe(300000);
    expect(balanceAt(rows,999,300000)).toBe(0);
  });
});
describe("costs and comparisons", () => {
  it("converts down payments and points and calculates closing cash", () => {
    expect(downPayment(375000,20,"percent")).toEqual({dollars:75000,percent:20});
    expect(downPayment(375000,75000,"dollars").percent).toBe(20);
    expect(pointsCost(300000,1.25)).toBe(3750);
    expect(cashToClose({...base,points:1.25,closingCosts:5000,prepaidItems:1000})).toBe(84750);
  });
  it("applies carrying costs and cancels PMI at opening LTV", () => {
    const rows=amortize({price:100000,downPayment:10000,annualRate:0,years:1,taxAnnual:1200,insuranceAnnual:600,maintenanceAnnual:1200,hoaMonthly:50,pmi:{annualRate:1,cancelLtv:80}});
    expect(rows[0].pmi).toBe(75); expect(rows[0].housing).toBe(7875);
    expect(rows[1].pmi).toBe(75); expect(rows[2].pmi).toBe(0);
    expect(amortize({...base,downPayment:0,pmi:{annualRate:1,cancelLtv:80,maxMonths:2}})[2].pmi).toBe(0);
  });
  it("discounts monthly cash flows", () => {
    expect(financingNpv(100,[101],12)).toBe(200);
    expect(financingNpv(100,[100,100],0)).toBe(300);
  });
  it("compares identical capital and includes terminal balances", () => {
    const offer={name:"Quote",annualRate:5.5,points:1};
    const c=compareCapital(base,offer,1,0);
    expect(c.cost).toBe(3000);
    expect(c.pointsNpv).toBeCloseTo(75000+3000+monthlyPayment(300000,5.5,360)+amortize({...base,annualRate:5.5})[0].balance,2);
    expect(c.downNpv).toBeCloseTo(78000+monthlyPayment(297000,6,360)+amortize({...base,downPayment:78000})[0].balance,2);
    expect(evaluateOffers(base,[offer,offer],12,4)).toHaveLength(2);
  });
  it("reports break-even and no break-even", () => {
    const same={name:"Same",annualRate:6,points:1};
    expect(pointsBreakEven(base,same,0)).toEqual({cost:3000,simple:null,economic:null});
    expect(pointsBreakEven(base,{...same,points:0},4)).toEqual({cost:0,simple:0,economic:0});
    const lower=pointsBreakEven(base,{...same,annualRate:5},4);
    expect(lower.simple).not.toBeNull(); expect(lower.economic).not.toBeNull();
  });
});
describe("validation and dates", () => {
  it("rejects invalid values", () => {
    expect(()=>monthlyPayment(-1,5,12)).toThrow();
    expect(()=>monthlyPayment(1,NaN,12)).toThrow();
    expect(()=>monthlyPayment(1,5,0)).toThrow();
    expect(()=>downPayment(100,101,"percent")).toThrow();
    expect(()=>amortize({...base,downPayment:400000})).toThrow();
    expect(()=>amortize({...base,years:1.5})).toThrow();
    expect(()=>amortize({...base,pmi:{annualRate:1,cancelLtv:0}})).toThrow();
    expect(()=>amortize({...base,lumpSums:{0:10}})).toThrow();
    expect(()=>compareCapital(base,{name:"x",annualRate:5,points:101},12,4)).toThrow();
    expect(()=>financingNpv(0,[-1],4)).toThrow();
  });
  it("clamps month-end dates and rejects invalid dates", () => {
    expect(payoffDate("2028-01-31",2)).toBe("2028-02-29");
    expect(payoffDate("2027-01-31",3)).toBe("2027-03-31");
    expect(()=>payoffDate("2027-02-30",1)).toThrow();
  });
});

describe("audited cent and PMI boundaries",()=>{
  it("rounds half-cent charges consistently",()=>{
    expect(pointsCost(363636,1)).toBe(3636.36);
    const rows=amortize({price:450000,downPayment:86364,annualRate:6.25,years:15,pmi:{annualRate:.5,cancelLtv:80}});
    expect(rows.filter(r=>r.pmi>0)).toHaveLength(3);
    expect(rows[0].pmi).toBe(151.52);
  });
  it("does not charge PMI when opening balance is exactly at the threshold",()=>{
    const rows=amortize({price:450000.35,downPayment:90000.07,annualRate:12,years:1,
      pmi:{annualRate:.25,cancelLtv:80}});
    expect(rows[0].pmi).toBe(0);
  });
  it("reproduces the cent-rounded 15-year reference",()=>{
    const a=summarize({price:450000,downPayment:90000,annualRate:6.5,years:15,pmi:{annualRate:.5,cancelLtv:80}});
    const b=summarize({price:450000,downPayment:86363.64,annualRate:6.25,years:15,points:1,pmi:{annualRate:.5,cancelLtv:80}});
    expect(a.payment).toBe(3135.99); expect(a.interest).toBe(204477.16);
    expect(b.payment).toBe(3117.90); expect(b.interest).toBe(197586.02);
    expect(b.pmi).toBe(454.56); expect(b.cashToClose).toBe(90000);
  });
});
