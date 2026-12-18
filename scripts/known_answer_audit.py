"""Analytical and cent-rounded checks for the supplied 15-year examples."""
from decimal import Decimal as D, getcontext
from financial_audit import reference, cent
getcontext().prec=45
for down,rate,points in [(D(90000),D("6.5"),D(0)),(D(86364),D("6.25"),D(1)),
                         (D("86363.64"),D("6.25"),D(1))]:
    p=D(450000)-down
    r=rate/1200
    payment=p*r/(1-(1+r)**-180)
    balance=p
    months=0
    while balance>D(360000) and months<180:
        balance=balance*(1+r)-payment
        months+=1
    interest=payment*180-p
    pmi=p*D(".5")/1200*months
    cost=p*points/100
    rounded=reference(dict(price=450000,down=float(down),rate=float(rate),years=15,
        points=float(points),extra=0,lump=0,pmi=.5,threshold=80,horizon=180))
    print(dict(down=str(down),loan=str(p),upfront=str(down+cent(cost)),
        analytical_payment=str(cent(payment)),analytical_interest=str(cent(interest)),
        analytical_pmi=str(cent(pmi)),analytical_cost=str(cent(interest+pmi+cost)),
        rounded_interest=str(rounded["interest"]),rounded_pmi=str(rounded["pmi"]),
        rounded_cost=str(rounded["interest"]+rounded["pmi"]+rounded["points"])))
