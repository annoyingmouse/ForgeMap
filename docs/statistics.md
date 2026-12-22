# Statistical widgets

Seven cards worked out from the same `activity.json` as the calendar. Nothing extra is requested from any forge. The pictures on this page use invented sample data.

```bash
npm run render -- --type stats --theme radical          # public/widgets/stats-radical.svg
npm run render -- --type streak --account GitHub
npm run render -- --type comparison
npm run render -- --type distribution --accounts GitHub,Codeberg
npm run render -- --type weekdays
npm run render -- --type monthly
npm run render -- --type overlap --pair 0,1
npm run render -- --all --theme radical                 # calendars and cards
```

```js
renderWidget(activity, { type: "overlap", pair: [0, 1], theme: "radical" })
```

## Catalogue

### `stats`: summary

Total contributions, active days, the share of days that were active, two averages and the busiest day.

![Statistics card](widgets/stats-radical.svg)

### `streak`: consecutive active days

The current and longest recorded streaks, with their dates, and the most recent active date.

![Streak card](widgets/streak-radical.svg)

### `comparison`: accounts side by side

Each account's contributions, active days and share, with a bar as long as that share. The combined total counts a shared day once.

![Comparison card](widgets/comparison-radical.svg)

### `distribution`: how the total divides

One bar divided in exact proportion. A very small share can be too thin to see, so every account is also listed.

![Distribution card](widgets/distribution-radical.svg)

### `weekdays`: Monday to Sunday

![Weekday card](widgets/weekdays-radical.svg)

### `monthly`: calendar months

![Monthly card](widgets/monthly-radical.svg)

### `overlap`: how two accounts' active days coincide

![Overlap card](widgets/overlap-radical.svg)

## Which accounts

| Type | Default | To choose |
| --- | --- | --- |
| `stats`, `streak`, `weekdays`, `monthly` | All, combined | `--account`: one, by number from 0 or by label |
| `comparison`, `distribution` | All, in configuration order | `--accounts a,b,…`: any number, in the order given |
| `overlap` | The first two | `--pair a,b` |

`overlap` needs two accounts.

## Themes and other options

All seven themes apply, with the same [colour precedence](../README.md#which-colour-an-account-gets) as the calendar. `--title`, `--no-title`, `--no-border`, `--background`, `--border`, `--colour` and `--radius` work as they do there. `--no-legend` and `--no-totals` are for calendars only: a single card refuses them, and `--all` applies them to the calendars.

`--all` draws each type once per theme, plus one `individual` calendar per account. It does not draw per-account cards or every possible pair; ask for those one at a time.

A file is named `type-theme.svg`, with account numbers in between when you choose accounts, such as `overlap-0-2-radical.svg`.

## Definitions

Every figure comes from the dates in the data. The current time is never used.

| Term | Meaning |
| --- | --- |
| Observed days | The dates in the data: 365 for collected data |
| Contributions | The sum of counts for the chosen accounts |
| Active day | A date on which that sum is above zero. Activity on several accounts still makes one active day |
| Share of days active | Active days ÷ observed days |
| Average per day | Contributions ÷ observed days |
| Average per active day | Contributions ÷ active days. Shown as `–` if there are none |
| Busiest day | The date with the highest sum. If several tie, the most recent, and the card says how many tied |
| Streak | Consecutive UTC dates that are all active. With accounts combined, it may alternate between forges |
| Current recorded streak | The streak ending on the final date in the data; zero if that date is inactive |
| Longest recorded streak | The longest within the observed days, not an all-time record. If several tie, the most recent |
| Most recent active date | The last active date in the data |
| Weekday totals | Contributions summed by UTC weekday. These are totals, not averages per occurrence: in 365 days one weekday occurs 53 times and the others 52, and shorter data can differ more |
| Month totals | Contributions by calendar month. A month is marked `(part)` when any of its dates is missing from the data. A year of data usually spans 13 months |
| Contribution share | An account's contributions ÷ those of the accounts listed |
| Overlap categories | Dates active on only the first account, only the second, both, or neither. The four add up to the observed days |
| Active on either | First + second − both |
| Share of active days | An account's active days ÷ days active on either. The two can add up to more than 100% |
| Days added | The dates active only on the other account. Adding the second to the first adds the days that are only on the second |

Calculations keep full precision and are rounded only when drawn. Shares in `comparison` and `distribution` are rounded to tenths of a percent so that they add up to 100%, which can leave equal counts 0.1 apart. A share or average too small to show is written as `<0.1`, not as zero.

## Reading the figures

- **A count is not a day.** Contributions measure how much was recorded; active days measure how often. Overlap counts days only.
- **Mirrored work may be counted twice**, once on each forge. ForgeMap does not try to match individual contributions, and activity on both accounts on one day does not show whether the work was the same.
- **Forges define a contribution differently**, so shares and comparisons between them are approximate.
- **The dates are a window.** A streak may have started before it, and the first and last months are usually partial.
- **Today may be unfinished.** If data is collected before you have done anything that day, the current streak is zero.
- These figures describe recorded activity. They are not a measure of productivity or of a developer.

## In a README

GitHub keeps the `width` attribute, so two cards sit side by side where there is room and stack on a narrow screen:

```html
<p>
  <img src="widgets/stats-radical.svg" width="400" alt="2,346 contributions on 245 days in the past year, across GitHub and Codeberg">
  <img src="widgets/streak-radical.svg" width="400" alt="Longest streak in the past year: 14 days">
</p>
```

Put the figures that matter in the `alt` text: it is normally all a screen reader receives from an image. Update it when you replace the file. The cards have not yet been checked as GitHub or Codeberg display them.

`npm run gallery` builds example profile layouts in `gallery/`.
