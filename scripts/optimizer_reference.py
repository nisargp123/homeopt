"""Independent Decimal reference for a one-year fixed mortgage comparison."""
from decimal import Decimal as D, ROUND_HALF_UP, getcontext
getcontext().prec = 45

def cents(x):
    return x.quantize(D(".01"), rounding=ROUND_HALF_UP)

def reference(price, down, annual, years, points, credits, fees, budget, capital, horizon):
    loan = price - down
    r = annual / 1200
    payment = cents(loan / (years * 12) if not r else loan*r/(1-(1+r)**(-years*12)))
    upfront = down + cents(loan*points/100) + fees - credits
    balance = loan
    interest_total = D(0)
    for month in range(1, horizon+1):
        if not balance:
            break
        interest = cents(balance*r)
        principal = balance if month == years*12 else min(balance, payment-interest)
        balance = cents(balance-principal)
        interest_total += interest
    return dict(payment=payment, upfront=upfront, retained=capital-upfront,
                debt=balance, borrowing_cost=interest_total+cents(loan*points/100)+fees-credits)

if __name__ == "__main__":
    print(reference(D(300000), D(60000), D(6), 30, D(1), D(1000), D(2000), D(2500), D(90000), 12))
