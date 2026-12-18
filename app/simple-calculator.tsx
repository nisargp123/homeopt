"use client";
import { useMemo, useState } from "react";
import { calculateSimple, defaultSimpleInputs, defaultSimpleSettings, simpleDetails, benchmarkDifference, cashInDollars, convertCashInput, dollarHeatmap, horizonYears, simplePointsBreakEven,
  type SimpleInputs, type SimpleSettings, type SimpleCell, type CashUnit, type AnalysisHorizon } from "../lib/simple-calculator";
import type { LenderOffer } from "../lib/optimizer";
import SimpleAnalysis from "./simple-analysis";
import "./simple.css";

export const usd = (n:number, decimals=0) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(n);
const compact = (n:number) => Math.abs(n)>=1000 ? "$"+(n/1000).toFixed(1).replace(/\.0$/,"")+"k" : usd(n);
const initial = Object.fromEntries(Object.entries(defaultSimpleInputs).map(([k,v])=>[k,String(v)])) as Record<Exclude<keyof SimpleInputs,"holdingYears">,string>;
const fieldLabels:Record<Exclude<keyof SimpleInputs,"holdingYears">,string> = {
  price:"Home purchase price",cash:"Cash for down payment & points",baseRate:"Base mortgage rate",years:"Mortgage term"
};
function shade(value:number,min:number,max:number) {
  const t=max===min?0.5:Math.max(0,Math.min(1,(value-min)/(max-min)));
  const stops=[[195,232,211],[247,231,173],[247,199,190]];
  const segment=t<=0.5?0:1, f=t<=0.5?t*2:(t-0.5)*2;
  return "rgb("+stops[segment].map((v,i)=>Math.round(v+(stops[segment+1][i]-v)*f)).join(",")+")";
}
export default function SimpleCalculator() {
  const [fields,setFields]=useState(initial);
  const [horizon,setHorizon]=useState<AnalysisHorizon>("full");
  const [axis,setAxis]=useState<"points"|"dollars">("points");
  const [cashUnit,setCashUnit]=useState<CashUnit>("dollars");
  const [settings,setSettings]=useState<SimpleSettings>(defaultSimpleSettings);
  const [selection,setSelection]=useState<string|null>(null);
  const [analysisOpen,setAnalysisOpen]=useState(false);
  const computed=useMemo(()=>{
    try {
      if(Object.values(fields).some(v=>v.trim()==="")) throw new Error("Complete all four inputs to see results.");
      const input=Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,Number(v)])) as Omit<SimpleInputs,"holdingYears">;
      const fullInput:SimpleInputs={...input,holdingYears:horizonYears(horizon,input.years)};
      fullInput.cash=cashInDollars(input.cash,cashUnit,input.price);
      return {result:calculateSimple(fullInput,settings),error:""};
    } catch(e) { return {result:null,error:e instanceof Error?e.message:"Check your inputs."}; }
  },[fields,settings,cashUnit,horizon]);
  const result=computed.result;
  const dollarView=useMemo(()=>result?dollarHeatmap(result):null,[result]);
  const selected=result?.cells.find(c=>c.id===selection && c.strategy) ?? result?.best ?? null;
  const strategy=selected?.strategy;
  const breakEven=strategy&&result?simplePointsBreakEven(strategy,result):null;
  const detail=strategy&&result?simpleDetails(strategy,result.input):null;
  const difference=strategy&&result?benchmarkDifference(strategy,result.benchmark):null;
  const costs=result?.cells.flatMap(c=>c.strategy?[c.strategy.horizonCost]:[])??[];
  const low=costs.length?Math.min(...costs):0, high=costs.length?Math.max(...costs):0;
  function change(k:Exclude<keyof SimpleInputs,"holdingYears">,v:string) {setFields(f=>({...f,[k]:v}));setSelection(null);}
  function switchCashUnit(unit:CashUnit) {
    if(unit===cashUnit) return;
    const price=Number(fields.price);
    if(!Number.isFinite(price)||price<=0||!Number.isFinite(Number(fields.cash))||Number(fields.cash)<0) return;
    setFields(f=>({...f,cash:convertCashInput(f.cash,cashUnit,unit,price)}));
    setCashUnit(unit);setSelection(null);
  }
  function updateSettings(s:SimpleSettings) {setSettings(s);setSelection(null);}
  function updateQuote(index:number,patch:Partial<LenderOffer>) {
    updateSettings({...settings,quotes:settings.quotes.map((q,i)=>i===index?{...q,...patch}:q)});
  }
  function choose(cell:SimpleCell) { if(cell.strategy) setSelection(cell.id); }
  return <div className="simple-app">
    <header className="simple-header"><div className="simple-brand"><span className="simple-logo" aria-hidden="true">H</span><b>HomeOpt</b></div><span>Mortgage calculator</span></header>
    <main className="simple-main">
      <div className="simple-intro"><div className="simple-kicker">HOME FINANCING</div><h1>Find your best mortgage mix</h1>
        <p>Explore how your cash could balance a down payment and discount points.</p></div>
      <section className="simple-inputs" aria-label="Mortgage inputs">
        {(Object.keys(fieldLabels) as (Exclude<keyof SimpleInputs,"holdingYears">)[]).map(k=>k==="cash" ?
          <div className="simple-field" key={k}><div className="simple-cash-label"><label htmlFor="simple-cash">{fieldLabels.cash}</label>
            <div className="simple-unit-switch" aria-label="Cash unit">{(["dollars","percent"] as const).map(unit=><button type="button" key={unit}
              aria-label={unit==="dollars"?"Cash in dollars":"Cash as percentage of home price"} aria-pressed={cashUnit===unit}
              onClick={()=>switchCashUnit(unit)}>{unit==="dollars"?"$":"%"}</button>)}</div></div>
            <div className="simple-input-wrap"><i>{cashUnit==="dollars"?"$":"%"}</i><input id="simple-cash" type="number" min="0" step="any"
              value={fields.cash} onChange={e=>change("cash",e.target.value)}/></div>
            {cashUnit==="percent"&&<small className="simple-unit-note">% of home price</small>}</div>
          : <label className="simple-field" key={k}><span>{fieldLabels[k]}</span>
          <div className="simple-input-wrap">{k==="price"&&<i>$</i>}
          {k==="years" ? <select value={fields[k]} onChange={e=>change(k,e.target.value)}>{[15,20,30,40,50].map(y=><option key={y} value={y}>{y} years</option>)}</select>
          : <input type="number" min={k==="price"?1:0} step="any" value={fields[k]} onChange={e=>change(k,e.target.value)}/>}
          {k==="baseRate"&&<i>%</i>}</div></label>)}
      </section>
      <div className="simple-disclosure"><span className="simple-badge">{settings.mode==="hypothetical"?"Illustrative pricing":"Entered lender quotes"}</span>
        <span>{settings.mode==="hypothetical"?"Assumed rates and PMI. Actual lender pricing may differ.":"Only your entered offers and eligibility ranges are used."} Cash excludes closing costs and reserves. Effective annual rates exclude fees.</span></div>
      {computed.error && <p className="simple-error" role="alert">{computed.error}</p>}
      {result && <div className="simple-results">
        <section className="simple-heat" aria-label="Capital allocation heatmap">
          <div className="simple-section-head"><div><div className="simple-kicker">EXPLORE</div><h2>Allocation heatmap</h2></div><span className="simple-period">{horizon==="full"?"Full loan term":result.input.holdingYears+"-year cost"}</span></div>
          <div className="simple-horizon"><span>Analysis horizon</span>
            <div className="simple-unit-switch" role="group" aria-label="Analysis horizon">
              {([5,10,15,"full"] as const).map(h=><button type="button" key={h} aria-pressed={horizon===h}
                onClick={()=>{setHorizon(h);setSelection(null);}}>{h==="full"?"Full loan term":h+" years"}</button>)}
            </div></div>
          <div className="simple-heat-controls"><p className="simple-hint">Select a cell to compare allocations. Lower costs appear greener.</p>
          <div className="simple-unit-switch" aria-label="Horizontal axis">{(["points","dollars"] as const).map(a=><button type="button" key={a} aria-pressed={axis===a} onClick={()=>setAxis(a)}>{a==="points"?"Points":"Dollars"}</button>)}</div></div>
          <div className="simple-table-wrap"><table className={"simple-table "+(axis==="dollars"?"simple-dollar-table":"")}
            style={axis==="points"?{minWidth:96+result.points.length*72}:undefined}>
            <thead><tr><th scope="col">Down payment</th>{axis==="points"?result.points.map(p=><th scope="col" key={p}>{p} pt</th>):dollarView?.bins.map((b,i)=><th scope="col" key={i}>{i===0?usd(0):"≤"+compact(b.high)}</th>)}</tr></thead>
            <tbody>{result.downs.map(d=><tr key={d}><th scope="row"><b>{usd(d)}</b><small>{(d/result.input.price*100).toFixed(1)}%</small></th>
              {(axis==="points"?result.points.map(p=>result.cells.find(c=>c.down===d&&c.points===p)!):
                (dollarView?.bins??[]).map((_,i)=>{
                  const group=dollarView?.groups.get(JSON.stringify([d,i]))??[];
                  return [...group].sort((a,b)=>(a.strategy?.horizonCost??Infinity)-(b.strategy?.horizonCost??Infinity)||
                    Number(b.kind==="unaffordable")-Number(a.kind==="unaffordable"))[0];
                })).map((cell,i)=>{
                if(!cell) return <td key={i}><span className="simple-cell simple-empty" title="No evaluated offer in this dollar range">·</span></td>;
                const p=cell.points;
                const active=cell.id===selected?.id, best=cell.id===result.best?.id;
                const description=cell.strategy ? usd(d)+" down, "+p+" points costing "+usd(simpleDetails(cell.strategy,result.input).pointsCost)+" upfront, "+usd(cell.strategy.horizonCost)+" borrowing cost" : cell.reasons.join(" ");
                return <td key={i}><button type="button" className={"simple-cell "+cell.kind+(active?" active":"")+(best?" best":"")}
                  disabled={!cell.strategy} aria-label={description} aria-pressed={active} title={description}
                  style={cell.strategy?{background:shade(cell.strategy.horizonCost,low,high)}:undefined} onClick={()=>choose(cell)}>
                  {cell.strategy?<><span className="cell-full">{usd(cell.strategy.horizonCost)}</span><span className="cell-short">{compact(cell.strategy.horizonCost)}</span>{best&&<span className="cell-star" aria-hidden="true">★</span>}</>:cell.kind==="unaffordable"?"—":"N/A"}
                </button></td>;})}</tr>)}</tbody>
          </table></div>
          <div className="simple-legend"><div className="simple-gradient"/><div><span>{costs.length?usd(low):"Low"} · lower</span><span>{costs.length?usd(high):"High"} · higher</span></div></div>
          <div className="simple-key"><span><i className="simple-key-best"/> Lowest cost</span><span><i className="simple-key-gray"/> Unaffordable</span><span><i className="simple-key-na"/> No offer</span></div>
          <p className="simple-footnote">Each cell uses the displayed point price and an entered or illustrative rate. Rows include cash limits and the 20% down threshold. {axis==="dollars"?"Dollar columns group actual point costs into ranges; the lowest-cost offer in each range is shown.":"Hover for point costs."}</p>
        </section>
        <section className="simple-result" aria-label="Selected allocation" aria-live="polite">
          <div className="simple-kicker">{selected?.id===result.best?.id?"LOWEST COST":"SELECTED ALLOCATION"}</div>
          <h2>{selected?.id===result.best?.id?"Best allocation":"Your allocation"}</h2>
          {strategy&&detail ? <>
            <div className="simple-total"><small>Borrowing cost</small><strong>{usd(strategy.horizonCost)}</strong><span>Over {result.input.holdingYears} years{horizon==="full"?" · full loan term":""}</span></div>
            <div className="simple-summary">
              {[["Down payment",usd(strategy.down)+" · "+detail.downPercent.toFixed(1)+"%"],
                ["Discount points",strategy.offer.points+" pt · "+usd(detail.pointsCost)],
                ["Rate with points",strategy.offer.annualRate.toFixed(3).replace(/0+$/,"").replace(/\.$/,"")+"%"],
                ["Effective annual rate",detail.effectiveAnnualRate.toFixed(3)+"%"],
                ["Monthly P&I",usd(detail.monthlyPI,2)],["Monthly PMI",usd(detail.pmiMonthly,2)],
                ["Points break-even",breakEven?.kind==="no-points"?"No points purchased":
                  breakEven?.kind==="unavailable"?"No comparable zero-point offer":
                  breakEven?.kind==="compared"?(breakEven.economic===null?"Not reached":
                    breakEven.economic===0?"Immediate":breakEven.economic+" months"+(breakEven.economic>result.input.holdingYears*12?" · after horizon":"")):"—"],
                ["Unused cash",usd(strategy.retained)]].map(([k,v])=><div key={k}><span>{k}</span><b>{v}</b></div>)}
            </div>
            <div className="simple-allocation"><h3>Cash allocation</h3><div className="simple-bar" aria-label="Cash allocation breakdown">
              {[["Down",strategy.down,"#267b70"],["Points",detail.netPoints,"#d7aa62"],["Unused",strategy.retained,"#ccd9d1"]].map(([name,n,color])=><div key={String(name)} style={{width:(result.input.cash?Number(n)/result.input.cash*100:0)+"%",background:String(color)}}/>)}
            </div><div className="simple-bar-key"><span><i style={{background:"#267b70"}}/> Down</span><span><i style={{background:"#d7aa62"}}/> Points</span><span><i style={{background:"#ccd9d1"}}/> Unused</span></div></div>
            <div className="simple-benchmark"><b>20% down · 0 points</b>
              {difference===null?<p>Benchmark unavailable for these inputs.</p>:<p><strong>{usd(Math.abs(difference))}</strong> {difference>=0?"less":"more"} borrowing cost than the benchmark.</p>}</div>
            {result.best && selected?.id!==result.best.id&&<button className="simple-reset" onClick={()=>setSelection(null)}>Return to lowest cost</button>}
          </> : <p className="simple-hint">No feasible allocation. Increase available cash or adjust the pricing in advanced settings.</p>}
        </section>
      </div>}
      <details className="simple-advanced"><summary><span><b>Advanced settings</b><small>Pricing assumptions, PMI and actual lender quotes</small></span></summary>
        <div className="simple-advanced-body">
          <label className="simple-field"><span>Pricing source</span><select value={settings.mode} onChange={e=>updateSettings({...settings,mode:e.target.value as SimpleSettings["mode"]})}>
            <option value="hypothetical">Illustrative pricing</option><option value="quotes">Actual lender quotes</option></select></label>
          <div className="simple-settings-grid">
            {([["maxPoints","Maximum discount points"],["pmiRate","Annual PMI (%)"],["pmiCancelLtv","PMI cancellation LTV (%)"],["minDownPercent","Illustrative minimum down (%)"]] as const).map(([k,label])=>
              <label className="simple-field" key={k}><span>{label}</span><input type="number" min="0" max="100" step={k==="maxPoints"?0.5:"any"} value={settings[k]} onChange={e=>updateSettings({...settings,[k]:Number(e.target.value)})}/></label>)}
          </div>
          {settings.mode==="hypothetical" ? <><p>These rate adjustments are examples. Edit each point level independently or add a level. The maximum limits which levels are compared. Rates are floored at 0%.</p>
            {settings.pricing.map((p,i)=><div className="simple-inline" key={i}>
              <label>Points <input type="number" min="0" step="any" value={p.points} onChange={e=>updateSettings({...settings,pricing:settings.pricing.map((v,j)=>j===i?{...v,points:Number(e.target.value)}:v)})}/></label>
              <label>Rate adjustment (%) <input type="number" step="any" value={p.adjustment} onChange={e=>updateSettings({...settings,pricing:settings.pricing.map((v,j)=>j===i?{...v,adjustment:Number(e.target.value)}:v)})}/></label>
              <button onClick={()=>updateSettings({...settings,pricing:settings.pricing.filter((_,j)=>j!==i)})}>Remove</button></div>)}
            <button onClick={()=>updateSettings({...settings,pricing:[...settings.pricing,{points:1,adjustment:0}]})}>+ Add point level</button></>
          : <><p>Enter each lender’s rate and points. Only quotes within the maximum points and selected term are compared. Set identical down percentages for an exact quote. No rates are interpolated.</p>
            {settings.quotes.map((q,i)=><div className="simple-quote" key={q.id}>
              <label>Lender / offer <input value={q.name} onChange={e=>updateQuote(i,{name:e.target.value,lender:e.target.value})}/></label>
              <div className="simple-settings-grid">{([["years","Term (years)"],["annualRate","Rate (%)"],["points","Points"],["minDownPercent","Min down (%)"],["maxDownPercent","Max down (%)"],["fees","Lender fees ($)"],["closingCosts","Other closing ($)"],["credits","Credits ($)"]] as const).map(([k,label])=><label className="simple-field" key={k}><span>{label}</span><input type="number" min="0" step="any" value={q[k]??""} onChange={e=>updateQuote(i,{[k]:Number(e.target.value)})}/></label>)}</div>
              <button onClick={()=>updateSettings({...settings,quotes:settings.quotes.filter((_,j)=>i!==j)})}>Remove quote</button></div>)}
            <button onClick={()=>updateSettings({...settings,quotes:[...settings.quotes,{id:"quote-"+Date.now(),lender:"New lender",name:"New quote",kind:"quote",annualRate:Number(fields.baseRate),years:Number(fields.years),points:0,fees:0,closingCosts:0,credits:0,minDownPercent:20,maxDownPercent:20,maxLtv:100,pmiRate:settings.pmiRate,pmiCancelLtv:settings.pmiCancelLtv}]})}>+ Add quote</button></>}
        </div>
      </details>
      <details className="simple-advanced" onToggle={e=>setAnalysisOpen(e.currentTarget.open)}><summary><span><b>Advanced analysis</b><small>Offers, Pareto frontier, amortization and methodology</small></span></summary>
        {analysisOpen&&result&&strategy&&<SimpleAnalysis result={result} strategy={strategy}/>}
        <div className="simple-advanced-body"><a href="/research">Open the full research workspace →</a></div>
      </details>
      <footer className="simple-footer">HomeOpt · Educational estimates. Verify pricing and PMI with your lender.</footer>
    </main>
  </div>;
}
