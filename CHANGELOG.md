# Changelog

## 0.6.0

ForgeMap can now publish its own data and cards with GitHub Pages, so they stay current without a server, a token or commits to your repository.

### Added

- `npm run pages` builds `activity.json` and every statistical card from one collection into `_site/`, and checks them all before replacing anything.
- An optional `cards` block in `forgemap.config.json` sets how the published cards look.
- [Setting up GitHub Pages](docs/publishing.md), including forks, custom domains, failures and GitHub's inactivity rule.
- Temporary provider failures are retried: up to three attempts, with growing random delays, honouring `Retry-After` up to 60 seconds.
- An empty Codeberg calendar is only accepted once it has been seen again. Accounts with no activity are still supported.

### Changed

- The **Collect activity** workflow is now **Publish activity**. It runs four times a day instead of once, tests before publishing, and deploys to GitHub Pages instead of keeping `activity.json` as a downloadable artefact.

### Upgrading

- In your repository, set **Settings**, **Pages**, **Source** to **GitHub Actions**. Until then the workflow's `deploy` job fails.
- If you downloaded the old artefact from a script, fetch the published `activity.json` instead.
- The formats of `activity.json` and the configuration are otherwise unchanged, and there are still no runtime dependencies.

## 0.5.1

Component theming and responsive calendar improvements.

## 0.5.0

Statistical widgets and cross-forge activity overlap analysis.

## 0.4.0

Standalone SVG contribution widgets.

## 0.3.0

First release.
