# ForgeMap 0.3.0

One contribution calendar for your work on several Git forges. ForgeMap collects public activity from GitHub and Codeberg into a JSON file, and a native web component draws it on a static website.

- No runtime dependencies, framework or build step.
- No sign-in, API key or access token.
- No server or database once the data has been collected.

![Diagonal view: each day is split between two accounts](docs/screenshots/diagonal.png)

The pictures show simulated data.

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
    { "type": "github", "username": "your-name", "label": "GitHub", "colour": "#128345" },
    { "type": "codeberg", "username": "your-other-name", "label": "Codeberg", "colour": "#285ed2" }
  ]
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `type` | yes | `github` or `codeberg` |
| `username` | yes | The public username on that forge |
| `label` | no | Public name; defaults to `type / username`. Each must be different |
| `colour` | no | Six-digit hexadecimal. Without one, a built-in palette of five colours repeats |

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

Set `--ink` to change the text colour. The component assumes a light background. Its current state is in `data-state`: `loading`, `ready`, `empty`, `unavailable` or `invalid`.

The features it uses call for at least Chrome 125, Firefox 124 or Safari 17.4. Those minimum versions come from the features' published support and have not been tested; the tests run in the Chromium, Firefox and WebKit builds supplied by Playwright. If your site sets a Content Security Policy, `style-src` must allow the component's inline `<style>`. If the JSON is on another origin, that server must allow it with CORS.

The calculations (validation, layout, shading and totals) are in `forge-map-core.js`, which uses no DOM and can be imported by Node.

## Views

- **Combined** adds up every account.
- **An account's name** shows that account alone.
- **Diagonal** splits each day from bottom left to top right. The first account is upper left, the second lower right, and each half is shaded separately. Totals cover only those two. With three or more accounts, two lists choose the pair; picking the account on the other side swaps them. It is hidden when there is only one account.

Days are shaded in bands: none, 1–2, 3–5, 6–10, and 11 or more.

![Combined view](docs/screenshots/combined.png)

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

**GitHub Actions** (optional): `.github/workflows/collect.yml` runs daily at about 04:17 UTC, or by hand, and keeps `activity.json` as a downloadable artefact. It does not commit or deploy anything. GitHub may delay scheduled runs, and pauses them in public repositories with no recent activity.

A failed run exits with an error and leaves the previous file as it was.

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

`activity.json` is public once you publish it. It holds your labels, colours, daily counts and the collection time: no usernames (unless a default label includes one), repository names or commit details. Daily counts can still show when you tend to work. Collection is anonymous, but the forges see the address it comes from. Visitors to your page contact only your site.

## Troubleshooting

| Message | What to check |
| --- | --- |
| `returned 404` | The username |
| `returned 429` | You are being rate-limited; try later |
| `Incomplete GitHub calendar` | GitHub has not published every date yet, or changed its page; try later |
| `Unrecognised GitHub count` or `No public GitHub calendar found` | GitHub's page has probably changed |
| `Activity unavailable.` | The `src` address; open it in the browser |
| `The activity data is not valid.` | The file is damaged or was edited by hand |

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
```

On Linux, use `npx playwright install --with-deps chromium firefox webkit` to add the system libraries too. To test one engine, run `npm run test:browser -- --project=firefox`.

See [CONTRIBUTING.md](CONTRIBUTING.md), including how to add a forge, and [ROADMAP.md](ROADMAP.md). Licensed under the [MIT licence](LICENSE).
