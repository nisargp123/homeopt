"use client";
import { useMemo, useState } from "react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { compareCapital, downPayment, evaluateOffers, payoffDate, pointsBreakEven, summarize, type Mortgage } from "../lib/finance/mortgage";

const paths: Record<string, React.ReactNode> = {
  home: <><path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/></>,
  grid: <><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></>,
  sliders: <><path d="M4 7h16M4 17h16"/><circle cx="9" cy="7" r="3" fill="currentColor"/><circle cx="15" cy="17" r="3" fill="currentColor"/></>,
  chart: <><path d="M3 20h18M5 15l5-5 4 3 6-9"/></>,
  wallet: <><rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 9h18m-5 5h3"/></>,
  percent: <><path d="m5 19 14-14"/><circle cx="7" cy="7" r="2.5"/><circle cx="17" cy="17" r="2.5"/></>,
  clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l4 2"/></>,
  layers: <><path d="m3 8 9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5"/></>,
  refresh: <><path d="M20 8a8 8 0 1 0 0 8M20 3v5h-5"/></>,
  info: <><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9v1"/></>,
  download: <><path d="M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4"/></>,
};
function Icon({ name, size = 19 }: { name: string; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{paths[name]}</svg>;
}
const initial = { price: "450000", down: "20", rate: "6.5", years: "30", tax: "5400", insurance: "1500", hoa: "0", maintenance: "4500", pmi: "0.5", cancel: "80", pmiMonths: "1200", closing: "6000", prepaid: "2000", extra: "0", lump: "0", lumpMonth: "12", offerRate: "6.125", points: "1", discount: "4", horizon: "84" };
type Fields = typeof initial;
const money = (v: number, decimals = 0) => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: decimals, minimumFractionDigits: decimals }).format(v);
const compact = (v: number) => v >= 1000 ? "$" + Math.round(v / 1000) + "k" : "$" + v;
function Field({ label, value, onChange, prefix, suffix, min = 0, max, step = "any" }: {
  label: string; value: string; onChange: (v: string) => void; prefix?: string; suffix?: string; min?: number; max?: number; step?: string;
}) {
  return <label className="field"><span>{label}</span><div className="input-wrap">{prefix && <span>{prefix}</span>}<input type="number" min={min} max={max} step={step} value={value} onChange={e => onChange(e.target.value)} />{suffix && <span>{suffix}</span>}</div></label>;
}
export default function Dashboard() {
  const [fields, setFields] = useState<Fields>(initial);
  const [downUnit, setDownUnit] = useState<"percent" | "dollars">("percent");
  const [chart, setChart] = useState<"balance" | "payments">("balance");
  const [offers, setOffers] = useState<{name: string; annualRate: string; points: string}[]>([]);
  const [lumps, setLumps] = useState<{month: string; amount: string}[]>([]);
  const [firstPayment, setFirstPayment] = useState("2027-01-01");
  const [table, setTable] = useState<"annual" | "monthly">("annual");
  const update = (key: keyof Fields) => (value: string) => setFields(f => ({ ...f, [key]: value }));
  const result = useMemo(() => {
    try {
      const n = (k: keyof Fields) => {
        if (fields[k].trim() === "") throw new Error("Complete all input fields.");
        const value = Number(fields[k]);
        if (!Number.isFinite(value) || value < 0) throw new Error("Inputs must be nonnegative numbers.");
        return value;
      };
      const price = n("price");
      const m: Mortgage = { price, downPayment: downPayment(price, n("down"), downUnit).dollars,
        annualRate: n("rate"), years: n("years"), taxAnnual: n("tax"), insuranceAnnual: n("insurance"),
        hoaMonthly: n("hoa"), maintenanceAnnual: n("maintenance"), pmi: { annualRate: n("pmi"), cancelLtv: n("cancel"), maxMonths: n("pmiMonths") },
        closingCosts: n("closing"), prepaidItems: n("prepaid"), extraMonthly: n("extra"),
        lumpSums: { [n("lumpMonth")]: n("lump") } };
      for (const lump of lumps) {
        const month = Number(lump.month), amount = Number(lump.amount);
        if (!lump.month || !lump.amount || !Number.isFinite(amount) || amount < 0) throw new Error("Complete all lump-sum fields.");
        m.lumpSums![month] = (m.lumpSums![month] ?? 0) + amount;
      }
      const summary = summarize(m);
      const offer = { name: "Lender offer", annualRate: n("offerRate"), points: n("points") };
      const horizon = n("horizon"), discount = n("discount");
      const comparison = compareCapital(m, offer, horizon, discount);
      const breakEven = pointsBreakEven(m, offer, discount);
      const quotes = evaluateOffers(m, offers.map(o => { if (!o.annualRate || !o.points) throw new Error("Complete all offer fields."); return {name:o.name, annualRate:Number(o.annualRate), points:Number(o.points)}; }), horizon, discount);
      const payoff = summary.payoffMonth ? payoffDate(firstPayment, summary.payoffMonth) : firstPayment;
      return { m, summary, comparison, breakEven, horizon, quotes, payoff, error: "" };
    } catch (e) { return { error: e instanceof Error ? e.message : "Invalid inputs." }; }
  }, [fields, downUnit, offers, firstPayment, lumps]);
  const summary = result.summary;
  const monthly = useMemo(() => summary?.rows ?? [], [summary]);
  const annual = useMemo(() => {
    const groups: { year: number; principal: number; interest: number; extra: number; balance: number; pmi: number }[] = [];
    for (const r of monthly) {
      const year = Math.ceil(r.month / 12);
      let g = groups[year - 1];
      if (!g) { g = { year, principal: 0, interest: 0, extra: 0, balance: 0, pmi: 0 }; groups.push(g); }
      g.principal += r.principal; g.interest += r.interest; g.extra += r.extra; g.pmi += r.pmi; g.balance = r.balance;
    }
    return groups;
  }, [monthly]);
  const chartData = annual.map(a => ({ year: "Yr " + a.year, balance: Math.round(a.balance), equity: Math.round((result.m?.price ?? 0) - a.balance), principal: Math.round(a.principal + a.extra), interest: Math.round(a.interest) }));
  const first = monthly[0];
  function exportCsv() {
    const content = ["month,opening,principal,interest,extra,balance,equity,pmi,housing", ...monthly.map(r => [r.month,r.opening,r.principal,r.interest,r.extra,r.balance,r.equity,r.pmi,r.housing].join(","))].join("\n");
    const url = URL.createObjectURL(new Blob([content], { type: "text/csv" }));
    const a = document.createElement("a"); a.href = url; a.download = "homeopt-amortization.csv"; a.click(); URL.revokeObjectURL(url);
  }
  const field = (key: keyof Fields, label: string, prefix?: string, suffix?: string) => <Field label={label} value={fields[key]} onChange={update(key)} prefix={prefix} suffix={suffix} />;
  return <div className="shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-icon"><Icon name="home" size={25}/></div><div><strong>HomeOpt</strong><small>RESEARCH LAB</small></div></div>
      <div className="side-caption">WORKSPACE</div>
      <nav><a className="nav-active" href="#overview"><Icon name="grid"/> Dashboard</a><a href="#amortization"><Icon name="chart"/> Amortization</a><a href="#comparison"><Icon name="layers"/> Offer comparison</a><a href="#schedule"><Icon name="wallet"/> Payment schedule</a></nav>
      <div className="side-bottom"><div className="status-dot"/> Local calculation <small>Open-source research tool</small></div>
    </aside>
    <main id="overview">
      <header className="topbar"><div>Workspace <span>/</span> <b>Mortgage dashboard</b></div><span className="version"><i/> Research preview</span></header>
      <div className="content">
        <div className="intro"><div><div className="eyebrow">FINANCING WORKSPACE</div><h1>Mortgage analytics</h1><p>Explore loan costs, equity and financing trade-offs.</p></div><button className="secondary" onClick={() => { setFields(initial); setDownUnit("percent"); setOffers([]); setLumps([]); setFirstPayment("2027-01-01"); }}><Icon name="refresh" size={16}/> Reset inputs</button></div>
        <div className="workspace">
          <section className="panel inputs"><div className="panel-title"><div className="title-icon"><Icon name="sliders"/></div><div><h2>Loan inputs</h2><p>Configure your scenario</p></div></div>
            <div className="field-group"><h3>Property & loan</h3>
              {field("price","Home price","$")}
              <div className="unit-line"><span>Down payment</span><div className="seg small"><button className={downUnit === "percent" ? "selected" : ""} onClick={() => { try { const d = downPayment(Number(fields.price), Number(fields.down), downUnit); update("down")(String(Math.round(d.dollars * 100) / 100)); setDownUnit("dollars"); } catch { setDownUnit("dollars"); } }}>$</button><button className={downUnit === "dollars" ? "selected" : ""} onClick={() => { try { const d = downPayment(Number(fields.price), Number(fields.down), downUnit); update("down")(String(Math.round(d.percent * 100) / 100)); setDownUnit("percent"); } catch { setDownUnit("percent"); } }}>%</button></div></div>
              <Field label={downUnit === "percent" ? "Down payment percentage" : "Down payment amount"} value={fields.down} onChange={update("down")} prefix={downUnit === "dollars" ? "$" : undefined} suffix={downUnit === "percent" ? "%" : undefined}/>
              <div className="two">{field("rate","Interest rate",undefined,"%")}{field("years","Term",undefined,"yrs")}</div>
            </div>
            <details className="field-group"><summary>Taxes & ownership costs</summary>{field("tax","Annual property tax","$")}{field("insurance","Annual insurance","$")}{field("hoa","Monthly HOA","$")}{field("maintenance","Annual maintenance","$")}{field("pmi","Annual PMI rate",undefined,"%")}{field("cancel","PMI cancellation LTV",undefined,"%")}{field("pmiMonths","Maximum PMI months")}{field("closing","Closing costs","$")}{field("prepaid","Prepaid items","$")}</details>
            <details className="field-group"><summary>Extra payments</summary>{field("extra","Extra principal / month","$")}{field("lump","Lump-sum payment","$")}{field("lumpMonth","Payment month")}
              {lumps.map((lump,i) => <div className="extra-offer" key={i}>
                <Field label="Payment month" value={lump.month} onChange={v => setLumps(prev => prev.map((l,j) => j === i ? {...l,month:v} : l))}/>
                <Field label="Lump-sum amount" prefix="$" value={lump.amount} onChange={v => setLumps(prev => prev.map((l,j) => j === i ? {...l,amount:v} : l))}/>
                <button className="secondary" onClick={() => setLumps(prev => prev.filter((_,j) => j !== i))}>Remove payment</button>
              </div>)}
              <button className="secondary" onClick={() => setLumps(prev => [...prev,{month:"24",amount:"0"}])}>Add lump sum</button><label className="field"><span>First payment date</span><div className="input-wrap"><input type="date" value={firstPayment} onChange={e => setFirstPayment(e.target.value)}/></div></label></details>
            <details className="field-group"><summary>Lender offer & valuation</summary>{field("offerRate","Offer interest rate",undefined,"%")}{field("points","Offer points")}{field("discount","Annual discount rate",undefined,"%")}{field("horizon","Holding period",undefined,"mo")}
              {offers.map((offer, index) => <div className="extra-offer" key={index}>
                <label className="field"><span>Offer name</span><div className="input-wrap"><input value={offer.name} onChange={e => setOffers(prev => prev.map((o,i) => i === index ? {...o,name:e.target.value} : o))}/></div></label>
                <Field label="Rate" suffix="%" value={String(offer.annualRate)} onChange={v => setOffers(prev => prev.map((o,i) => i === index ? {...o,annualRate:v} : o))}/>
                <Field label="Points" value={String(offer.points)} onChange={v => setOffers(prev => prev.map((o,i) => i === index ? {...o,points:v} : o))}/>
                <button className="secondary" onClick={() => setOffers(prev => prev.filter((_,i) => i !== index))}>Remove offer</button>
              </div>)}
              <button className="secondary" onClick={() => setOffers(prev => [...prev,{name:"Offer " + (prev.length + 2),annualRate:"6",points:"1.5"}])}>Add lender offer</button>
            </details>
            <div className="note"><Icon name="info" size={16}/><span>Fixed-rate loans · USD<br/>Changes calculate instantly.</span></div>
          </section>
          <div className="results">
            {result.error ? <div className="error" role="alert">{result.error}</div> : summary && <>
            <div className="metrics">
              {[["Monthly P&I",money(summary.payment),"Principal + interest","wallet"],["Loan amount",money(summary.loan),"After down payment","home"],["Lifetime interest",money(summary.interest),"Over loan lifetime","percent"],["Cash to close",money(summary.cashToClose),"Estimated upfront","layers"]].map(([label,value,sub,icon]) =>
                <div className="metric" key={label}><div className="metric-top"><span>{label}</span><Icon name={icon} size={17}/></div><strong>{value}</strong><small>{sub}</small></div>)}
            </div>
            <section className="panel chart-panel" id="amortization"><div className="section-head"><div><div className="eyebrow">LOAN PROJECTION</div><h2>Amortization outlook</h2></div><div className="seg"><button className={chart === "balance" ? "selected" : ""} onClick={() => setChart("balance")}>Balance</button><button className={chart === "payments" ? "selected" : ""} onClick={() => setChart("payments")}>Payments</button></div></div>
              <p className="chart-description">{chart === "balance" ? "Remaining loan balance and accumulated home equity." : "Annual principal and interest paid, including extra principal."}</p>
              <div className="chart-box"><ResponsiveContainer width="100%" height="100%">
                {chart === "balance" ? <AreaChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}>
                  <defs><linearGradient id="balanceFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#167e83" stopOpacity={0.36}/><stop offset="100%" stopColor="#167e83" stopOpacity={0.06}/></linearGradient><linearGradient id="equityFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#75a9a4" stopOpacity={0.25}/><stop offset="100%" stopColor="#75a9a4" stopOpacity={0.04}/></linearGradient></defs>
                  <CartesianGrid strokeDasharray="3 4" stroke="#e4e9e7" vertical={false}/><XAxis dataKey="year" tick={{ fontSize: 11, fill: "#657571" }} axisLine={false} tickLine={false} interval="preserveStartEnd" minTickGap={28}/><YAxis tickFormatter={compact} tick={{ fontSize: 11, fill: "#657571" }} axisLine={false} tickLine={false} width={59}/><Tooltip formatter={v => money(Number(v))} contentStyle={{ borderRadius: 10, border: "1px solid #dce5e1" }}/><Area type="monotone" dataKey="equity" name="Home equity" stroke="#75a9a4" fill="url(#equityFill)" strokeWidth={2}/><Area type="monotone" dataKey="balance" name="Loan balance" stroke="#167e83" fill="url(#balanceFill)" strokeWidth={2.5}/>
                </AreaChart> : <BarChart data={chartData} margin={{ top: 12, right: 12, left: 0, bottom: 0 }}><CartesianGrid strokeDasharray="3 4" stroke="#e4e9e7" vertical={false}/><XAxis dataKey="year" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={28}/><YAxis tickFormatter={compact} width={59} tick={{ fontSize: 11 }} axisLine={false} tickLine={false}/><Tooltip formatter={v => money(Number(v))}/><Bar dataKey="principal" name="Principal" stackId="a" fill="#167e83"/><Bar dataKey="interest" name="Interest" stackId="a" fill="#d6a669"/></BarChart>}
              </ResponsiveContainer></div>
              <div className="legend"><span><i style={{background:"#167e83"}}/>{chart === "balance" ? "Loan balance" : "Principal"}</span><span><i style={{background:chart === "balance" ? "#75a9a4" : "#d6a669"}}/>{chart === "balance" ? "Home equity" : "Interest"}</span></div>
            </section>
            <div className="detail-grid">
              <section className="panel detail"><div className="eyebrow">MONTHLY COST</div><h2>Payment breakdown</h2>
                {(() => { const rows = [["Principal",first?.principal ?? 0,"#167e83"],["Interest",first?.interest ?? 0,"#d6a669"],["PMI",first?.pmi ?? 0,"#8c9fae"],["Taxes, insurance & other",((result.m?.taxAnnual ?? 0)+(result.m?.insuranceAnnual ?? 0)+(result.m?.maintenanceAnnual ?? 0))/12+(result.m?.hoaMonthly ?? 0),"#75a9a4"]] as const;
                  const total = rows.reduce((s,r) => s+r[1],0);
                  return <><div className="stack">{rows.map(([label,value,color]) => <div key={label} style={{width:(total ? value/total*100 : 0)+"%",background:color}}/>)}</div><div className="breakdown">{rows.map(([label,value,color]) => <div key={label}><span><i style={{background:color}}/>{label}</span><b>{money(value,2)}</b></div>)}</div></>; })()}
              </section>
              <section className="panel detail" id="comparison"><div className="eyebrow">CAPITAL STRATEGY</div><h2>Points vs. down payment</h2><p className="muted">Same upfront capital · {result.horizon} months</p>
                <div className="comparison-row"><span>Points cost</span><b>{money(result.breakEven?.cost ?? 0)}</b></div>
                <div className="comparison-row"><span>Points NPV</span><b>{money(result.comparison?.pointsNpv ?? 0)}</b></div>
                <div className="comparison-row"><span>Down payment NPV</span><b>{money(result.comparison?.downNpv ?? 0)}</b></div>
                <p className="muted">Lower NPV is preferable. Economic break-even: {result.breakEven?.economic == null ? "not reached" : "month " + result.breakEven.economic}. Simple: {result.breakEven?.simple == null ? "not reached" : "month " + result.breakEven.simple}.</p>
              {result.quotes?.map(({offer, comparison: c, breakEven: b},i) => <div className="quote-result" key={i}><b>{offer.name} · {offer.annualRate}% / {offer.points} points</b><p className="muted">Points NPV {money(c.pointsNpv)} · Down NPV {money(c.downNpv)} · Economic break-even {b.economic === null ? "not reached" : "month " + b.economic}</p></div>)}
              </section>
            </div>
            <section className="panel schedule" id="schedule"><div className="section-head"><div><div className="eyebrow">CASH FLOW DETAIL</div><h2>Amortization schedule</h2></div><div className="schedule-actions"><div className="seg"><button className={table === "annual" ? "selected" : ""} onClick={() => setTable("annual")}>Annual</button><button className={table === "monthly" ? "selected" : ""} onClick={() => setTable("monthly")}>Monthly</button></div><button className="secondary" onClick={exportCsv} aria-label="Export monthly CSV"><Icon name="download" size={16}/> CSV</button></div></div>
              <div className="table-scroll"><table><thead><tr><th>{table === "annual" ? "Year" : "Month"}</th><th>Principal</th><th>Interest</th><th>Extra</th><th>PMI</th><th>Balance</th></tr></thead><tbody>
              {(table === "annual" ? annual.map(a => ({ ...a, period: a.year })) : monthly.map(r => ({ ...r, period: r.month }))).map(r => <tr key={r.period}><td>{r.period}</td><td>{money(r.principal,2)}</td><td>{money(r.interest,2)}</td><td>{money(r.extra,2)}</td><td>{money(r.pmi,2)}</td><td>{money(r.balance,2)}</td></tr>)}
              </tbody></table></div>
            </section>
            <section className="panel assumptions"><h2>Model assumptions</h2><p>Fixed nominal annual rate, monthly payments and cent-rounded interest. Home value stays constant. PMI uses original home value and the entered cancellation threshold. Taxes, insurance, HOA and maintenance stay constant. NPV includes upfront capital, loan payments, PMI and remaining debt at the holding period. Payoff occurs in {summary.payoffMonth} months ({result.payoff}). Estimates exclude tax benefits and refinancing.</p></section>
            </>}
          </div>
        </div>
        <footer>HomeOpt Research Lab <span>·</span> Financial education and research</footer>
      </div>
    </main>
  </div>;
}
