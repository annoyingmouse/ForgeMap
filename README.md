# ForgeMap 0.6.0

[![Tests](https://github.com/annoyingmouse/ForgeMap/actions/workflows/test.yml/badge.svg)](https://github.com/annoyingmouse/ForgeMap/actions/workflows/test.yml)
[![Publish activity](https://github.com/annoyingmouse/ForgeMap/actions/workflows/collect.yml/badge.svg)](https://github.com/annoyingmouse/ForgeMap/actions/workflows/collect.yml)

One contribution calendar for your work on several Git forges. ForgeMap collects public activity from GitHub and Codeberg into a JSON file, which is shown in two ways: a native web component for websites, and standalone SVG widgets for READMEs and other Markdown.

- No runtime dependencies, framework or build step.
- No sign-in, API key or access token.
- No server or database once the data has been collected.

![ForgeMap widget: two accounts split diagonally, radical theme](docs/widgets/diagonal-radical.svg)

The pictures on this page show simulated data.

## Quick start

You need Node.js 22 or newer. No `npm install` is needed to run or collect.

```bash
npm start          # demonstration with sample data; open the address it prints
```

Put your usernames in `forgemap.config.json`, then:

```bash
npm run collect    # writes public/activity.json
```

The demonstration page always shows sample data. To show yours, remove the `demo` attribute in `public/index.html`.

## Configuration

```json
{
  "accounts": [
    { "type": "github", "username": "your-name", "label": "GitHub" },
    { "type": "codeberg", "username": "your-other-name", "label": "Codeberg" }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `type` | yes | `github` or `codeberg` |
| `username` | yes | The public username on that forge |
| `label` | no | Public name; defaults to `type / username`. Each must be different |
| `colour` | no | Six-digit hexadecimal. Without one, the web component uses a built-in palette of five colours and widgets use their theme's |

Accounts appear in the order you list them. You can have several from one forge, but not the same one twice:

```json
{
  "accounts": [
    { "type": "github", "username": "your-name", "label": "Personal" },
    { "type": "github", "username": "your-work-name", "label": "Work", "colour": "#9842ba" },
    { "type": "codeberg", "username": "your-name", "label": "Codeberg" }
  ]
}
```

The short form still works: `{ "github": "your-name", "codeberg": "your-name" }`.

Choose colours that are clearly darker than white, or quiet days will be hard to see.

## Embed it

Copy `public/forge-map.js`, `public/forge-map-core.js` and your `activity.json` to your site, keeping the two scripts together, then add:

```html
<script type="module" src="/forge-map.js"></script>
<forge-map src="/activity.json" diagonal></forge-map>
```

| Attribute | Effect |
| --- | --- |
| `src` | Where the JSON is. Default `/activity.json` |
| `diagonal` | Open in the two-account split view |
| `demo` | Show simulated data and ignore `src` |
| `extra` | Add a third simulated account to `demo` |

All four can be changed while the page is open. Only `src`, `demo` and `extra` load anything.

Style it with CSS custom properties such as `--forge-text`, `--forge-accent` and `--forge-account-0`; [docs/theming.md](docs/theming.md) lists them all, and `/themed.html` shows an example. The defaults assume a light background. Its current state is in `data-state`: `loading`, `ready`, `empty`, `unavailable` or `invalid`.

The features it uses call for at least Chrome 125, Firefox 124 or Safari 17.4. Those minimum versions come from the features' published support and have not been tested; the tests run in the Chromium, Firefox and WebKit builds supplied by Playwright. If your site sets a Content Security Policy, `style-src` must allow the component's inline `<style>`. If the JSON is on another origin, that server must allow it with CORS.

The calculations (validation, layout, shading and totals) are in `forge-map-core.js`, which uses no DOM and can be imported by Node.

## Views

- **Combined** adds up every account.
- **An account's name** shows that account alone.
- **Diagonal** splits each day from bottom left to top right. The first account is upper left, the second lower right, and each half is shaded separately. Totals cover only those two. With three or more accounts, two lists choose the pair; picking the account on the other side swaps them. It is hidden when there is only one account.

Days are shaded in bands: none, 1–2, 3–5, 6–10, and 11 or more.

![Diagonal view of the web component](docs/screenshots/diagonal.png)

![Combined view of the web component](docs/screenshots/combined.png)

<img src="docs/screenshots/mobile.png" alt="The calendar on a narrow screen, scrolled to the latest weeks" width="320">

## Keyboard and accessibility

| Key | Action |
| --- | --- |
| Tab | Move to the calendar, which is a single stop |
| ↑ ↓ | Previous or next day |
| ← → | Previous or next week |
| Home, End | First or last day |

Every day has an accessible name with its date and counts. The same information is available without relying on colour or on hitting a small square: account totals in text, a **Show a day** date field, and a table of active days. The component has styles for forced-colours modes, such as Windows High Contrast. These have been tested only by browser emulation.

Day squares are smaller than the 24px target size in WCAG 2.2 (SC 2.5.8). The **Show a day** field is offered as the equivalent control.

Automated checks run in Chromium, Firefox and WebKit, but they do not establish WCAG conformance, and no screen reader has been used to test ForgeMap. See [docs/accessibility.md](docs/accessibility.md) for the reasoning and the checks still to be done by hand.

## SVG widgets

A widget is a single SVG file. It contains no scripts and loads nothing, so it works wherever an image does.

```bash
npm run collect                                        # fetch your data
npm run render                                         # public/widgets/combined-forgemap.svg
npm run render -- --type diagonal --theme radical
npm run render -- --type individual --account 0 --theme dark
npm run render -- --type stats --theme radical          # a statistics card
npm run render -- --all                                # calendars and cards in every theme
npm start                                              # then open /widgets/diagonal-radical.svg
```

Rendering needs no network and no `npm install`. To try it without collecting, add `--demo`: sample widgets go to `public/widgets/demo/`. Sample data is never used unless you ask for it.

### Calendar types

| Type | Shows |
| --- | --- |
| `combined` | Every account together. A day with more than one active account has its own colour |
| `individual` | One account, chosen with `--account` |
| `diagonal` | Two accounts: the first in the upper-left triangle of each day, the second in the lower right |

Choose an account by number, from 0 in configuration order, or by label: `--account Codeberg`. With three or more accounts, `--pair 0,2` or `--pair GitHub,Work` picks the two for a diagonal widget. A label that could mean two accounts is refused.

![Combined widget, forgemap theme](docs/widgets/combined-forgemap.svg)

### Statistical cards

Seven further types summarise the same data: `stats`, `streak`, `comparison`, `distribution`, `weekdays`, `monthly` and `overlap`. See [docs/statistics.md](docs/statistics.md) for pictures, definitions and options.

![Activity overlap card: days active on one account, both or neither](docs/widgets/overlap-radical.svg)

### Themes

`forgemap` (default), `light`, `dark`, `radical`, `dracula`, `nord`, `gruvbox` and `drmsite` (see [docs/theming.md](docs/theming.md)). The `radical` background, heading, text and border colours follow the theme of that name in github-readme-stats, so the two can sit side by side.

![Individual widget, dark theme](docs/widgets/individual-0-dark.svg)

![Combined widget, light theme](docs/widgets/combined-light.svg)

### Options

| Command line | `renderWidget` option | Meaning |
| --- | --- | --- |
| `--type` | `type` | A calendar or card type |
| `--theme` | `theme` | A theme name |
| `--account` | `account` | One account: `individual`, `stats`, `streak`, `weekdays`, `monthly` |
| `--pair a,b` | `pair: [a, b]` | Accounts for `diagonal` or `overlap` |
| `--accounts a,b` | `accounts: [a, b]` | Accounts for `comparison` or `distribution` |
| `--title` | `title` | Heading, up to 100 characters |
| `--no-title` | `showTitle: false` | Hide the heading |
| `--no-border` | `showBorder: false` | Hide the border |
| `--no-legend` | `showLegend: false` | Hide the colour keys and intensity scale (calendars) |
| `--no-totals` | `showTotals: false` | Hide the account totals (calendars) |
| `--background`, `--border` | `background`, `border` | Six-digit hexadecimal colours |
| `--text`, `--heading`, `--muted` | `text`, `heading`, `muted` | Six-digit hexadecimal text colours |
| `--colour "GitHub=#ff8800"` | `accountColours: { GitHub: "#ff8800" }` | Colour for one account; repeatable |
| `--radius` | `radius` | Corner radius, 0 to 24 |

The command also takes `--input`, `--out` (folder) and `--output` (one exact file). A calendar always shows its total contributions, active days and dates.

### Which colour an account gets

The first of these that applies:

1. A colour given when rendering (`--colour` or `accountColours`).
2. The account's `colour` in `forgemap.config.json`, even if it matches a default.
3. The theme's palette, which repeats if there are more accounts than colours.

The web component has no named themes. It uses `--forge-account-N` if your CSS sets it, then the configured colour, then ForgeMap's built-in palette.

`activity.json` records which colours you configured, in `colourSources`. Run `npm run collect` again after changing a colour. Data collected before 0.4.0 has no such record, so there a colour matching the built-in default for its position (`#128345` first, `#285ed2` second, then `#9842ba`, `#c15710`, `#a12855`) is treated as a default. A colour chosen for a light background may be hard to see on a dark one.

### Replacing widgets

`npm run render` draws every widget before it writes any, then replaces them one at a time. If a file cannot be written or renamed, the files already replaced are restored from temporary copies. A destination that is not an ordinary file, such as a folder or a link, is refused before anything changes. If restoring also fails, the message lists the affected files and where their previous versions are kept.

A batch is not atomic. If the process is killed or the machine stops part way, you can be left with some new and some old widgets, plus files ending in `.tmp` or `.bak`. Run the command again, then delete those files.

### Put a widget in a README

Link to a card published by [the Pages workflow](docs/publishing.md), which stays up to date. Or generate the file and commit it yourself to the repository that holds the README, for example your profile repository.

```markdown
![My contributions on GitHub and Codeberg over the past year](widgets/diagonal-radical.svg)
```

To follow the reader's light or dark setting on GitHub:

```html
<picture>
  <source media="(prefers-color-scheme: dark)" srcset="widgets/diagonal-dark.svg">
  <img src="widgets/diagonal-light.svg" alt="My contributions on GitHub and Codeberg over the past year">
</picture>
```

On a website, copy the file and use an ordinary image. Any static host will do:

```html
<img src="/widgets/diagonal-radical.svg" alt="Contribution calendar for the past year" style="max-width:100%;height:auto">
```

Write alternative text that says what matters. Each SVG has its own title and summary, but an image in Markdown or HTML is normally announced by its `alt` text only, and hosting sites may not expose anything inside the file.

A widget is a snapshot: render and copy it again to update it, or use the published address.

### From code

```js
import { renderWidget } from "./renderers/calendar.js"

const svg = renderWidget(activity, { type: "diagonal", theme: "radical" })
```

`renderWidget` takes the contents of `activity.json` and returns a string. It reads and writes nothing. It needs `renderers/` and `public/forge-map-core.js`. A request it cannot honour throws `OptionError`, from `renderers/options.js`.

### Limitations of the widgets

- Calendars are about 810 units wide. In a narrow column, such as a phone, the text becomes very small: at 360px the labels are under 5px high. Hiding parts does not change the width. Cards are 400 wide, so their text is about 9.5px or more at 320px.
- Themes have five account colours, so they repeat from the sixth account. In cards' stacked and divided bars, repeated colours can only be told apart by order.
- Weekday and monthly bars show each account's part by colour; the figure beside a bar is the combined total. The per-account figures are in the SVG's description only.
- There are no per-day details: no tooltips, focus or table. The title and summary give totals only.
- Text uses the viewer's system fonts, so it differs a little between machines. Long labels are shortened with an ellipsis; widths are estimated, not measured.
- At most 20 accounts and 371 days.
- The counts in a dataset must add up to no more than 9,007,199,254,740,991, the largest whole number JavaScript holds exactly. Larger data is rejected as invalid.
- Month names come from the Node.js version that renders, so output is identical only for the same input and version.
- The widgets have been tested in Playwright's Chromium, Firefox and WebKit, not in Safari itself, and not yet on GitHub, Codeberg or other Markdown hosts. No screen reader testing has been carried out.
- Replacing a set of widgets is not atomic. Recovery from failures has been tested on Windows with a blocked destination, a link and simulated rename errors. An independent review also ran the 0.4.0 unit tests on Linux, including rollback after simulated failures at the first, second, fourth and seventh replacements. Recovery from a full disk, a locked file or an interrupted process has not been verified on either system.

## Collecting on a schedule

`activity.json` changes only when you collect. After collecting, copy it to your site. The scheduling examples below have not yet been run, so check the first scheduled result.

**cron** (times are local to the machine):

```cron
17 4 * * * /usr/bin/node /path/to/forgemap/collect.js
```

**Windows Task Scheduler:**

```powershell
schtasks /Create /TN ForgeMap /SC DAILY /ST 04:17 /TR "'C:\Program Files\nodejs\node.exe' C:\path\to\forgemap\collect.js"
```

**GitHub Actions** (optional): `.github/workflows/collect.yml` runs four times a day, or by hand, and publishes `activity.json` and the statistical cards to GitHub Pages. It commits nothing and needs no token. See [docs/publishing.md](docs/publishing.md) for setting it up, including in a fork, and for GitHub's inactivity rule.

Temporary failures are tried up to three times (see [the retry policy](docs/publishing.md#retries)). A failed run exits with an error and leaves the previous file as it was.

## What the numbers mean

- **Mirrored work may be counted twice**, once on each forge.
- **The forges define a contribution differently**, so their counts are not strictly comparable.
- **GitHub's public calendar may include private contributions**, without any detail, if the account owner has turned that on.
- ForgeMap covers 365 days ending today in UTC. GitHub's own page covers a slightly longer period, so its headline total can be higher.
- GitHub dates are used as GitHub gives them. Codeberg's times are grouped into UTC days.

### Provider limitations

- **GitHub** has no anonymous API for this, so ForgeMap reads the public HTML of the contributions calendar, in English. A change to that page can stop collection. It fails rather than guessing.
- **Codeberg** returns only the periods that had activity. An empty answer can mean a quiet account or one that hides its activity; these look the same to an anonymous visitor. The collector prints a warning. An unknown username is reported as an error.
- Either forge may rate-limit or block requests, especially from shared cloud addresses. ForgeMap does not work around that.

## Privacy

`activity.json` and any widget are public once you publish them. The Pages workflow publishes both. A widget shows labels, daily shading, totals and the dates covered. It holds your labels, colours, daily counts and the collection time: no usernames (unless a default label includes one), repository names or commit details. Daily counts can still show when you tend to work. Collection is anonymous, but the forges see the address it comes from. Visitors to your page contact only your site, unless it loads the files from GitHub Pages.

## Troubleshooting

| Message | What to check |
| --- | --- |
| `returned 404` | The username |
| `returned 429` | You are being rate-limited; try later |
| `Incomplete GitHub calendar` | GitHub has not published every date yet, or changed its page; try later |
| `Unrecognised GitHub count` or `No public GitHub calendar found` | GitHub's page has probably changed |
| `Activity unavailable.` | The `src` address; open it in the browser |
| `The activity data is not valid.` | The file is damaged or was edited by hand |
| `No activity data at …` when rendering | Run `npm run collect`, or use `--demo` |
| `Choose an account` | An individual widget needs `--account` |

Opening `index.html` straight from disk does not work, because browsers block module scripts there. Use `npm start`.

## Development

```bash
npm install
npx playwright install chromium firefox webkit
npm test              # unit tests; offline, no dependencies
npm run test:browser  # browser and accessibility tests in all three; offline
npm run lint
npm run format
npm run screenshots
npm run gallery       # widget variations and profile layouts in gallery/
```

On Linux, use `npx playwright install --with-deps chromium firefox webkit` to add the system libraries too. To test one engine, run `npm run test:browser -- --project=firefox`.

See [CONTRIBUTING.md](CONTRIBUTING.md), including how to add a forge, and [ROADMAP.md](ROADMAP.md). Licensed under the [MIT licence](LICENSE).
