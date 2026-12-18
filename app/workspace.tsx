"use client";
import { useState } from "react";
import Dashboard from "./dashboard";
import AllocationHeatmap from "./allocation-heatmap";
import { optimize, pareto, evaluate, type OptimizationInput, type LenderOffer, type Objective, type Strategy } from "../lib/optimizer";
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid, ScatterChart, Scatter } from "recharts";
import { pointsBreakEven, pointsCost, summarize } from "../lib/finance/mortgage";

const defaults: OptimizationInput = {price:450000,capital:115000,minDown:45000,maxDown:90000,downStep:5000,preferredDown:75000,lockDown:false,reserves:15000,monthlyBudget:4500,horizonMonths:84,maxExtra:500,extraStep:250,lumpSums:{},investmentRate:4,taxAnnual:5400,insuranceAnnual:1500,hoaMonthly:0,maintenanceAnnual:4500};
const demo: LenderOffer[] = [
  {id:"1",lender:"Example lender A",name:"Standard",kind:"hypothetical",annualRate:6.5,years:30,points:0,credits:0,fees:1500,closingCosts:4500,minDownPercent:10,maxDownPercent:20,maxLtv:97,pmiRate:0.5,pmiCancelLtv:80},
  {id:"2",lender:"Example lender B",name:"Points",kind:"hypothetical",annualRate:6.125,years:30,points:1,credits:0,fees:1500,closingCosts:4500,minDownPercent:10,maxDownPercent:20,maxLtv:97,pmiRate:0.5,pmiCancelLtv:80}
];
const usd=(n:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(n);
const objectives: [Objective,string][]=[["horizonCost","Lowest cost during ownership"],["lifetimeCost","Lowest lifetime borrowing cost"],["monthlyPayment","Lowest required monthly payment"],["liquidity","Maximum retained cash"],["payoff","Fastest payoff"],["wealth","Maximum projected wealth"]];
const labels: [keyof OptimizationInput,string][]=[["price","Home price"],["capital","Available capital"],["preferredDown","Preferred down payment"],["minDown","Minimum down payment"],["maxDown","Maximum down payment"],["reserves","Minimum cash reserves"],["monthlyBudget","Monthly housing budget"],["horizonMonths","Expected duration (months)"],["maxExtra","Maximum extra / month"],["investmentRate","Assumed annual investment return (%)"],["taxAnnual","Annual property taxes"],["insuranceAnnual","Annual insurance"],["hoaMonthly","Monthly HOA"],["maintenanceAnnual","Annual maintenance"],["downStep","Down payment grid step"],["extraStep","Extra payment grid step"]];
const offerFields: [keyof LenderOffer,string][]=[["annualRate","Interest rate (%)"],["years","Term (years)"],["points","Discount points (%)"],["credits","Lender credits ($)"],["closingCosts","Other closing costs ($)"],["minDownPercent","Minimum quoted down (%)"],["maxDownPercent","Maximum quoted down (%)"],["maxLtv","Maximum LTV (%)"],["pmiRate","Annual PMI (%)"],["pmiCancelLtv","PMI cancellation LTV (%)"]];
export default function Workspace(){
 const [legacy,setLegacy]=useState(false);
 const [input,setInput]=useState(defaults);
 const [offers,setOffers]=useState(demo);
 const [origination,setOrigination]=useState<Record<string,number>>({"1":1500,"2":1500});
 const [otherFees,setOtherFees]=useState<Record<string,number>>({});
 const [objective,setObjective]=useState<Objective>("horizonCost");
 const [snapshot,setSnapshot]=useState<OptimizationInput>(defaults);
 const [snapshotOffers,setSnapshotOffers]=useState<LenderOffer[]>(demo);
 const [heatSelection,setHeatSelection]=useState<Strategy|null>(null);
 const [results,setResults]=useState<Strategy[]|null>(()=>optimize(defaults,demo,"horizonCost"));
 const [selected,setSelected]=useState(0);
 const [error,setError]=useState("");
 const [lumps,setLumps]=useState<{month:string;amount:string}[]>([]);
 const [page,setPage]=useState(0);
 const [efficientOnly,setEfficientOnly]=useState(false);
 const [pinned,setPinned]=useState<Strategy|null>(null);
 const [rankedObjective,setRankedObjective]=useState<Objective>("horizonCost");
 const [referenceRate,setReferenceRate]=useState("6.5");
 const [monthly,setMonthly]=useState(false);
 const [dirty,setDirty]=useState(false);
 function change(k:keyof OptimizationInput,v:number){setInput(p=>({...p,[k]:v}));setDirty(true)}
 function editOffer(i:number,k:keyof LenderOffer,v:string|number){setOffers(p=>p.map((o,j)=>j===i?{...o,[k]:v}:o));setDirty(true)}
 function run(){try{
  const lumpSums:Record<number,number>={};
  for(const l of lumps){
   const month=Number(l.month), amount=Number(l.amount);
   if(!l.month||!l.amount||!Number.isInteger(month)||month<1||month>1200||!Number.isFinite(amount)||amount<0) throw new Error("Enter valid lump-sum months and amounts.");
   lumpSums[month]=(lumpSums[month]??0)+amount;
  }
  const args={...input,lumpSums};
  const r=optimize(args,offers,objective);setSnapshot(args);setSnapshotOffers(offers);setHeatSelection(null);setResults(r);setSelected(0);setPage(0);setPinned(null);setRankedObjective(objective);setError("");setDirty(false);
 }catch(e){setError(e instanceof Error?e.message:"Check inputs.");setResults(null);setHeatSelection(null)}}
 const chosen=heatSelection ?? results?.[selected] ?? null;
 const analysis=chosen?(()=>{
   try {
    const base={price:snapshot.price,downPayment:chosen.down,annualRate:Number(referenceRate),years:chosen.offer.years,pmi:{annualRate:chosen.offer.pmiRate,cancelLtv:chosen.offer.pmiCancelLtv},extraMonthly:chosen.extra,lumpSums:snapshot.lumpSums};
    const noExtra=summarize({...base,annualRate:chosen.offer.annualRate,extraMonthly:0,lumpSums:{}});
    const withExtra=summarize({...base,annualRate:chosen.offer.annualRate});
    const be=referenceRate===""?null:pointsBreakEven(base,{name:chosen.offer.name,annualRate:chosen.offer.annualRate,points:chosen.offer.points},snapshot.investmentRate);
    const zero=evaluate({...snapshot,investmentRate:0},chosen.offer,chosen.down,chosen.extra);
    return {be,zeroWealth:zero?.wealth,savings:noExtra.interest-withExtra.interest,months:noExtra.payoffMonth-withExtra.payoffMonth};
   } catch {return null;}
 })():null;
 const frontier=results?pareto(results):[];
 const ids=new Set(frontier.map(s=>s.id));
 const plot=(results??[]).filter((_,i)=>i%Math.max(1,Math.ceil((results?.length??0)/500))===0);
 const visible=(results??[]).map((s,i)=>({s,i})).filter(({s})=>!efficientOnly||ids.has(s.id));
 const metric=(s:Strategy)=>({
  horizonCost:usd(s.horizonCost)+" ownership borrowing cost",
  lifetimeCost:usd(s.lifetimeCost)+" lifetime borrowing cost",
  monthlyPayment:usd(s.requiredMonthly)+" initial required housing",
  liquidity:usd(s.retained)+" retained cash",
  payoff:s.payoffMonths+" months to payoff",
  wealth:usd(s.wealth)+" projected wealth"
 })[rankedObjective];
 const addOffer=()=>{setOffers(p=>[...p,{...demo[0],id:crypto.randomUUID(),lender:"",name:"New offer"}]);setDirty(true)};
 if(legacy)return <><button className="secondary" onClick={()=>setLegacy(false)}>← Capital optimizer</button><Dashboard/></>;
 return <div className="mvp">
 <header className="mvp-header"><div className="mvp-logo">H</div><div><b>HomeOpt</b><small>FINANCING RESEARCH</small></div><button className="secondary" onClick={()=>setLegacy(true)}>Loan calculator</button></header>
 <main className="mvp-main"><div className="eyebrow">HOME BUYER WORKSPACE</div><h1>Plan your financing</h1><p className="muted">Compare real lender quotes and find a feasible use of your available cash.</p>
 {results && <AllocationHeatmap key={chosen?.offer.years ?? "none"} input={snapshot} offers={snapshotOffers} selected={chosen}
   onSelect={s=>setHeatSelection(s)}/>}
 <div className="mvp-layout"><div className="mvp-form">
 <section className="panel mvp-card"><div className="eyebrow">STEP 01</div><h2>Financial constraints</h2><div className="mvp-fields">
 {labels.map(([k,label])=><label className="field" key={k}><span>{label}</span><input type="number" min="0" step="any" value={Number(input[k])} onChange={e=>change(k,Number(e.target.value))}/></label>)}
 </div><label className="check"><input type="checkbox" checked={input.lockDown} onChange={e=>{setInput(p=>({...p,lockDown:e.target.checked}));setDirty(true)}}/> Lock preferred down payment</label>
 {lumps.map((l,i)=><div className="mvp-fields" key={i}>
 <label className="field"><span>Lump sum ($)</span><input type="number" min="0" value={l.amount} onChange={e=>{setLumps(p=>p.map((x,j)=>j===i?{...x,amount:e.target.value}:x));setDirty(true)}}/></label>
 <label className="field"><span>Payment month</span><input type="number" min="1" value={l.month} onChange={e=>{setLumps(p=>p.map((x,j)=>j===i?{...x,month:e.target.value}:x));setDirty(true)}}/></label>
 <button className="secondary" onClick={()=>{setLumps(p=>p.filter((_,j)=>i!==j));setDirty(true)}}>Remove</button></div>)}
 <button className="secondary" onClick={()=>{setLumps(p=>[...p,{month:"12",amount:"0"}]);setDirty(true)}}>+ Schedule lump sum</button></section>
 <section className="panel mvp-card"><div className="eyebrow">STEP 02</div><h2>Lender offers</h2><p className="muted">Replace example scenarios with actual quotes. Each quote applies only within its stated eligibility limits. For an exact quote, enter the same minimum and maximum down payment percentages.</p>
 {offers.map((o,i)=><details className="offer-card" key={o.id} open={i===0?true:undefined}><summary>{o.lender||"Unnamed lender"} · {o.name} <em>{o.kind}</em></summary>
 <div className="mvp-fields"><label className="field"><span>Lender</span><input value={o.lender} onChange={e=>editOffer(i,"lender",e.target.value)}/></label>
 <label className="field"><span>Offer name</span><input value={o.name} onChange={e=>editOffer(i,"name",e.target.value)}/></label>
 <label className="field"><span>Quote type</span><select value={o.kind} onChange={e=>{const kind=e.target.value as LenderOffer["kind"];setOffers(p=>p.map((x,j)=>j===i?{...x,kind,maxDownPercent:kind==="quote"?x.minDownPercent:x.maxDownPercent}:x));setDirty(true)}}><option value="quote">Actual quote</option><option value="hypothetical">Hypothetical</option></select></label>
 <label className="field"><span>Origination fees ($)</span><input type="number" min="0" value={origination[o.id]??o.fees} onChange={e=>{const v=Number(e.target.value);setOrigination(p=>({...p,[o.id]:v}));editOffer(i,"fees",v+(otherFees[o.id]??0))}}/></label>
 <label className="field"><span>Other lender fees ($)</span><input type="number" min="0" value={otherFees[o.id]??0} onChange={e=>{const v=Number(e.target.value);setOtherFees(p=>({...p,[o.id]:v}));editOffer(i,"fees",v+(origination[o.id]??o.fees))}}/></label>
 {offerFields.map(([k,label])=><label className="field" key={k}><span>{label}</span><input type="number" min="0" step="any" value={String(o[k])} onChange={e=>{const v=Number(e.target.value);if(k==="minDownPercent"&&o.kind==="quote"&&o.maxDownPercent===o.minDownPercent){setOffers(p=>p.map((x,j)=>j===i?{...x,minDownPercent:v,maxDownPercent:v}:x));setDirty(true)}else editOffer(i,k,v)}}/></label>)}</div>
 <button className="secondary" onClick={()=>{setOffers(p=>p.filter(x=>x.id!==o.id));setDirty(true)}}>Remove offer</button></details>)}
 <button className="secondary" onClick={addOffer}>+ Add lender offer</button></section>
 <section className="panel mvp-card"><div className="eyebrow">STEP 03</div><h2>Choose your goal</h2><select aria-label="Optimization objective" value={objective} onChange={e=>{setObjective(e.target.value as Objective);setDirty(true)}}>{objectives.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><button className="primary" onClick={run}>Run optimization</button>{error&&<p role="alert">{error}</p>}</section>
 </div>
 <div className="mvp-output">
 {!results&&<section className="panel mvp-card"><div className="eyebrow">STRATEGY RESULTS</div><h2>Ready to compare</h2><p>Enter your constraints and offers, then run optimization to see feasible strategies.</p></section>}
 
 {results&&<><section className="panel mvp-card"><div className="eyebrow">STRATEGY RESULTS</div><h2>{results.length? "Recommended strategies":"No feasible strategies"}</h2><p className="muted">{dirty?"Inputs changed. Run optimization again to update results.":results.length?"Ranked by your selected goal.":"Try adjusting cash, eligibility or monthly budget."}</p>
 <label className="check"><input type="checkbox" checked={efficientOnly} onChange={e=>{setEfficientOnly(e.target.checked);setPage(0)}}/> Efficient strategies only</label>
 <div className="result-list">{visible.slice(page*20,page*20+20).map(({s,i})=><button className={chosen?.id===s.id?"chosen":""} key={s.id} onClick={()=>{setSelected(i);setHeatSelection(null);}}><b>{s.offer.lender} · {s.offer.name} · {s.offer.kind === "quote" ? "Actual quote" : "Hypothetical"}</b><span>{usd(s.down)} down · {usd(s.extra)} extra/month {ids.has(s.id)?" · Efficient":""}</span><strong>{metric(s)}</strong></button>)}</div>
 <div className="schedule-actions"><button className="secondary" disabled={page===0} onClick={()=>setPage(p=>p-1)}>Previous</button><span>{visible.length? page+1:0} / {Math.ceil(visible.length/20)} pages · {visible.length} strategies</span><button className="secondary" disabled={(page+1)*20>=visible.length} onClick={()=>setPage(p=>p+1)}>Next</button></div>
 </section>
 {chosen&&<><section className="panel mvp-card"><div className="eyebrow">SELECTED STRATEGY</div><h2>Capital allocation</h2><button className="secondary" onClick={()=>setPinned(chosen)}>Pin for comparison</button>
 {pinned!==null&&<div className="comparison-row"><span>Pinned {pinned.offer.lender} · {usd(pinned.down)} down</span><b>{metric(pinned)} · {usd(pinned.upfront)} upfront · {usd(pinned.debt)} debt</b><button className="secondary" onClick={()=>setPinned(null)}>Clear</button></div>}<div className="mvp-stats">{[["Upfront cash",usd(chosen.upfront)],["Retained cash",usd(chosen.retained)],["Peak monthly housing incl. extra",usd(chosen.monthly)],["Payoff",chosen.payoffMonths+" months"],["Debt at horizon",usd(chosen.debt)],["Projected investments",usd(chosen.investments)],["Projected wealth",usd(chosen.wealth)],["Lifetime borrowing cost",usd(chosen.lifetimeCost)]].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div><div className="breakdown">{[
 ["Down payment",chosen.down],["Discount points",pointsCost(snapshot.price-chosen.down,chosen.offer.points)],
 ["Lender fees",chosen.offer.fees],["Other closing costs",chosen.offer.closingCosts],
 ["Lender credits",-chosen.offer.credits],["Retained cash",chosen.retained]
 ].map(([label,value])=><div key={label}><span>{label}</span><b>{usd(Number(value))}</b></div>)}</div>
 <p className="muted">Retained cash is available after closing. Projected wealth depends on the assumed return and is not guaranteed.</p></section>
 <section className="panel mvp-card"><div className="eyebrow">ADVANCED ANALYSIS</div><h2>Liquidity trade-offs</h2><p className="muted">Efficient strategies offer the lowest borrowing cost for their level of retained cash. The plot samples feasible strategies when there are more than 500. Select a strategy above to inspect it.</p>
 <div className="mvp-chart"><ResponsiveContainer width="100%" height="100%"><ScatterChart><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="retained" name="Retained cash" tickFormatter={n=>usd(Number(n))}/><YAxis dataKey="horizonCost" name="Borrowing cost" tickFormatter={n=>usd(Number(n))} width={80}/><Tooltip formatter={n=>usd(Number(n))}/><Scatter data={plot} fill="#a4b5ad"/><Scatter data={frontier} fill="#167e83"/></ScatterChart></ResponsiveContainer></div>
 <details><summary>Why this strategy?</summary><p>{ids.has(chosen.id)?"No feasible strategy has both lower or equal cost and higher or equal retained cash with a strict improvement.":"Another feasible strategy improves cost or liquidity without worsening the other."}</p></details></section>
 <section className="panel mvp-card"><h2>Payoff and opportunity cost</h2><p>At the entered return, projected wealth is {usd(chosen.wealth)}. At 0% it is {analysis?.zeroWealth == null ? "infeasible" : usd(analysis.zeroWealth)}. Returns are uncertain.</p><p className="muted">Extra principal is {usd(chosen.extra)} per month. Extra payments save approximately {usd(analysis?.savings??0)} in interest and shorten payoff by {analysis?.months??0} months versus scheduled payments. Lifetime borrowing cost excludes repayment of principal.</p>
 <details><summary>Points break-even</summary><p>Enter a hypothetical or user-confirmed comparable zero-point rate. This comparison holds the loan amount, term and PMI assumptions constant.</p><label className="field"><span>Zero-point rate (%)</span><input type="number" min="0" value={referenceRate} onChange={e=>setReferenceRate(e.target.value)}/></label><p>{analysis?.be?`Simple break-even: ${analysis.be.simple===null?"not reached":analysis.be.simple+" months"}. Economic break-even: ${analysis.be.economic===null?"not reached":analysis.be.economic+" months"}.`:"Enter a valid rate."}</p></details></section>
 <section className="panel mvp-card"><div className="section-head"><h2>Amortization</h2><button className="secondary" onClick={()=>setMonthly(!monthly)}>{monthly?"Annual view":"Monthly view"}</button></div>
 <div className="mvp-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={chosen.rows.filter(r=>r.month===1||r.month%12===0||r.balance===0)}><CartesianGrid strokeDasharray="3 3"/><XAxis dataKey="month"/><YAxis tickFormatter={n=>usd(Number(n))} width={80}/><Tooltip/><Area dataKey="balance" stroke="#167e83" fill="#b9dbce"/></AreaChart></ResponsiveContainer></div>
 <div className="table-scroll"><table><thead><tr><th>Period</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead><tbody>
 {monthly?chosen.rows.map(r=><tr key={r.month}><td>{r.month}</td><td>{usd(r.principal+r.extra)}</td><td>{usd(r.interest)}</td><td>{usd(r.balance)}</td></tr>):Array.from({length:Math.ceil(chosen.rows.length/12)},(_,i)=>{const rows=chosen.rows.slice(i*12,i*12+12);return <tr key={i}><td>{i+1}</td><td>{usd(rows.reduce((a,r)=>a+r.principal+r.extra,0))}</td><td>{usd(rows.reduce((a,r)=>a+r.interest,0))}</td><td>{usd(rows.at(-1)?.balance??0)}</td></tr>})}
 </tbody></table></div></section></>}</>}
 <section className="panel mvp-card"><details><summary>Methodology and assumptions</summary><p>Grid search evaluates eligible quotes and payment amounts. Borrowing costs include interest, points, fees and PMI, less credits. Wealth estimates use the entered annual return and account for remaining mortgage debt. Home value and ownership expenses are held constant. No investment return is guaranteed. Quoted rates apply only within the entered down payment range. Use identical minimum and maximum percentages for an exact quote.</p></details></section>
 </div></div></main></div>;
}
