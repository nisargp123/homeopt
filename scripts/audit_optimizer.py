"""Independent checks of evaluated simple-calculator cells and PMI sensitivity."""
from decimal import Decimal as D, ROUND_FLOOR
from pathlib import Path
import json, subprocess
from financial_audit import reference, cent, ROOT

def run():
    cases=[dict(price=450000,cash=90000,baseRate=6.5,years=15,holdingYears=15,pmi=p,threshold=t)
           for p in [0,.25,.5,1,2,5] for t in [78,80,85]]
    cases += [dict(price=450000,cash=90000,baseRate=6.5,years=15,holdingYears=5,pmi=.5,threshold=80)]
    proc=subprocess.run(["node","--import","./scripts/audit-resolve.mjs","--experimental-strip-types",
                         "scripts/audit-optimizer.ts"],cwd=ROOT,input=json.dumps(cases),text=True,
                        capture_output=True,check=True)
    results=json.loads(proc.stdout)
    failures=[]
    sensitivity=[]
    count=0
    for c,result in zip(cases,results):
        evaluated=[]
        for cell in result["cells"]:
            d=D(str(cell["down"])); pt=D(str(cell["points"]))
            price=D(str(c["price"])); cash=D(str(c["cash"]))
            upfront=d+cent((price-d)*pt/100)
            expected_kind=("unaffordable" if d>cash else
                "ineligible" if d<cent(price*D(".03")) or (d>=price and pt>0) else
                "unaffordable" if upfront>cash else "feasible")
            count+=1
            if cell["kind"]!=expected_kind:
                failures.append([c,cell,"kind",expected_kind])
            if expected_kind!="feasible": continue
            ref=reference(dict(price=c["price"],down=cell["down"],rate=float(D(str(c["baseRate"]))-(D(".25") if pt else 0)),
                years=c["years"],points=cell["points"],extra=0,lump=0,pmi=c["pmi"],
                threshold=c["threshold"],horizon=c["holdingYears"]*12))
            cost=ref["interest"]+ref["pmi"]+ref["points"]
            for key,expected in [("cost",cost),("retained",cash-upfront),("debt",ref["debt"])]:
                if abs(D(str(cell[key]))-expected)>D(".005"):
                    failures.append([c,cell,key,str(expected)])
            evaluated.append((cost,pt,-d,cell["id"]))
        best=min(evaluated)[3] if evaluated else None
        if best!=result["best"]: failures.append([c,"best",best,result["best"]])
        chosen=next((x for x in result["cells"] if x["id"]==best),None)
        sensitivity.append(dict(pmi=c["pmi"],threshold=c["threshold"],years=c["holdingYears"],best=chosen))
    # Independently search a finer $1,000 grid plus exact affordability and PMI
    # boundaries. This is a sensitivity check, not a continuous proof.
    dense=[]
    for idx in [0,7,10,len(cases)-1]:
        c=cases[idx]; price=D(str(c["price"])); cash=D(str(c["cash"]))
        choices=[]
        for pt in [D(0),D(1)]:
            boundary=((cash-price*pt/100)/(1-pt/100)).quantize(D(".01"),rounding=ROUND_FLOOR)
            downs={D(x) for x in range(0,int(cash)+1,1000)}
            downs.update([boundary,price*(100-D(str(c["threshold"])))/100,price*D(".2")])
            for down in downs:
                if down<price*D(".03") or down>cash or down+cent((price-down)*pt/100)>cash: continue
                ref=reference(dict(price=c["price"],down=float(down),rate=c["baseRate"]-(.25 if pt else 0),
                    years=c["years"],points=float(pt),extra=0,lump=0,pmi=c["pmi"],
                    threshold=c["threshold"],horizon=c["holdingYears"]*12))
                choices.append((ref["interest"]+ref["pmi"]+ref["points"],pt,down))
        best=min(choices)
        displayed=D(str(sensitivity[idx]["best"]["cost"]))
        dense.append(dict(case=idx,dense_cost=str(best[0]),points=str(best[1]),down=str(best[2]),
                          displayed_minus_dense=str(displayed-best[0])))
    print(json.dumps(dict(cells=count,failures=len(failures),examples=failures[:3],
                          sensitivity=sensitivity,dense=dense),indent=2))
    if failures: raise SystemExit(1)

if __name__=="__main__": run()
