# Roadmap

This records intended direction, not a promise. Versions from 0.7.0 onwards are not implemented.

## Outstanding from 0.3.0

Needed before the public release, and sooner where noted.

- [ ] **Manual accessibility checks.** None has been carried out. The list is in [docs/accessibility.md](docs/accessibility.md#still-to-be-checked-by-a-person).
- [x] **GitHub Actions.** The test and collection workflows have both run successfully against 0.4.0. The collection workflow was triggered by hand, and its downloaded `activity.json` was checked.
- [ ] **Scheduled collection.** Confirm that a scheduled run happens.
- [ ] **Move to Node 24.** Support for Node 22 is due to end on 30 April 2027. Update `engines` in `package.json`, both workflows, README.md and CLAUDE.md, and rerun all the tests on Node 24, which has not yet been tried.
- [ ] **Scheduling examples.** The cron and Task Scheduler commands in the README have not been run.

## Outstanding from 0.4.0

- [ ] **Widgets on hosting sites.** Check the SVGs as GitHub and Codeberg actually display them.
- [ ] **Safari and screen readers.** The widgets have not been checked in Safari or with a screen reader.
- [ ] **Small screens.** Labels are under 5px high when a widget is shown 360px wide. See the compact layout below.
- [ ] **Widget replacement on macOS.** Failure recovery has been tested on Windows. For 0.4.0, an independent reviewer also ran all 246 unit tests on Linux successfully, including rollback after simulated failures at replacements 1, 2, 4 and 7. It has not been tested on macOS, and full-disk, locked-file and interrupted-process recovery have not been verified on Linux.
- [x] **Scheduled rendering.** Since 0.6.0 the workflow draws and publishes the statistical cards. It does not draw the calendar widgets.
- [ ] **Timestamp format.** `generatedAt` must be text that JavaScript can parse as a date; ISO 8601 is not enforced.

**Throughout:** the static version stays independently usable, without Vercel, authentication, a database or a hosted API.

## 0.4.0: static widgets (complete)

Standalone SVG calendar and diagonal widgets, themes and command-line generation. See the README.

## Possible later: compact widget layout

Explore an optional layout with two rows of about 26 weeks each, so that text and squares stay readable on narrow screens. The landscape layout would remain the default.

## 0.5.0: statistics (accepted)

Summary, streak, comparison, distribution, weekday, monthly and overlap cards. See [docs/statistics.md](docs/statistics.md).

Outstanding:

- [ ] Check the cards as GitHub and Codeberg display them, in Safari and with a screen reader.
- [ ] Per-account figures in weekday and monthly cards are conveyed visually by colour alone.
- [ ] Account colours repeat from the sixth account.

## Possible later: sticky weekday labels

On a narrow screen the weekday names scroll out of view. Keeping them in place needs a background behind them that works on any page. Not planned for any release.

## Possible later: statistical card refinements

Not planned for any release. The current designs are accepted.

- Optional matching heights for paired cards.
- A full-width landscape overlap card.
- Telling account segments apart by more than colour.
- Better presentation for more than five accounts.

## 0.5.1: component theming (accepted)

CSS custom properties for the web component, the `drmsite` widget theme, colour overrides for widget text, and the update time in UTC. See [docs/theming.md](docs/theming.md).

## 0.6.0: GitHub Pages publishing

`activity.json` and the statistical cards, published four times a day, with retries for temporary provider failures. See [docs/publishing.md](docs/publishing.md).

Outstanding:

- [ ] Confirm a publication, then a scheduled one, on GitHub.
- [ ] Confirm that other sites can read the published files.

## 0.7.0: optional hosted API

A widget API on Vercel, with:

- appropriate caching;
- request validation;
- rate limiting;
- graceful degradation.

## 1.0.0: public release

- Interactive widget configurator.
- Documentation.
- Distribution.
