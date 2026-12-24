# Case study: ForgeMap on drmsite.com

How a static website with no build step shows data published by ForgeMap. The site loads `activity.json` and the cards from GitHub Pages, hosts the component itself and keeps a copy of the data for when the published files can't be loaded. Adapt the addresses and colours to your own site.

## What comes from where

| File | Served by |
| --- | --- |
| `forge-map.js`, `forge-map-core.js` | The website |
| `activity.json`, `widgets/*.svg` | GitHub Pages (see [publishing](publishing.md)) |
| A copy of the data and cards | The website, used only as a fallback |

## The component

Put both modules in a directory named for the release, and never overwrite a released directory. `forge-map.js` imports the core by a relative address, so a page always gets the two from the same release, whatever a visitor has cached.

```html
<script type="module" src="/assets/forgemap/0.5.1/forge-map.js"></script>
<forge-map diagonal src="https://forgemap.drmsite.com/activity.json">
  <p>The interactive calendar needs JavaScript and a current browser.</p>
</forge-map>
```

## Colours

The calendar takes the site's colours from `--forge-*` properties (see [theming](theming.md)):

```css
forge-map {
  display: block;
  font: 15px/1.5 var(--font);
  --forge-font-family: var(--font);
  --forge-text: var(--text);
  --forge-muted: var(--muted);
  --forge-border: var(--border);
  --forge-radius: var(--radius);
  --forge-accent: var(--navy);
  --forge-focus: var(--navy);
  --forge-control-background: var(--bg);
  --forge-control-active-background: var(--navy);
  --forge-control-active-text: var(--white);
  --forge-control-hover-background: var(--gold-light);
  --forge-inactive: #f0ede6;
  --forge-multiple: #1f7068;
  --forge-account-0: #2b5c8a;
  --forge-account-1: #96701f;
}
```

The cards are pictures, so the page's CSS can't restyle them. Their theme is chosen when they are published, in `forgemap.config.json`:

```json
"cards": { "theme": "drmsite", "border": "#e2ddd4", "radius": 8 }
```

`activity.json` doesn't depend on the theme. The `drmsite` theme colours only accounts that have no colour of their own; a `colour` configured for an account still takes precedence.

The publication holds one set of cards. The same `activity.json` can be drawn again in another theme with `node render.js --type stats --theme radical --input activity.json --output stats-radical.svg`, for example for a GitHub profile README. Publishing a second set alongside the first would need a change to `scripts/pages.js`, which currently builds and checks exactly one.

## Falling back to a local copy

If the calendar's data or any card can't be loaded, a small script on the site points the calendar, every picture and every link at the local copy, so the page never mixes two collections. The component reports a failure through `data-state="unavailable"` or `"invalid"`, and a picture through its `error` event, which may have fired before the script ran.

Text read from a card, such as its `<desc>` shown beneath it, must be read again when the picture's address changes.

The copy is refreshed by hand. The calendar shows when its data was collected, so an older copy says that it is older.

## Content Security Policy

List only the published paths. No script is loaded from them.

```text
connect-src … https://forgemap.drmsite.com/activity.json https://forgemap.drmsite.com/widgets/;
img-src … https://forgemap.drmsite.com/widgets/;
```

The component also needs `style-src` to allow its inline styles.

## Checking

Test with real separate origins, so that the browser enforces CORS and the policy itself. Cover the published files being missing, cut off, refused by CORS or blocked by the policy, a single card failing, and both copies failing. Then check the live site on wide and narrow screens, with a keyboard, and with the browser console open.
