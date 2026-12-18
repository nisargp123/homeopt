"use client";
import { useState } from "react";
import { summarize } from "../lib/finance/mortgage";
import { simpleFrontier, simplePointsBreakEven, type SimpleResult } from "../lib/simple-calculator";
import type { Strategy } from "../lib/optimizer";

const usd=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
export default function SimpleAnalysis({result,strategy}:{result:SimpleResult;strategy:Strategy}) {
  const [monthly,setMonthly]=useState(false);
  const [extra,setExtra]=useState("250");
  const {input}=result;
  const mortgage={price:input.price,downPayment:strategy.down,annualRate:strategy.offer.annualRate,years:input.years,
    points:strategy.offer.points,pmi:{annualRate:strategy.offer.pmiRate,cancelLtv:strategy.offer.pmiCancelLtv}};
  const amount=Number(extra);
  const base=summarize(mortgage);
  const accelerated=Number.isFinite(amount)&&amount>=0?summarize({...mortgage,extraMonthly:amount}):null;
  const comparison=simplePointsBreakEven(strategy,result);
  const breakEven=comparison.kind==="compared"?comparison:null;
  const frontier=simpleFrontier(result).sort((a,b)=>a.horizonCost-b.horizonCost).slice(0,8);
  const rows=monthly?base.rows:base.rows.filter(r=>r.month%12===0||r.balance===0);
  return <div className="simple-advanced-body simple-analysis">
    <section><h3>Offer comparison</h3><p>Entered pricing at the selected down payment.</p>
      <div className="simple-table-wrap"><table><thead><tr><th>Offer</th><th>Rate</th><th>Points</th><th>Cost</th></tr></thead><tbody>
      {result.strategies.filter(s=>s.down===strategy.down).map(s=><tr key={s.id}><td>{s.offer.name}</td><td>{s.offer.annualRate}%</td><td>{s.offer.points}</td><td>{usd(s.horizonCost)}</td></tr>)}
      </tbody></table></div></section>
    <section><h3>Pareto frontier</h3><p>These allocations balance lower borrowing cost against more unused cash.</p>
      <div className="simple-table-wrap"><table><thead><tr><th>Down</th><th>Points</th><th>Cost</th><th>Cash left</th></tr></thead><tbody>
      {frontier.map(s=><tr key={s.id}><td>{usd(s.down)}</td><td>{s.offer.points}</td><td>{usd(s.horizonCost)}</td><td>{usd(s.retained)}</td></tr>)}
      </tbody></table></div></section>
    <section><div className="simple-section-head"><h3>Amortization</h3><button onClick={()=>setMonthly(!monthly)}>{monthly?"Annual view":"Monthly view"}</button></div>
      <div className="simple-table-wrap simple-schedule"><table><thead><tr><th>{monthly?"Month":"Year"}</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead><tbody>
      {rows.map(r=>{const year=Math.ceil(r.month/12), group=monthly?[r]:base.rows.filter(x=>Math.ceil(x.month/12)===year);
        return <tr key={r.month}><td>{monthly?r.month:year}</td><td>{usd(group.reduce((n,x)=>n+x.principal,0))}</td><td>{usd(group.reduce((n,x)=>n+x.interest,0))}</td><td>{usd(r.balance)}</td></tr>;})}
      </tbody></table></div></section>
    <section><h3>Extra payment analysis</h3><label className="simple-field"><span>Extra principal per month ($)</span><input type="number" min="0" value={extra} onChange={e=>setExtra(e.target.value)}/></label>
      {accelerated&&<p>Estimated lifetime interest savings of {usd(base.interest-accelerated.interest)} and payoff in {accelerated.payoffMonth} months.</p>}</section>
    <section><h3>Points break-even</h3><p>{breakEven ? "Compared with the lowest-cost eligible zero-point offer at the same down payment, including closing cash and PMI. Simple break-even: "+(breakEven.simple===null?"not reached":breakEven.simple+" months")+". Economic break-even: "+(breakEven.economic===null?"not reached":breakEven.economic+" months")+".":comparison.kind==="no-points"?"No points purchased.":"No zero-point offer is available for comparison."}</p></section>
    <section><h3>Methodology</h3><p>Borrowing cost adds interest through the holding period, points, lender fees and PMI, then subtracts lender credits. Principal is excluded. Other closing costs and reserves are funded separately. PMI uses original price and opening balance. Rates and home value stay fixed. The heatmap evaluates discrete down payments and entered point levels.</p>
      <a href="/research">Open the full research workspace →</a></section>
  </div>;
}
