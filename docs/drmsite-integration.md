# Updating drmsite.com to ForgeMap 0.5.1

These changes belong in the DRMSITE repository. None has been made there.

## 1. Copy the component into a versioned directory

Put both modules in a directory named for the release:

```text
assets/forgemap/0.5.1/forge-map.js
assets/forgemap/0.5.1/forge-map-core.js
assets/forgemap/activity.json          (unchanged address)
assets/forgemap/widgets/*.svg          (unchanged address)
```

In `index.html` and `pages/forgemap.html`, change the script to:

```html
<script type="module" src="/assets/forgemap/0.5.1/forge-map.js"></script>
```

The `forge-map` elements keep `src="/assets/forgemap/activity.json"`. `forge-map.js` imports the core by a relative address, so a page always gets the two from the same release, whatever a visitor has cached. Never overwrite a released directory: a changed file needs a new directory name. Keep the previous one for a while, for pages that are still cached, and remove the two old files from `assets/forgemap/` once nothing refers to them.

`assets/forgemap/.htaccess` lets browsers keep files for one hour, including those in subdirectories, so the data stays fresh. The module directory could be cached for much longer with its own `.htaccess`, but that has not been tried.

`FORGEMAP-REFRESH.md` and `CLAUDE.md` in DRMSITE should name the new location.

## 2. `styles/brochure.css`

Replace this line:

```css
forge-map { display: block; --ink: var(--navy); font: 15px/1.5 var(--font); }
```

with:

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

`--forge-background` is left out because `.calendar-panel` already supplies the white box.

Stylesheets are cached for a year, so change `brochure.css?v=3` to `?v=4` in `index.html` and in every file in `pages/` that links it.

## 3. Account colours

The last two properties above give GitHub the navy and Codeberg the ochre of the `drmsite` widgets. They change only this website: `activity.json` and `forgemap.config.json` stay as they are, so the same collection still draws `radical` widgets for GitHub.

## 4. Widgets

In `FORGEMAP-REFRESH.md`, replace the render command inside the loop with:

```bash
  node ../ForgeMap/render.js --type "$t" --theme drmsite \
    --input "$(pwd -W)/assets/forgemap/activity.json" \
    --output "$(pwd -W)/assets/forgemap/widgets/$t.svg"
```

`--border` and `--radius` are no longer needed. Run the loop once to redraw the seven cards.

## 5. Check

These changes were tried on 0.5.1 by applying them in memory to the site's files as they stood on 22 December 2026: `index.html` at 1200px and the ForgeMap page at 390px loaded without script errors or sideways scrolling, in Chromium only. After applying them for real, look at:

- `index.html` and `/forgemap/`, on a wide and a narrow screen.
- Tab to the view buttons, a day and the date field: each should show a navy outline.
- The line under the calendar should give the update time in UTC.

The existing Content Security Policy needs no change.
