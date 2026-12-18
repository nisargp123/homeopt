from decimal import Decimal as D, getcontext, ROUND_HALF_UP
getcontext().prec = 45
def cents(value):
    return value.quantize(D(".01"), rounding=ROUND_HALF_UP)
for principal, annual, months in [(300000, 6, 360), (200000, 0, 240), (100000, 12, 12)]:
    balance, r = D(principal), D(annual) / 1200
    payment = cents(balance / months if not r else balance * r / (1 - (1 + r) ** -months))
    total_interest = D(0)
    print(f"Principal {principal}, annual rate {annual}%, months {months}, payment {payment}")
    for month in range(1, months + 1):
        interest = cents(balance * r)
        principal_paid = balance if month == months else min(balance, payment - interest)
        balance = cents(balance - principal_paid)
        total_interest += interest
        if month in (1, 12, months):
            print(f"  Month {month}: principal {principal_paid}, interest {interest}, balance {balance}")
    print(f"  Lifetime interest {total_interest}")
