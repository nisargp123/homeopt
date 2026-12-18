# Financial and mathematical audit

## Executive summary

The fixed-rate model reconciles under its stated monthly cent-rounding and opening-balance PMI conventions after the corrections below. Independent Decimal comparisons passed 10,000 seeded cases. This establishes consistency with the tested model, not certification of lender servicing or legal compliance.

**Readiness**: suitable for local educational research with the stated assumptions. Obtain independent lender statement validation and address the medium-risk issues before relying on it for consumer decisions. No public deployment was performed.

## Scope and methods

Reviewed the financial functions, optimizer, heatmap adapters, simplified and research interfaces, existing tests, reference scripts and assumptions. Traced the simple page's inputs through `calculateSimple`, `evaluateWithReasons`, `amortize`, strategy selection and rendering. Exercised horizon changes, cell selection, summary synchronization and return to the best allocation in the local browser. Other interfaces were inspected at source level; they did not receive exhaustive browser automation.

The independent Python reference uses 45-digit Decimal arithmetic and the annuity equation. It computes interest directly from balance times annual percentage divided by 1200 to avoid an intermediate repeating-decimal rate affecting half-cent ties. It separately implements cent-rounded schedules. The TypeScript adapter returns outputs only. No TypeScript intermediate values are used as reference calculations.

## Formula inventory

The mathematical source for the annuity, balance recurrence and discounting is the present value of a finite geometric series. Definitions and conventions below correspond to `lib/finance/mortgage.ts` and `lib/optimizer/index.ts`.

| Quantity | Formula and convention |
| --- | --- |
| Down payment and loan | For price V and down percentage d, D = Vd/100; loan P = V − D. Dollar input is used directly. |
| Monthly P&I | For annual percentage a, r = a/1200 and N = 12 × years, A = Pr / (1 − (1+r)^(-N)). For r = 0, A = P/N. Log/exponential functions reduce cancellation. |
| Interest and principal | I[t] = round(B[t−1]r); scheduled principal Q[t] = min(B[t−1], max(0, A − I[t])). The last installment clears the remaining balance. |
| Extra principal | E[t] = min(B[t−1] − Q[t], extra monthly + scheduled lump sum). B[t] = max(0, round(B[t−1] − Q[t] − E[t])). Payments stop at payoff. |
| Points | round(P × points / 100). Each quote supplies its own rate and points; no rate reduction is inferred. The one-point convention follows [CFPB discount points](https://www.consumerfinance.gov/ask-cfpb/how-should-i-use-lender-credits-and-points-also-called-discount-points-en-136/). |
| PMI | If opening B/V exceeds the configured threshold and the optional maximum month has not passed, monthly PMI = round(P × annual PMI percentage / 1200). Otherwise zero. This models an assumed cancellation request, not automatic statutory termination. |
| Housing | Scheduled P&I + extra + PMI + (annual taxes + insurance + maintenance)/12 + monthly HOA, rounded to cents. Carrying costs continue after payoff in the optimizer account. |
| Equity | V − B[t], with constant home value and no selling costs. |
| Cash to close | D + points + lender fees + other closing costs − lender credits. Credits cannot exceed modeled charges. The basic mortgage cash helper additionally supports prepaid items. |
| Borrowing cost | Points + lender fees − credits + sum of interest and PMI through H. Lifetime uses all loan months. Principal is excluded. Other closing costs affect cash to close, not this cost measure. |
| Retained cash | Available capital − cash to close. The simple page separately funds net non-point charges and applies excess credits to points before testing its earmarked cash limit. |
| Liquid account | L[t] = round(L[t−1](1+g/1200) + monthly budget − regular housing − applied lump sum). Regular housing includes voluntary extra monthly principal. The reserve floor and monthly budget are checked. |
| Wealth | V − B[H] + L[H]. All strategies share starting capital and monthly budget. The return g is an assumption, not a guarantee. |
| NPV | Upfront + sum(C[t]/(1+k/1200)^t). Capital comparison adds discounted terminal debt and compares equal upfront spending on points versus down payment. |
| Break-even | First t when cumulative payment and PMI savings cover incremental upfront cost. Economic break-even also includes the balance advantage and discounts at k. Simple selected-quote comparison uses actual closing-cash differences and PMI streams at the same down payment, with k = 0. |
| Effective annual rate | 100 × ((1+a/1200)^12 − 1), excluding fees. It is not APR. |
| Payoff date | First payment date plus t−1 calendar months, clamped to the target month's final day. |
| Pareto | A dominates B if cost is no higher and initial retained cash no lower, with at least one strict improvement. Comparisons use a half-cent tolerance; duplicate IDs are removed and equal outcomes remain efficient. |

The borrowing-cost separation follows [CFPB loan comparison guidance](https://www.consumerfinance.gov/owning-a-home/compare/compare-loan-estimates/). Lender credits and fees follow the entered model, not a full reproduction of a Loan Estimate. The source distinguishes credits and closing costs.

## Known-answer results

`python3 scripts/known_answer_audit.py` independently reproduces the supplied examples. Analytical results use unrounded payments and balances until display. Cent-rounded results round monthly interest, payment and PMI and adjust the final installment.

| Strategy | Analytical P&I | Analytical interest | Analytical PMI | Analytical cost | Monthly-rounded cost |
| --- | ---: | ---: | ---: | ---: | ---: |
| A, $90,000 down, 6.5%, 0 points | $3,135.99 | $204,477.57 | $0 | $204,477.57 | $204,477.16 |
| B, $86,364 down, 6.25%, 1 point | $3,117.90 | $197,585.68 | $454.55 | $201,676.58 | $201,676.38 |

B has $3,636.36 of points and requires $90,000.36 upfront, exceeding the stated capital by $0.36. At $86,363.64 down the loan is $363,636.36, points are $3,636.36, and the cent-rounded cost is $201,676.94 ($197,586.02 interest and $454.56 PMI). PMI is charged for three months. The unrounded premium for the $363,636 loan is $151.515 per month. Three unrounded premiums total $454.545, while three separately rounded premiums total $454.56. These are different billing conventions, not evidence that the analytical target should replace the monthly schedule.

## PMI interpretation and sensitivity

For many borrower-paid conventional mortgages on covered principal residences, [CFPB cancellation guidance](https://www.consumerfinance.gov/ask-cfpb/when-can-i-remove-private-mortgage-insurance-pmi-from-my-loan-en-202/) describes a written request at 80% of original value, subject to current payments, good payment history, lien and property-value requirements. Automatic termination generally occurs at the date the balance is scheduled to reach 78%, provided the borrower is current. Midpoint termination can also apply. Original value generally means the lower of purchase price and original appraisal. [CFPB compliance bulletin](https://files.consumerfinance.gov/f/201508_cfpb_compliance-bulletin-private-mortgage-insurance-cancellation-and-termination.pdf) explains the distinction between actual-payment request timing and scheduled automatic termination. FHA, VA and lender-paid insurance have different rules.

HomeOpt assumes purchase price equals original value, cancellation at the configured opening-balance threshold, and no delinquency, appraisal or request delay. Setting 78% is an actual-balance approximation and does not implement the statutory scheduled termination rule.

Independent sensitivity for the $450,000 / $90,000 / 15-year / 6.5% versus 6.25% scenario, using only 0 and 1 point:

| Annual PMI | 80% threshold best | Cost |
| ---: | --- | ---: |
| 0% | $86,363.64 down, 1 point | $201,222.38 |
| 0.25% | same | $201,449.66 |
| 0.5% | same | $201,676.94 |
| 1% | same | $202,131.47 |
| 2% | same | $203,040.56 |
| 5% | $90,000 down, 0 points | $204,477.16 |

At 0.5% PMI, thresholds of 78%, 80% and 85% give $202,889.10, $201,676.94 and $201,222.38 respectively. At a five-year horizon with 0.5% PMI and an 80% threshold, zero points and $90,000 down wins at $104,340.79. These are illustrative assumptions, not quotes.

## Randomized and optimization results

`python3 scripts/financial_audit.py` uses seed 20261218, 10,000 cases and 100,000 field comparisons. It includes zero rates, high rates, varied prices and terms, extra payments, month-12 lumps, PMI thresholds and intermediate horizons. After fixes, failures 0, maximum absolute error 0, mean absolute error 0.00. The fields include dollars and month counts, so the aggregate mean is a diagnostic rather than a financial risk measure. The script prints the first eight reproducible failures if any recur. It checks payment, points, horizon principal/interest/extra/PMI/debt, payoff months, nonnegative balance and principal reconciliation.

`python3 scripts/audit_optimizer.py` independently calculates costs, retained cash and debt for 278 displayed cells across 19 PMI/horizon configurations. It found zero mismatches, including best-cell selection and feasibility. It also compares a $1,000 grid plus affordability and PMI boundaries in four cases. The displayed result was no worse than that sampled grid; its two-cent advantage in three cases comes from a cent-rounded affordability boundary. This is not a proof of continuous optimality. A separate test checks Pareto results against pairwise dominance on 200 seeded outcomes.

## Findings and corrections

| Severity | Finding | Resolution |
| --- | --- | --- |
| High | Floating-point rounding sometimes rounded half-cent charges down. | Scale-aware half-cent rounding and regression tests. |
| High | Floating-point division could charge PMI at exact threshold equality. | Compare balances to the threshold with a floating-point tolerance; added boundary regression. |
| Medium | Simple cash adapter and affordability boundary disagreed when credits exceeded non-point charges. | Consistently allocate credits to charges then points, and test the boundary. |
| Medium | Quote LTV bounds were absent from simple candidate generation. | Include both LTV boundaries. |
| Medium | Selected quote break-even ignored differences in closing cash and PMI between offers. | Compare actual closing cash and payment streams at the same down payment; advanced display uses the same result. |

## Remaining risks and limitations

* **High for production advice**: PMI timing is a simplified assumption. Confirm actual value, cancellation eligibility, scheduled termination, premiums and servicing rules with the lender.
* **Medium**: Grid optimization finds the best enumerated candidate. Discontinuities, quote bands and rounding can produce better untested allocations. The research workspace and simple page use different grids.
* **Medium**: Borrowing cost subtracts all lender credits while excluding other closing costs. Comparing offers with different non-loan closing costs can favor credits that offset those costs. Compare cash to close and full Loan Estimates separately.
* **Medium**: Extreme rates and long terms can amplify cent-rounding residuals into a large final installment. Actual lender conventions vary. No universal lender rate or points schedule is assumed.
* **Medium**: The simple selected-quote break-even uses a zero discount rate and a lowest-cost eligible zero-point comparator, which may be from another lender. The generic points function assumes identical PMI and fees. Neither models taxes or sale costs.
* **Low**: Property value, ownership costs and investment return remain constant. Actual closing disclosures include adjustments and prepaids beyond the simple calculator. Floating-point inputs and rounding can differ from lender systems.
* **Low**: The browser check covered the simple page's selection and horizon flows. Full end-to-end coverage of every research control and export remains outstanding.

## Reproduction

From the repository root, with Node 24 and Python 3:

```sh
npm ci
python3 scripts/known_answer_audit.py
python3 scripts/financial_audit.py
python3 scripts/audit_optimizer.py
npm run lint
npm run typecheck
npm test
npm run build
```

The audit adapters use Node's TypeScript stripping and a local import resolver. The 10,000-case comparison checks the mortgage schedule, while the optimizer script checks selected simple-page configurations. Additional real lender statements and independently reviewed quote fixtures remain valuable.
