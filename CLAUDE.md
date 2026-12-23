# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

ForgeMap is a contribution calendar web component combining GitHub and Codeberg activity. It has no runtime dependencies and no build step. README.md covers configuration and behaviour; CONTRIBUTING.md covers adding a forge. Use British English.

## Commands

Requires Node 22 or newer. `npm install` is needed only for linting and browser tests, plus `npx playwright install chromium firefox webkit`.

```bash
npm test                        # unit tests (node:test), offline
node --test tests/unit/merge.test.js
npm run test:browser            # Playwright in three engines, offline; add -- --project=chromium for one
npx playwright test -g "swaps"  # one browser test
npm run lint                    # Biome; npm run format fixes
npm start                       # serve public/ on 127.0.0.1:8080, or the next free port
npm run collect                 # fetch live data into public/activity.json
npm run pages                   # build what GitHub Pages publishes, into _site/
npm run screenshots             # regenerate docs/screenshots/
npm run render                  # SVG widgets into public/widgets/ (--help for options)
npm run gallery                 # review page in gallery/
npm run examples                # regenerate docs/widgets/ (a test compares them)
```

## Architecture

The collector shares only `activity.json` with the two views: the web component and the SVG renderer.

- `collect.js` holds the provider registry. `config.js` resolves accounts, labels and colours.
- `providers/*.js` own everything forge-specific and return `[{date, count}]`, one per UTC date. GitHub checks that no day is missing; Codeberg is sparse and sends several 15-minute buckets a day, which must be summed.
- `merge.js` knows nothing about forges. It lays calendars onto the same 365 days.
- `public/forge-map-core.js` validates the JSON (including the two older shapes) and does all calculation: selection, layout, shading, totals. It must stay free of the DOM, because an SVG renderer for README widgets is planned.
- `public/forge-map.js` is only the browser view. Put new calculations in the core.
- `renderers/calendar.js` exports `renderWidget` for every type and draws calendars; `cards.js` lays out statistical cards from figures calculated in `statistics.js`, whose definitions are in `docs/statistics.md`.
- `renderers/` draws SVG widgets. It must stay pure and free of `node:` imports, because a server function will call `renderWidget` unchanged. `render.js` does the files and arguments.

`retry.js` holds the retry policy; `collect.js` applies it to each account, and a provider only says `confirmEmpty` if an empty calendar should be asked for again.

Anything unrecognised throws, and the previous `activity.json` survives. Never turn a failed or malformed response into zeros.

## Constraints that aren't obvious

- `scripts/pages.js` builds the published folder for `.github/workflows/collect.yml`. Keep it free of anyone's domain or account: those belong in `forgemap.config.json` or the repository settings. See docs/publishing.md.
- Themed day colours rely on private properties that stay invalid until a page sets `--forge-*`, so defaults remain exact hex. Don't give those references a fallback (`--forge-account-N` included); see docs/theming.md.
- Existing themes must render byte-identically: add no key to resolved options unless it was asked for.
- Sites copy `forge-map.js` and `forge-map-core.js` on their own, so neither may import anything else.
- Day buttons are reused when only the view changes, which preserves keyboard focus. Don't rebuild the grid in `#draw()`.
- The diagonal is a single gradient on purpose: layering one colour over another left a fringe at the edges. Columns are whole pixels so that squares match.
- `server.js` serves an allow-list; a new public file must be added to it.
- Day squares rely on the date field as their equivalent control (WCAG 2.5.8). Anything a square can do, the field must too; see docs/accessibility.md.
- A split day in SVG is one square with a hard-stop gradient, not a triangle over a square, which fringes.
- `colourSources` in `activity.json` says whether a colour was configured; themes replace only defaults. For older data without it, a colour equal to the built-in default for its position counts as a default.
- In cards, names may be cut to fit but figures never are; they are drawn smaller.
- `render.js` replaces a batch with backups and rollback. It is not atomic, so don't describe it as such.
- Browser tests live in `*.spec.js` so that `node --test` ignores them.
