# Roadmap

This records intended direction, not a promise. None of the planned versions below is implemented.

## Outstanding from 0.3.0

Needed before the public release, and sooner where noted.

- [ ] **Manual accessibility checks.** None has been carried out. The list is in [docs/accessibility.md](docs/accessibility.md#still-to-be-checked-by-a-person).
- [ ] **GitHub Actions.** Neither workflow has run on GitHub. After the first push, check that the test workflow passes, run the collection workflow by hand, and check the downloaded `activity.json`. Then confirm that a scheduled run happens.
- [ ] **Move to Node 24.** Support for Node 22 is due to end on 30 April 2027. Update `engines` in `package.json`, both workflows, README.md and CLAUDE.md, and rerun all the tests on Node 24, which has not yet been tried.
- [ ] **Scheduling examples.** The cron and Task Scheduler commands in the README have not been run.

**Throughout:** the static version stays independently usable, without Vercel, authentication, a database or a hosted API.

## 0.4.0: static widgets

- Standalone SVG calendar rendering.
- Diagonal rendering.
- Themes.
- Static widget generation.

Calculations for this already live in `public/forge-map-core.js`, which uses no DOM.

## 0.5.0: statistics

- Statistical widgets.
- Streaks.
- Comparisons.
- Distributions.
- Summary cards.

## 0.6.0: optional hosted API

A widget API on Vercel, with:

- appropriate caching;
- request validation;
- rate limiting;
- graceful degradation.

## 1.0.0: public release

- Interactive widget configurator.
- Documentation.
- Distribution.
