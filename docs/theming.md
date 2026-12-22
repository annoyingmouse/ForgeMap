# Theming

The web component and the SVG widgets are themed separately. The component takes CSS custom properties from your page. A widget is a still image with no access to your CSS, so its colours are chosen when it is rendered.

## Web component

Set any of these on `forge-map`, or on an ancestor. All are optional. There are 18 named properties, and one more for each account (`--forge-account-0` and so on). The older `--ink` is not counted among them.

```css
forge-map {
  --forge-font-family: var(--font);
  --forge-text: var(--text);
  --forge-muted: var(--muted);
  --forge-background: var(--white);
  --forge-border: var(--border);
  --forge-radius: var(--radius);
  --forge-control-active-background: var(--navy);
  --forge-control-active-text: var(--white);
}
```

| Property | Applies to | Default |
| --- | --- | --- |
| `--forge-font-family` | All text | `system-ui` |
| `--forge-text` | Primary text | `--ink`, else `#183c36` |
| `--forge-muted` | Summary, month and weekday names, shading hint, table caption, update time | The primary text colour |
| `--forge-background` | Behind the whole component | Transparent |
| `--forge-border` | Line above the day's details, and between table rows | `#dae5de` |
| `--forge-radius` | Corners of the component and its controls | None on the component; 12px view switch, 9px view buttons, 6px lists and date field |
| `--forge-accent` | Selected view button, intensity scale in the combined and diagonal views, and the native parts of the lists and date field | `#163f38` (native parts: the browser's) |
| `--forge-focus` | Keyboard focus outline, and the outline on a day under the pointer | `#101d31` |
| `--forge-error` | Date field errors | `#8c1d18` |
| `--forge-control-background` | View switch, account lists, date field | `#edf2ef` (switch), `#ffffff` (fields) |
| `--forge-control-text` | Unselected view buttons, lists, date field | The primary text colour |
| `--forge-control-border` | Edges of the lists and date field | `#6f857d` |
| `--forge-control-active-background` | Selected view button | `--forge-accent` |
| `--forge-control-active-text` | Text on the selected view button | `#ffffff` |
| `--forge-control-hover-background` | A view button under the pointer, when not selected | None |
| `--forge-account-0`, `--forge-account-1`, … | That account's days, halves and legend keys | Its colour in `activity.json` |
| `--forge-inactive` | Days, and halves, with no contributions | `#e7edea` |
| `--forge-multiple` | Combined-view days with more than one account | `#00818a` |
| `--forge-intensity-base` | The colour that quieter days are mixed with | `#ffffff` |

`--ink`, from earlier versions, still works. `--forge-text` takes precedence over it.

Changes apply at once, including ones made by a media query or a script. Nothing is redrawn and nothing watches the page.

### Which setting wins

- Ordinary rules on the element itself, such as `forge-map { color: …; font: …; background: …; border: … }`, style the box as they would any element. For text colour and font, `--forge-text` and `--forge-font-family` override them inside the component.
- **Account colours:** `--forge-account-N` comes first, then the colour in `activity.json` (configured in `forgemap.config.json`, or else the built-in palette).
- In forced colours (Windows High Contrast), the system's colours replace yours for days, the legend's scale and the selected button.

### Account colours

Accounts are numbered from 0, in the order they appear in `activity.json`, and there is no upper limit.

```css
forge-map {
  --forge-account-0: #2b5c8a;
  --forge-account-1: #96701f;
}
```

They apply in the combined, single-account and diagonal views, and to the keys beneath the calendar. In a single-account view the intensity scale takes that account's colour; in the combined and diagonal views it uses `--forge-accent`. Days that several accounts share still use `--forge-multiple`. The data and the SVG widgets are unaffected, so one collection can be navy and ochre on a website and drawn in the `radical` theme for a README.

The number follows position, not name. If you reorder the accounts in `forgemap.config.json`, reorder these too.

No `::part` hooks are provided. Everything listed above is reachable with a property.

### Narrow screens

With four or more view buttons and too little room for one row, they form two equal columns, and an odd last button fills its row. The point at which this happens grows with the number of buttons.

When the year does not fit, the calendar scrolls sideways and opens on the latest weeks. An edge with more weeks beyond it fades, month names that would be cut off are hidden, and a line beneath says that it scrolls. Arrow keys, Home, End and the date field bring the chosen day clear of the fade.

If a calendar that fitted becomes too narrow, it shows the latest weeks, or the chosen day if that would otherwise be out of sight. If it was already scrolling, it keeps its place, including when the element is moved or hidden and shown again. Nothing else moves it, apart from loading data.

### Dark backgrounds

Set the background, text, controls and `--forge-inactive` together, and set `--forge-intensity-base` to the inactive colour so that shades rise out of it. Add `color-scheme: dark` so that the browser's date picker matches. Built-in account colours were chosen for white, so set lighter ones with `--forge-account-N`.

### Accessibility

The component cannot check the colours you choose. Aim for:

- 4.5:1 for text, muted text, button text and errors against what is behind them.
- 3:1 for `--forge-focus` against the background and against `--forge-control-background`, and for `--forge-control-border` against both. A pale brand colour, such as gold on white, usually fails.
- Visible differences between `--forge-inactive`, the palest shade and the background. Check the palest step of every account colour.

The selected view button is also announced through `aria-pressed`, but sighted readers rely on its colours, so make it clearly different from the others.

### Example

`public/themed.html` gives the component the drmsite.com design tokens, without depending on that site. Run `npm start` and open `/themed.html`.

![The themed example on a wide screen](screenshots/themed-desktop.png)

<img src="screenshots/themed-mobile.png" alt="The themed example on a narrow screen" width="320">

## SVG widgets

Choose a theme with `--theme`: `forgemap` (default), `light`, `dark`, `radical`, `dracula`, `nord`, `gruvbox` or `drmsite`.

```bash
npm run render -- --theme drmsite --all
npm run render -- --type overlap --theme drmsite
npm run render -- --type diagonal --theme drmsite
```

`drmsite` takes its navy, borders, muted text and 8px corners from the drmsite.com stylesheet, and draws a short gold bar above the heading. The site's gold has too little contrast on white for data, so a darker gold colours the second account. The inactive colour is a warm off-white, a little deeper than the page's own so that empty days can be seen on white.

![Diagonal widget, drmsite theme](widgets/diagonal-drmsite.svg)

![Statistics card, drmsite theme](widgets/stats-drmsite.svg)

A theme supplies defaults. These replace them, in this order of precedence: an option, then the theme.

| Command line | `renderWidget` option |
| --- | --- |
| `--background`, `--border` | `background`, `border` |
| `--text`, `--heading`, `--muted` | `text`, `heading`, `muted` |
| `--radius` | `radius` |
| `--colour "GitHub=#ff8800"` | `accountColours` |

Colours must be six-digit hexadecimal. Contrast is not checked. Account colours follow their own order, described in the README.

## Update time

The component shows when the data was collected in UTC, for example "Updated 22 December 2026 at 11:04 UTC · Activity dates are in UTC", whatever the visitor's time zone. A time written without a zone is read as UTC. If `generatedAt` is missing, or is not an ISO 8601 date and time, it shows only "Dates in UTC". Demonstration data is labelled as sample data.

SVG widgets show the dates covered, not the collection time.
