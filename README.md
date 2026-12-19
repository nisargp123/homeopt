# HomeOpt — Mortgage Financing Optimizer

[**Live demo**](https://homeopt.vercel.app/) · [Methodology](docs/financial-mathematics.md) · [Validation](docs/validation.md)

HomeOpt is a browser-based financial modeling and constrained optimization project by Neil Patel, a Data Science student at UNC–Chapel Hill. It helps compare down payments, mortgage discount points, and lender quotes under a limited cash budget.

## What it demonstrates

- **Financial modeling:** Fixed-rate amortization, closing cash, PMI assumptions, and borrowing-cost calculations.
- **Optimization:** Deterministic grid search over feasible down payment/discount point combinations; advanced trade-off and Pareto analysis.
- **Data visualization:** Interactive allocation heatmaps, schedules, and comparison of feasible strategies.
- **Validation:** Vitest unit tests, TypeScript checks, and independent Python Decimal reference calculations.

Built with Next.js, React, TypeScript, Tailwind CSS, Recharts, Vitest, and Python. No accounts, databases, paid APIs, or environment variables are required.

## Try it

1. Enter a home price, available cash, rate, and loan term.
2. Explore the heatmap of down payment versus points.
3. Select a feasible allocation to compare estimated borrowing costs and payments.
4. Use advanced settings for actual lender quotes and explicit assumptions.

## Run locally

Use Node.js 24 and npm.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:3001](http://127.0.0.1:3001). The standalone Phase 1 calculator remains available at [/calculator](http://127.0.0.1:3001/calculator).

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm start
```

## Deployment

See [GitHub and Vercel deployment](docs/deployment.md) for build commands, security checks and import settings. No environment variables are required.

## Simple calculator

The home page automatically compares down payments and discount points. Enter the home price, available cash, base rate and term. The heatmap defaults to the full loan term; choose 5, 10 or 15 years to change the analysis horizon. Available cash can be entered in dollars or as a percentage of the home price. Select any feasible heatmap cell to inspect its results.

Default point pricing and PMI are illustrative. Expand Advanced settings to edit assumptions or enter actual lender quotes with confirmed eligibility ranges. Closing costs and emergency reserves are excluded from the simple cash input. The 20% down, zero-point benchmark appears only when feasible.

Advanced analysis contains schedules, offer comparisons and methodology. The original dashboard remains at [/research](http://127.0.0.1:3001/research).

## Full research workspace workflow

1. Enter the purchase price, cash available, reserves, monthly housing budget and expected holding period.
2. Enter each lender's actual offers, including pricing restrictions. A quote defaults to its confirmed down payment. Enter a wider range only when the lender confirms that pricing applies throughout it. Hypothetical offers are labeled separately.
3. Choose the objective and run the grid search. Adjust grid steps to trade precision for speed.
4. Explore the central allocation heatmap. Switch between points dollars and percentage, or color by borrowing cost, required housing payment or retained cash. Select a marker to update the schedule and capital breakdown. The lowest-cost button uses the current term and extra-payment setting.
5. Compare preferred-down and no-points baselines, then inspect the cost-versus-liquidity frontier and advanced analysis.

## Project structure

- `app/` contains the Next.js dashboard and the original calculator.
- `lib/finance/` contains fixed-rate amortization and cash-flow functions.
- `lib/optimizer/` contains grid search, feasibility, ranking and Pareto analysis.
- `scripts/` contains independent Python Decimal references.
- `docs/` describes [financial mathematics](docs/financial-mathematics.md), [assumptions](docs/model-assumptions.md) and [validation](docs/validation.md).
- [ROADMAP.md](ROADMAP.md) records scope and future work.

HomeOpt provides educational estimates. Quotes, eligibility and costs must be verified with the lender. No accounts, databases or paid services are required. The live demo is hosted on Vercel.
