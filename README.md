# Learn

Learn is a mobile-first personal PDF reader in development. This initial release
provides the Nicolabz application shell, local UI assets and an offline-ready
start page. The library, PDF reader and annotations are still to come.

## Quick start

Use Node.js 20 or later and npm.

```sh
npm ci
npm run dev
```

Open [localhost:8081](http://localhost:8081). On Windows you can also run
`lancer.bat`. On Linux use `sh lancer.sh`.

## Deployment

The static site uses Nginx. Use `ops/deploy.sh` to publish or roll back,
`ops/check.sh` to verify the site and `ops/clean.sh --dry-run` to preview removal.
See the [usage guide](docs/USAGE.md) before deploying.
