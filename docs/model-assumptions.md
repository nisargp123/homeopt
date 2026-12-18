# Model assumptions

- Loans have fixed nominal annual rates, monthly end-of-period payments and whole-year terms of up to 100 years. Rates and points are independent inputs.
- Actual quote pricing applies only within the user-confirmed down-payment range. Without a wider range, the quote is evaluated at its specified down payment. Hypothetical scenarios are labeled separately.
- Points are charged on original loan principal. Credits offset modeled points, fees and closing costs. Credits exceeding these charges are rejected, and cannot fund the down payment or produce cash back.
- Taxes, insurance, HOA and maintenance remain constant and continue after payoff. Home value equals purchase price. Equity excludes selling costs.
- Interest and scheduled payments are rounded to cents. The final contractual installment absorbs rounding residuals. Extra principal follows scheduled principal, and payments are capped at the remaining balance.
- PMI uses original purchase price and opening balance. It stops when the opening LTV reaches the entered cancellation threshold. Actual lender rules can differ.
- The monthly budget funds regular housing costs and chosen extra monthly principal. Lump sums draw on the liquid account. Cash must remain above the reserve floor after each modeled month.
- Initial retained cash and unspent monthly budget earn the entered nominal annual return, compounded monthly. Returns are hypothetical and can be negative in reality. The model applies one constant rate to all liquid funds, including reserves.
- Wealth at the selected horizon equals home equity plus the liquid account. No taxes on investment returns, transaction costs, inflation, appreciation, tax deductions or sale costs are modeled.
- Borrowing costs include interest, PMI, points and lender fees less credits. Other closing costs affect cash to close but are excluded from borrowing cost. Principal repayment builds equity and is excluded from borrowing cost.
- Grid results are optimal only among the enumerated candidates. The search is bounded to keep the browser responsive. Outcomes may change with grid resolution.
- All amounts are USD. Confirm actual lender terms and disclosures before making financial decisions.

## Simple calculator assumptions

Default pricing is hypothetical. Its editable rate adjustments are examples and do not represent lender offers. The default PMI rate is 0.5% annually, with cancellation at 80% original LTV. Enter actual quotes in advanced settings to replace examples. Quotes apply only to the selected term and confirmed down-payment range.

Available cash is earmarked for down payment and points. Other closing charges are funded separately; lender credits offset charges before points. Taxes, insurance, HOA and investment returns are excluded from the simple comparison. Effective annual rate reflects monthly compounding and excludes fees. Results are optimal only among the discrete candidates evaluated.

The simple calculator’s illustrative schedule covers 0–4 points in 0.5-point increments by default. Each rate adjustment is independently editable. Maximum discount points filters both illustrative levels and entered quotes; it does not establish a lender cap. To compare higher levels, increase the maximum and enter the corresponding pricing. No missing rate-and-point combinations are generated.
