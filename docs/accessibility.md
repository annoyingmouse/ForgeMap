# Accessibility

ForgeMap aims for WCAG 2.2 AA. It has **not** been shown to conform: automated checks cover only part of the criteria, and no person has yet carried out the checks listed below.

## Target size (SC 2.5.8) and the day squares

Day squares are 12–18 CSS pixels with a 3px gap. That is below the 24px minimum, and too close together for the spacing exception.

ForgeMap relies on the **Equivalent** exception: the function can be achieved through a different control on the same page that meets the criterion. That control is the **Show a day** date field, below the calendar.

| | Day square | Show a day |
| --- | --- | --- |
| Makes a day the current one | yes | yes |
| Shows its date, the counts for the accounts in view and their total | yes | yes, the same text |
| Works in Combined, single-account and Diagonal views | yes | yes |
| Announced to assistive technology | the square's name | a live region with the same text |
| Size | 12–18px | at least 32px high |

An entry the date field cannot use is explained when you leave the field or press Enter, not while you are typing.

Pointing at a square previews its text without selecting it; the chosen day's text returns when the pointer leaves the calendar. That is a convenience, and clicking or the date field gives the same information.

The squares keep their size because a year in one view depends on it. Whether the date field is a good enough equivalent is a judgement, and reviewers should challenge it.

### What the tests check

- `tests/browser/equivalence.spec.js`: in every view, including a changed diagonal pair, the field and a square give the same result; other controls are at least 24px.
- `tests/browser/rendering.spec.js`: axe runs with every rule on. Axe cannot decide target size for the squares and reports them as needing review; only day squares may appear there. A further test adds small buttons elsewhere and confirms the audit reports them.

## SVG widgets

A widget is a still image. It has a `<title>` as its name and a `<desc>` summarising the view, totals, active days and dates. These are available when the SVG is opened directly or placed inline, but not normally through `<img>` or Markdown, so give alternative text there.

Statistical cards write their figures as text, and their descriptions repeat them in words, including per-account figures that weekday and monthly bars show only by colour. Overlap categories are each named beside their count. As with calendars, an image in Markdown exposes none of this, so the alternative text has to carry it.

In calendar widgets, days are told apart by colour and, in diagonal widgets, position. There is no per-day text. Readers who need daily figures need the web component's table or the source sites. Unit tests check that text colours reach 4.5:1 against each theme's background and that neighbouring intensity levels differ; neither shows that the levels are distinguishable for every reader, and custom colours are not checked.

## Themed colours

Pages can recolour the web component, and nothing checks what they choose. [theming.md](theming.md#accessibility) gives the ratios to aim for. The themed example is audited with axe; custom palettes are otherwise unchecked.

## Still to be checked by a person

Status at 0.3.0: none of these has been done.

- [ ] SVG widgets opened directly and inline with a screen reader, and as rendered on GitHub and Codeberg.
- [ ] SVG themes with colour-vision deficiency simulation, including the cards' stacked and divided bars.
- [ ] NVDA or JAWS with Firefox and Chrome: day names, the date field's announcement, view buttons, table.
- [ ] VoiceOver on macOS Safari and iOS, and TalkBack on Android.
- [ ] The date field on real touch devices and in real Safari: can every day be chosen, and is the system date picker itself usable?
- [ ] The date field's error messages with a screen reader, and the `YYYY-MM-DD` hint in a browser without a date picker.
- [ ] Speech input, for example "click Show a day".
- [ ] 200% and 400% zoom, and increased text spacing.
- [ ] Windows High Contrast themes (only emulation has been tested).
- [ ] Non-text contrast (SC 1.4.11): pale squares are low in contrast with the background. The counts are available as text, but this needs a judgement.
