# Financial mathematics

Amounts are USD. Rates and points are percentages. Calculations live in `lib/finance/mortgage.ts`.

## Loan and payment

Let `P = V - D`, where `V` is purchase price and `D` is the down payment. A percentage down payment `d` gives `D = V × d / 100`. The inverse is `d = 100 × D / V`.

For annual nominal rate `a` in percent, monthly rate `r = a / 1200`, and `N = 12 × years` installments, the present value of a level payment `A` is `P = A × sum((1+r)^(-t), t=1..N)`. Thus `A = P × r / (1 - (1+r)^(-N))`. At zero interest, `A = P / N`. The implementation uses log1p and expm1 for numerical stability.

## Amortization

With opening balance `B[t-1]`, interest is `I[t] = r × B[t-1]`. Scheduled principal `Q[t]` is the smaller of the opening balance and `A - I[t]`, bounded below by zero. Extra principal `E[t]` is the requested monthly extra plus any scheduled lump sum, capped at the balance after scheduled principal. The closing balance is `B[t] = max(0, B[t-1] - Q[t] - E[t])`. The final contractual installment clears any rounding residual. Rows stop at payoff.

Interest, payments and balances are rounded to cents. Lifetime interest is the sum of row interest. Total loan cash flows equal original principal plus lifetime interest. Equity is `V - B[t]` with constant home value. Payoff date is the first payment date plus `t - 1` calendar months, clamped to the target month’s last day.

## Ownership and closing

Monthly housing cost is loan payment including extra principal plus PMI, annual taxes, insurance and maintenance divided by 12, and monthly HOA. PMI is `P × annual PMI rate / 1200` while opening balance divided by original price exceeds the cancellation LTV. An optional maximum month also ends PMI.

One point costs 1% of the original loan. Points cost is `P × points / 100`. Cash to close is down payment plus points, closing costs and prepaid items. No seller credits or escrow adjustments are assumed.

## Break-even and equal capital

Simple break-even is the first month when cumulative payment and PMI savings from an offer cover its upfront points cost. Economic break-even discounts these savings and adds the discounted difference in outstanding balances at that month. A null result means no crossing during the modeled schedules. Zero-cost offers return month zero.

For the capital comparison, the points scenario pays `D + P × points / 100` upfront. The alternative increases its down payment by exactly the points cost and retains the baseline rate. Each scenario includes its own PMI and outstanding balance at the holding horizon. Closing costs and ownership expenses common to both scenarios are excluded.

## Net present value

With annual discount percentage `k`, upfront capital `C0`, monthly financing outflows `C[t]`, holding horizon `H`, and remaining balance `B[H]`, financing cost is `C0 + sum(C[t] / (1+k/1200)^t, t=1..H) + B[H] / (1+k/1200)^H`. The generic `financingNpv` function calculates upfront plus discounted cash flows. The comparison adds terminal debt separately. Lower cost is preferable under these assumptions.

## Capital allocation and grid search

For each entered offer, let `V` be price, `D` down payment and `P = V - D` the loan. The model enumerates down payments and extra monthly principal in user-selected dollar steps, including endpoints, the preferred amount and confirmed quote boundaries. A locked down payment is the sole candidate. Each quote has its own rate, term, points, credits, fees, PMI and eligibility band. Actual quotes default to an exact down percentage. A wider band is used only when entered explicitly. No interpolation or rate-per-point rule is applied.

Upfront cash is `U = D + round(P × points / 100) + fees + closing costs - credits`. Credits cannot exceed the modeled charges. Initial liquid cash is `L[0] = available capital - U`. Candidates must meet the entered down bounds, quote bounds and LTV limits, and retain the required reserves. Monthly regular housing costs include principal, interest, PMI, taxes, insurance, HOA, maintenance and chosen extra principal. Every scheduled month must fit the budget. Lump sums are paid from liquid cash, capped at remaining principal.

For monthly budget `M`, regular housing outflow `R[t]`, applied lump sum `S[t]` and assumed annual return `g` in percent, liquid cash evolves as `L[t] = round(L[t-1] × (1 + g / 1200) + M - R[t] - S[t])`. After payoff, regular ownership costs continue. The account must stay above the reserve floor throughout the modeled loan and evaluation period. Identical starting capital and monthly budgets are used for every strategy. Returns are assumptions and are not guaranteed.

At horizon `H`, projected wealth is `V - B[H] + L[H]`, where `B[H]` is remaining mortgage debt. The liquid account includes both initial retained cash and unspent monthly budget. Borrowing cost through `H` is points plus lender fees less credits, plus interest and PMI paid through `H`. Lifetime cost uses all loan months. Principal is excluded from borrowing cost. The monthly objective uses the first required housing installment, excluding voluntary extra principal and lump sums. The dashboard also reports peak regular housing cost including chosen monthly extra principal. Liquidity ranks initial retained cash, payoff ranks months to payoff, and wealth ranks projected wealth at the horizon.

## Pareto frontier

Strategy A dominates B when A has no greater horizon borrowing cost and no less initial retained cash, with a strict improvement in at least one measure. The implementation uses a half-cent numerical tolerance on comparisons and removes repeated strategy IDs. Distinct strategies with equal outcomes remain efficient. The frontier contains strategies for which no other feasible candidate dominates them. It applies to the enumerated grid, so a finer grid can reveal additional trade-offs.

## Interactive allocation heatmap

The heatmap reuses `evaluateWithReasons` for each entered offer and candidate down payment. It holds loan term, holding horizon and extra monthly principal fixed. Candidate rows include the user’s grid, preferred payment, quote boundaries, 20% down and each PMI threshold with adjacent cents where within the allowed range. A locked payment produces one row.

The dollar coordinate is `round((V - D) × points / 100)`. The points coordinate uses the entered points percentage directly. Each marker represents actual entered pricing or an illustrative scenario explicitly labeled by the user. No intermediate rate or quote is synthesized. Outside an offer’s eligibility range, a diamond shows the unavailable coordinate implied by its points schedule. Gray markers indicate an eligible offer that fails a capital, reserve or budget constraint. Hover, focus or select a marker for the reason.

Down-payment rows are evenly spaced as discrete candidates and carry dollar and percentage labels. The horizontal coordinate is linear. When several offers share a coordinate, the lowest-cost feasible offer determines its color. Select the marker to inspect individual offers. The outline marks the lowest-cost feasible candidate for the current term and extra-payment setting. The selected allocation has a separate outline.

Borrowing cost is `interest through H + points cost + lender fees + PMI through H - lender credits`. Other closing costs are included in cash to close. For the allocation bar, credits offset fees and other closing costs first, then points. The effective annual rate shown is `100 × ((1 + annualRate / 1200)^12 - 1)`, excluding fees. It is not APR.

The color scale is continuous between the minimum and maximum feasible values. Green means lower cost or payment and higher retained cash. Baselines use the same capital, term, horizon and extra-payment setting. A missing eligible preferred-down or zero-point quote is shown as unavailable. The heatmap is limited to 40 regular grid intervals and 600,000 candidate-months to keep local calculations responsive.

## Simple calculator

Cash entered as a percentage is converted to dollars using purchase price × percentage / 100. The calculator evaluates the existing fixed-rate strategy engine at discrete down payments and entered point prices. Points cost is original loan × points / 100, rounded to cents. Candidate down payments include the affordable boundary for each offer, 20% down, eligibility boundaries and PMI cancellation thresholds.

The benchmark is the feasible zero-point offer with lowest borrowing cost at exactly 20% down. Savings equal benchmark holding-period borrowing cost minus selected holding-period borrowing cost. Both use the same purchase price, term and holding period. The simple calculator does not interpolate rates or point prices.

The simple calculator defaults to the full loan term. Shorter horizon options are capped at the loan term. Selected points show economic break-even using the existing engine at the same down payment and a comparable zero-point offer, with a zero discount rate.

For selected actual quotes, the simple calculator compares closing-cash differences and each offer’s payment and PMI streams at the same down payment. See [the financial audit](FINANCIAL_AUDIT.md) for conventions and validation.
