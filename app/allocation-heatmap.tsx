"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { buildHeatmap, heatMetricValue, strategyDetails, selectHeatOption, type HeatAxis, type HeatCell, type HeatMetric } from "../lib/optimizer/heatmap";
import type { LenderOffer, OptimizationInput, Strategy } from "../lib/optimizer";

const usd = (n:number, decimals=0) => new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",minimumFractionDigits:decimals,maximumFractionDigits:decimals}).format(n);
const moneyLabel = (n:number) => usd(n, Math.abs(n-Math.round(n)) > 0.001 ? 2 : 0);
const metricNames: Record<HeatMetric,string> = {cost:"Borrowing cost",monthly:"Required monthly housing",retained:"Cash retained"};
function color(value:number, min:number, max:number, metric:HeatMetric) {
  const t = max===min ? 0.5 : Math.max(0,Math.min(1,(value-min)/(max-min)));
  const risk = metric==="retained" ? 1-t : t;
  // Green to amber to red, with the same scale used for the legend.
  const stops = [[39,145,103],[239,195,91],[194,65,61]];
  const segment = risk<=0.5 ? 0 : 1, f = risk<=0.5 ? risk*2 : (risk-0.5)*2;
  return "rgb("+stops[segment].map((v,i)=>Math.round(v+(stops[segment+1][i]-v)*f)).join(",")+")";
}
export default function AllocationHeatmap({input,offers,selected,onSelect}:{
  input:OptimizationInput; offers:LenderOffer[]; selected:Strategy|null; onSelect:(s:Strategy)=>void;
}) {
  const chartRef=useRef<HTMLDivElement>(null);
  const [width,setWidth]=useState(900);
  const [axis,setAxis]=useState<HeatAxis>("dollars");
  const [metric,setMetric]=useState<HeatMetric>("cost");
  const [inspected,setInspected]=useState<string|null>(null);
  const [term,setTerm]=useState(selected?.offer.years ?? offers[0]?.years ?? 30);
  const terms=[...new Set(offers.map(o=>o.years))].sort((a,b)=>a-b);
  useEffect(()=>{
    const element=chartRef.current;
    if(!element) return;
    const observer=new ResizeObserver(()=>setWidth(Math.max(300,element.clientWidth)));
    observer.observe(element);
    return ()=>observer.disconnect();
  },[input,offers,term]);
  const extra=selected?.extra ?? 0;
  const data=useMemo(()=>{
    try { return {map:buildHeatmap(input,offers,term,extra,axis,selected?.down),error:""}; }
    catch(e) { return {map:null,error:e instanceof Error?e.message:"Unable to build heatmap."}; }
  },[input,offers,term,extra,selected?.down,axis]);
  const map=data.map;
  const active=map?.cells.find(c=>c.down===selected?.down && c.options.some(o=>o.result.kind==="feasible" && o.result.strategy.id===selected?.id));
  const inspection=map?.cells.find(c=>c.id===inspected) ?? active;
  const values=map?.cells.flatMap(c=>c.best?[heatMetricValue(c.best,metric)]:[]) ?? [];
  const min=values.length?Math.min(...values):0, max=values.length?Math.max(...values):0;
  const xs=map?.cells.map(c=>c.x) ?? [];
  const xMin=xs.length?Math.min(...xs):0, xMax=xs.length?Math.max(...xs):1;
  const left=width<600?105:140, right=width-22, top=38, row=33, bottom=58;
  const height=top+(map?.downs.length??0)*row+bottom;
  const xPos=(x:number)=>xMax===xMin?(left+right)/2:left+15+(x-xMin)/(xMax-xMin)*(right-left-30);
  const yPos=(d:number)=>top+((map?.downs.length??0)-1-(map?.downs.indexOf(d)??0))*row+row/2;
  const pointTicks=[...new Set(xs)].sort((a,b)=>a-b);
  const tickCount=width<600?3:5;
  const ticks=axis==="points" && pointTicks.length<=(width<600?3:8) ? pointTicks : xMin===xMax?[xMin]:Array.from({length:tickCount},(_,i)=>xMin+(xMax-xMin)*i/(tickCount-1));
  function pick(c:HeatCell) {
    const strategy=selectHeatOption(c);
    setInspected(strategy?null:c.id);
    if(strategy) onSelect(strategy);
  }
  function baseline(candidates:Strategy[]) { return candidates.sort((a,b)=>a.horizonCost-b.horizonCost || a.id.localeCompare(b.id))[0]; }
  const options=map?.cells.flatMap(c=>c.options.flatMap(o=>o.result.kind==="feasible"?[o.result.strategy]:[])) ?? [];
  const preferred=baseline(options.filter(s=>s.down===Math.round(input.preferredDown*100)/100));
  const noPoints=baseline(options.filter(s=>s.offer.points===0));
  const details=selected ? strategyDetails(selected,input) : null;
  const comparisonBase=selected && selected.offer.years===term ? selected : map?.lowest;
  return <section className="panel heat-panel" id="capital-heatmap">
    <div className="heat-heading"><div><div className="eyebrow">CAPITAL ALLOCATION</div><h2>Down payment & points heatmap</h2></div>
      <button className="secondary" disabled={!map?.lowest} onClick={()=>{if(map?.lowest){setInspected(null);onSelect(map.lowest);}}}>Return to lowest cost</button></div>
    <p className="muted">Explore entered {term}-year offers over {input.horizonMonths} months. Extra principal is fixed at {usd(extra)} per month for this map. Each marker represents entered offers at a down payment. Where offers overlap, the lowest-cost feasible offer sets its color.</p>
    <div className="heat-controls"><label>Loan term <select value={term} onChange={e=>{setTerm(Number(e.target.value));setInspected(null);}}>{terms.map(y=><option key={y} value={y}>{y} years</option>)}</select></label><label>Horizontal axis <select value={axis} onChange={e=>{setAxis(e.target.value as HeatAxis);setInspected(null);}}><option value="dollars">Points cost ($)</option><option value="points">Discount points</option></select></label>
      <label>Color shows <select value={metric} onChange={e=>setMetric(e.target.value as HeatMetric)}>{Object.entries(metricNames).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label></div>
    {data.error && <p role="alert">{data.error}</p>}
    {map && map.cells.length===0 && <p>No offers or down-payment candidates for this term.</p>}
    {map && map.cells.length>0 && <>
      <div className="heat-scroll" ref={chartRef}><svg viewBox={`0 0 ${width} ${height}`} className="heat-svg" aria-label="Interactive scatter heatmap of down payment and discount points">
        <text x="12" y="19" className="heat-axis">Down payment</text>
        {map.downs.map(d=><g key={d}><line x1={left} x2={right} y1={yPos(d)} y2={yPos(d)} stroke="#e1e8e2"/>
          <text x={left-9} y={yPos(d)-2} textAnchor="end" className="heat-label">{moneyLabel(d)}</text>
          <text x={left-9} y={yPos(d)+11} textAnchor="end" className="heat-percent">{(d/input.price*100).toFixed(4).replace(/0+$/,"").replace(/\.$/,"")}%</text></g>)}
        {ticks.map((x,i)=><g key={i}><line x1={xPos(x)} x2={xPos(x)} y1={top} y2={height-bottom} stroke="#e1e8e2" strokeDasharray="3 4"/>
          <text x={xPos(x)} y={height-bottom+20} textAnchor={i===ticks.length-1?"end":i===0?"start":"middle"} className="heat-label">{axis==="dollars"?moneyLabel(x):Number(x.toFixed(3))+" pt"}</text></g>)}
        <text x={(left+right)/2} y={height-8} textAnchor="middle" className="heat-axis">{axis==="dollars"?"Money spent on discount points ($)":"Discount points (% of loan)"}</text>
        {map.cells.map(c=>{
          const x=xPos(c.x), y=yPos(c.down), isSelected=active?.id===c.id, isLowest=map.lowestCell===c.id;
          const description=cellDescription(c,axis);
          return <g key={c.id} role="button" tabIndex={0} aria-label={description} aria-pressed={isSelected}
            onClick={()=>pick(c)} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick(c);}}} className="heat-mark">
            <title>{description}</title>
            {isLowest && <circle cx={x} cy={y} r="15" fill="none" stroke="#183c2e" strokeWidth="2.5"/>}
            {isSelected && <circle cx={x} cy={y} r={isLowest?19:15} fill="none" stroke="#155eac" strokeWidth="2.5"/>}
            {c.kind==="ineligible" ? <><path d={`M ${x} ${y-9} l 9 9 -9 9 -9 -9 Z`} fill="white" stroke="#697672" strokeWidth="2"/><path d={`M ${x-3} ${y-3} l 6 6 m 0 -6 l -6 6`} stroke="#697672" strokeWidth="1.5"/></>
              : <circle cx={x} cy={y} r="10" fill={c.best?color(heatMetricValue(c.best,metric),min,max,metric):"#aab1b0"} stroke="#fff" strokeWidth="1.5"/>}
          </g>;
        })}
      </svg></div>
      <div className="heat-legend"><div className={"heat-gradient"+(metric==="retained"?" reverse":"")}/><div className="heat-legend-labels"><span>{usd(min)} · lower</span><span>{usd(max)} · higher</span></div>
        {metric==="retained" && <small>Green indicates more retained cash.</small>}
      </div>
      <div className="heat-key"><span><i className="key-low"/> Lowest cost</span><span><i className="key-selected"/> Selected</span><span><i className="key-gray"/> Unaffordable</span><span><i className="key-missing"/> No eligible offer</span></div>
      {map.lowest && <p className="heat-help"><b>Lowest cost on this map</b> · {usd(map.lowest.down)} down · {map.lowest.offer.points} points · {usd(map.lowest.horizonCost)}</p>}
      <p className="heat-help">Candidate rows are evenly spaced for readability. Hover or focus a marker for details. Select a marker to inspect its offers. Outlined diamonds show pricing outside the entered eligibility range.</p>
      {inspection && <div className="heat-inspect" aria-live="polite"><b>{inspection.kind==="feasible"?"Offer at this allocation":inspection.kind==="unaffordable"?"Unaffordable allocation":"No eligible offer"}</b>
        <p>{cellDescription(inspection,axis)}</p>
        <div className="heat-options">{inspection.options.map((o,i)=><button key={o.offer.id} className="secondary" disabled={o.result.kind!=="feasible"}
          onClick={()=>{const strategy=selectHeatOption(inspection,o.offer.id); if(strategy){setInspected(null);onSelect(strategy);}}}>
          {o.offer.lender} · {o.offer.name} · {o.offer.kind==="quote"?"Quote":"Illustrative"} · {o.result.kind==="feasible"?usd(o.result.strategy.horizonCost):o.result.reason}
          {o.result.kind==="feasible"&&o.result.strategy.id===selected?.id?" · Selected":""}
          <span className="sr-only">{i}</span>
        </button>)}</div></div>}
    </>}
    {selected && details && <><div className="heat-detail"><h3>Selected allocation</h3><p className="muted">{selected.offer.lender} · {selected.offer.name} · {selected.offer.kind==="quote"?"Actual quote":"Illustrative scenario"}</p>
      <div className="mvp-stats">{[
        ["Down payment",moneyLabel(selected.down)+" · "+details.downPercent.toFixed(2)+"%"],["Discount points",moneyLabel(details.pointsCost)+" · "+selected.offer.points+" pt"],
        ["Quoted rate",selected.offer.annualRate+"%"],["Effective annual rate",details.effectiveAnnualRate.toFixed(3)+"%"],
        ["Loan amount",usd(details.loan)],["Monthly P&I",usd(details.monthlyPI,2)],["Required monthly housing",usd(details.monthlyHousing,2)],
        ["Borrowing cost",usd(details.borrowingCost)],["Cash to close",usd(details.cashToClose)],["Cash retained",usd(details.retained)],
        ["Remaining balance",usd(details.debt)],["Interest through horizon",usd(details.interestHorizon)],
        ["Lender fees / credits",usd(details.fees)+" / "+usd(details.credits)],["PMI",usd(details.pmiHorizon)+" total · last month "+(details.pmiLastMonth||"none")]
      ].map(([k,v])=><div key={k}><small>{k}</small><b>{v}</b></div>)}</div>
      <p className="heat-help">Effective annual rate compounds the nominal rate monthly. It excludes fees and is not the lender’s APR. Monthly housing excludes voluntary extra principal and lump sums.</p>
      <h3>Capital allocation</h3><p className="heat-help">For this chart, credits offset fees first, then points.</p><div className="capital-bar" aria-label="Capital allocation breakdown">
        {([["Down",selected.down,"#167e83"],["Net points",details.netPoints,"#d6a669"],["Net fees",details.netOther,"#8296a8"],["Retained",selected.retained,"#a9cfb6"]] as const).map(([name,n,c])=><div key={name} style={{width:(input.capital?n/input.capital*100:0)+"%",background:c}} title={name+" "+usd(n)}/>)}
      </div><div className="heat-key"><span><i style={{background:"#167e83"}}/>Down {usd(selected.down)}</span><span><i style={{background:"#d6a669"}}/>Net points {usd(details.netPoints)}</span><span><i style={{background:"#8296a8"}}/>Net fees {usd(details.netOther)}</span><span><i style={{background:"#a9cfb6"}}/>Retained {usd(selected.retained)}</span></div>
    </div>
    <div className="heat-baselines"><h3>Compare with baselines</h3><p className="heat-help">Same capital, term, horizon and extra payments. Only entered eligible offers are used.</p>
      {[["Preferred down payment",preferred],["Lowest-cost no-points offer",noPoints],["Lowest cost on map",map?.lowest]].map(([label,s])=><div className="comparison-row" key={String(label)}><span>{String(label)}</span>
        {typeof s==="object" && s ? <><b>{usd(s.horizonCost)} · {usd((comparisonBase?.horizonCost ?? s.horizonCost)-s.horizonCost)} {selected && selected.offer.years===term ? "selected difference" : "difference from map minimum"}</b><button className="secondary" onClick={()=>{setInspected(null);onSelect(s);}}>Select</button></> : <b>Unavailable</b>}</div>)}
    </div></>}
  </section>;
}
function cellDescription(c:HeatCell,axis:HeatAxis) {
  const status=c.best ? "Borrowing cost "+usd(c.best.horizonCost)+" · "+c.best.offer.lender+" · "+c.best.offer.name :
    c.options.map(o=>o.result.kind==="feasible"?"":o.result.reason).filter((v,i,a)=>a.indexOf(v)===i).join(" ");
  return usd(c.down,2)+" down · "+(axis==="dollars"?usd(c.x,2)+" points cost":c.x+" points")+" · "+status;
}
