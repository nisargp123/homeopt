# Validation

Run `npm test` for the Vitest suite, then `npm run lint`, `npm run typecheck` and `npm run build`.

## Independent references

The following payments were calculated separately using Python Decimal at 45-digit precision with the annuity formula.

| Principal | Annual rate | Months | Unrounded payment | Expected cents |
| --- | --- | --- | --- | --- |
| $300,000 | 6% | 360 | 1798.651575458257 | $1,798.65 |
| $200,000 | 0% | 240 | 833.333333333333 | $833.33 |
| $100,000 | 12% | 12 | 8884.878867834171 | $8,884.88 |

For the first case, first-month interest is $300,000 × 0.005 = $1,500. Principal is $298.65 and the balance is $299,701.35.

## Invariants

Tests reconcile scheduled and extra principal with the original loan, payments with principal plus interest, and each closing balance with its opening balance less principal. They check nonnegative balances, early payoff, zero rates, final rounding, PMI, closing cash, discounting, equal-capital comparisons, invalid inputs and calendar dates.

## Scope

These tests validate the stated model. They do not certify compliance with a particular lender’s servicing or disclosure rules. Additional lender statement fixtures and independent review remain useful.

Reproduce independent decimal schedule calculations with `python3 scripts/reference.py`. For the $300,000 reference, month 12 closes at $296,316.00 and lifetime interest is $347,515.44.

## Optimizer validation

Run `python3 scripts/optimizer_reference.py` for a separate 45-digit Decimal calculation. The reference uses a $300,000 price, $60,000 down, 6% for 30 years, one point, $2,000 fees and a $1,000 credit. It gives $63,400 upfront, $26,600 retained from $90,000, a $1,438.92 monthly payment, $237,052.79 debt after 12 months and $17,719.83 borrowing cost through month 12.

Optimizer tests cover locked and bounded down payments, quote boundaries, credits, PMI thresholds, budget and reserve rejection, lump sums, ranking, payoff, horizon debt, consistent cash accumulation, equal outcomes and Pareto dominance. The reference script is independent of the TypeScript implementation. Grid search is deterministic for identical inputs.

## Heatmap validation

`lib/optimizer/heatmap.test.ts` checks candidate thresholds, quote-specific pricing, actual loan-dependent points costs, PMI cancellation, cash to close, borrowing-cost accounting, rejection reasons, lowest-cost selection and synchronized strategy details. The interface also supports keyboard selection of markers. Run `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` for the complete checks.

## Simple calculator validation

`lib/simple-calculator.test.ts` covers cash unit conversion, candidate generation, quote eligibility, benchmark feasibility and cost differences, invalid inputs and the five-input server-rendered interface. Benchmark reference values were calculated independently with Python Decimal using the annuity formula and monthly cent rounding. Run the full checks with `npm run lint`, `npm run typecheck`, `npm test` and `npm run build`.

Simple calculator tests cover the default 0–4 point schedule, maximum-points filtering, and preservation of actual quoted rates above four points.
