# GitHub and Vercel deployment

HomeOpt uses Next.js 16, React, TypeScript, Tailwind CSS and Recharts. Calculations run locally in the browser. No API keys, database, environment variables or paid services are required.

## Verify locally

Use Node.js 24 and npm.

```sh
npm ci
python3 scripts/check_secrets.py --history
npm run lint
npm run typecheck
npm test
npm run build
python3 scripts/check_secrets.py --build
npm start
```

The local production server uses port 3001. Use `npm run dev` for development. Python is needed for the audit and secret-check scripts, not for the deployed application.

## GitHub

Review the complete working tree with `git status --short` and inspect the files before staging. In this checkout most application files were initially untracked. Include the application, library, lockfile, documentation, scripts, configuration and `.github/workflows/validate.yml` in the commit. Keep local environment files, private keys and `.vercel/` out of Git.

The validation workflow runs on pushes and pull requests with read-only repository permissions. The secret scanner checks common credential patterns and sensitive filenames in publishable files and Git history. It does not prove that every possible secret is absent. Review the diff and use GitHub secret scanning where available. If a real credential has ever been committed, revoke it and address the history before making the repository public.

Review licensing and repository visibility separately before publishing. No visibility changes or pushes are performed by this setup.

## Vercel

1. Import the intended GitHub repository into Vercel.
2. Select the Next.js framework preset and the repository root. Node 24 is pinned in `package.json`.
3. Use `npm ci` as the install command and `npm run build` as the build command. Leave the output directory at the Next.js default.
4. No environment variables are required. Review the deployment settings and preview before publishing to production.

Vercel documents its [Next.js integration](https://vercel.com/docs/frameworks/full-stack/nextjs) and [build settings](https://vercel.com/docs/builds/configure-a-build). The financial model is educational. Review [the audit](FINANCIAL_AUDIT.md), especially PMI assumptions, before public use.
