import { calculateSimple, defaultSimpleSettings } from "../lib/simple-calculator.ts";
import { readFileSync } from "node:fs";
const cases=JSON.parse(readFileSync(0,"utf8"));
const results=cases.map((c: {price:number;cash:number;baseRate:number;years:number;holdingYears:number;pmi:number;threshold:number})=>{
  const r=calculateSimple(c,{...defaultSimpleSettings,pmiRate:c.pmi,pmiCancelLtv:c.threshold,
    pricing:[{points:0,adjustment:0},{points:1,adjustment:-0.25}]});
  return {best:r.best?.id??null,cells:r.cells.map(x=>({id:x.id,down:x.down,points:x.points,kind:x.kind,
    cost:x.strategy?.horizonCost,retained:x.strategy?.retained,debt:x.strategy?.debt}))};
});
process.stdout.write(JSON.stringify(results));
