# Roadmap

This records intended direction, not a promise. Versions from 0.5.0 onwards are not implemented.

## Outstanding from 0.3.0

Needed before the public release, and sooner where noted.

- [ ] **Manual accessibility checks.** None has been carried out. The list is in [docs/accessibility.md](docs/accessibility.md#still-to-be-checked-by-a-person).
- [ ] **GitHub Actions.** Neither workflow has run on GitHub. After the first push, check that the test workflow passes, run the collection workflow by hand, and check the downloaded `activity.json`. Then confirm that a scheduled run happens.
- [ ] **Move to Node 24.** Support for Node 22 is due to end on 30 April 2027. Update `engines` in `package.json`, both workflows, README.md and CLAUDE.md, and rerun all the tests on Node 24, which has not yet been tried.
- [ ] **Scheduling examples.** The cron and Task Scheduler commands in the README have not been run.

## Outstanding from 0.4.0

- [ ] **Widgets on hosting sites.** Check the SVGs as GitHub and Codeberg actually display them.
- [ ] **Safari and screen readers.** The widgets have not been checked in Safari or with a screen reader.
- [ ] **Small screens.** Labels are under 5px high when a widget is shown 360px wide. See the compact layout below.
- [ ] **Widget replacement on macOS and Linux.** Failure recovery has been tested on Windows only.
- [ ] **Scheduled rendering.** The collection workflow does not render widgets.
- [ ] **Timestamp format.** `generatedAt` must be text that JavaScript can parse as a date; ISO 8601 is not enforced.

**Throughout:** the static version stays independently usable, without Vercel, authentication, a database or a hosted API.

## 0.4.0: static widgets (complete, unpublished)

Standalone SVG calendar and diagonal widgets, themes and command-line generation. See the README.

## Possible later: compact widget layout

Explore an optional layout with two rows of about 26 weeks each, so that text and squares stay readable on narrow screens. The landscape layout would remain the default.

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
