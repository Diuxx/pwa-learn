# Learn

Learn is a mobile-first PDF reader. Open a file from your device, turn pages,
zoom and trim white margins. After the first successful production load the
reader can open local documents offline.

Your PDF stays on the device. Closing it clears the reading session. The
library, saved progress and annotations are outside this first milestone.

## Quick start

Use Node.js 22.13 or later and npm. Node 24 is recommended.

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
