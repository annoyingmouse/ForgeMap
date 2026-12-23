# Contributing

Keep changes small. ForgeMap deliberately has no runtime dependencies, framework or build step, and uses only public data without credentials.

## Before sending a change

Once, run `npm install` and `npx playwright install chromium firefox webkit` (add `--with-deps` on Linux).

```bash
npm run lint
npm test
npm run test:browser
```

Tests must not use the network. Use British English in documentation and on screen.

For visual changes, look at the result as well: the tests cannot tell whether it looks right. For widgets, run `npm run gallery` and open `gallery/index.html`. Do not commit anything generated from real activity.

If you change how widgets look, regenerate the examples in `docs/widgets/`; a test compares them with the renderer. Put new figures in `renderers/statistics.js`, with a definition in `docs/statistics.md` and an expected value worked out by hand.

## Adding a forge

1. Create `providers/name.js`. Its default export has one method:

   ```js
   export default {
     async fetchDays(username, { request, dates }) {
       const response = await request(`https://example.org/api/${username}`)
       return parse(await response.json()) // [{ date: "2026-12-22", count: 3 }]
     },
   }
   ```

   `request` sends an anonymous request with a time limit and throws on an HTTP error. `dates` lists the 365 UTC dates being collected.

2. Return one entry per UTC date, adding up anything finer. Days you leave out count as zero.
3. Throw for anything you do not recognise. A failed or changed response must never become zero activity. If the forge publishes every day, check that none of `dates` is missing.
   Network failures and temporary HTTP errors are retried for you. If the calendar is sparse, so that an empty one is valid but could also be a passing fault, add `confirmEmpty: true` to the default export.
4. Register it in `providers` at the top of `collect.js`. To support the short configuration form, give it a label in `SHORTHAND_LABELS` in `config.js`.
5. Add an invented fixture to `tests/fixtures/` and tests to `tests/unit/providers.test.js`. Never commit real profile data.
6. Document what the forge counts and its limitations in the README.

Forgejo and Gitea instances share Codeberg's response format but need a configurable host, which does not exist yet.
