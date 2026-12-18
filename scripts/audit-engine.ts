import { amortize, monthlyPayment, pointsCost } from "../lib/finance/mortgage.ts";
import { readFileSync } from "node:fs";
const cases=JSON.parse(readFileSync(0,"utf8"));
const results=cases.map((c: {price:number;down:number;rate:number;years:number;points:number;extra:number;lump:number;pmi:number;threshold:number;horizon:number})=>{
  const rows=amortize({price:c.price,downPayment:c.down,annualRate:c.rate,years:c.years,points:c.points,
    extraMonthly:c.extra,lumpSums:{12:c.lump},pmi:{annualRate:c.pmi,cancelLtv:c.threshold}});
  const slice=rows.slice(0,c.horizon);
  const sum=(key:"principal"|"interest"|"extra"|"pmi")=>Math.round(slice.reduce((a,r)=>a+r[key],0)*100)/100;
  return {payment:monthlyPayment(c.price-c.down,c.rate,c.years*12),points:pointsCost(c.price-c.down,c.points),
    principal:sum("principal"),interest:sum("interest"),extra:sum("extra"),pmi:sum("pmi"),
    debt:slice.at(-1)?.balance??c.price-c.down,months:rows.length,
    minBalance:Math.min(c.price-c.down,...rows.map(r=>r.balance)),
    reconciliation:Math.round((rows.reduce((a,r)=>a+r.principal+r.extra,0)-(c.price-c.down))*100)/100};
});
process.stdout.write(JSON.stringify(results));
