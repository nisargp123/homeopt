"""Independent Decimal audit. Run: python3 scripts/financial_audit.py
Requires installed npm dependencies and Node. Uses Node 24 type stripping.
"""
from decimal import Decimal as D, ROUND_HALF_UP, getcontext
from pathlib import Path
import json, random, subprocess
getcontext().prec = 45
ROOT = Path(__file__).resolve().parents[1]

def cent(x):
    return x.quantize(D(".01"), rounding=ROUND_HALF_UP)

def reference(c):
    p = D(str(c["price"])) - D(str(c["down"]))
    r = D(str(c["rate"])) / 1200
    n = c["years"] * 12
    payment = cent(p / n if not r else p * r / (1 - (1+r)**(-n)))
    points = cent(p * D(str(c["points"])) / 100)
    balance = p
    totals = dict.fromkeys(("principal", "interest", "extra", "pmi"), D(0))
    horizon_totals = totals.copy()
    debt, months, min_balance = p, 0, p
    for t in range(1, n+1):
        if balance <= 0:
            break
        interest = cent(balance*D(str(c["rate"]))/1200)
        principal = balance if t == n else min(balance, max(D(0), payment-interest))
        extra = min(balance-principal, D(str(c["extra"])) + (D(str(c["lump"])) if t == 12 else 0))
        pmi = cent(p*D(str(c["pmi"]))/1200) if balance*100 > D(str(c["price"]))*D(str(c["threshold"])) else D(0)
        balance = cent(balance-principal-extra)
        min_balance = min(min_balance, balance)
        for key, value in zip(totals, (principal, interest, extra, pmi)):
            totals[key] += value
        months = t
        if t <= c["horizon"]:
            horizon_totals = totals.copy()
            debt = balance
    return dict(payment=payment, points=points, **horizon_totals, debt=debt,
                months=D(months), minBalance=min_balance,
                reconciliation=cent(totals["principal"]+totals["extra"]-p))

def cases():
    rng = random.Random(20261218)
    out = []
    for _ in range(10000):
        price = rng.choice([1000, 10000, 100000, 450000, 2000000, 10000000]) + rng.randrange(100)/100
        down = float(cent(D(str(price))*D(rng.choice([0, 3, 10, 20, 22, 30, 50, 99]))/100))
        years = rng.choice([1, 5, 15, 20, 30, 40])
        out.append(dict(price=price, down=down, rate=rng.choice([0, .01, 2.5, 4, 6.25, 6.5, 12, 25]),
                        years=years, points=rng.choice([0, .5, 1, 2, 4, 5.25]),
                        extra=rng.choice([0, 0, 100, 1000]), lump=rng.choice([0, 0, 5000]),
                        pmi=rng.choice([0, .25, .5, 1.5]), threshold=rng.choice([78, 80, 85]),
                        horizon=rng.randint(1, years*12)))
    return out

def main():
    data = cases()
    proc = subprocess.run(["node", "--experimental-strip-types", "scripts/audit-engine.ts"],
                          cwd=ROOT, input=json.dumps(data), text=True, capture_output=True, check=True)
    actual = json.loads(proc.stdout)
    max_error = D(0)
    error_sum = D(0)
    fields = failures = 0
    examples = []
    for i, (c, got) in enumerate(zip(data, actual)):
        expected = reference(c)
        bad = {}
        for key, value in expected.items():
            err = abs(D(str(got[key]))-value)
            max_error = max(max_error, err)
            error_sum += err
            fields += 1
            if err > D(".005"):
                bad[key] = [str(value), str(got[key]), str(err)]
        if bad:
            failures += 1
            if len(examples) < 8:
                examples.append(dict(index=i, input=c, errors=bad))
    print(json.dumps(dict(seed=20261218, scenarios=len(data), fields=fields, failures=failures,
                          max_absolute_error=str(max_error), mean_absolute_error=str(error_sum/fields),
                          examples=examples), indent=2))

if __name__ == "__main__":
    main()
