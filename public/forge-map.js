// <forge-map>: the browser view of a ForgeMap calendar.
// Calculations live in forge-map-core.js; copy both files onto your site.

import {
  choosePair,
  dayShades,
  describeDay,
  formatDate,
  formatNumber,
  formatTimestamp,
  isDate,
  LEVELS,
  layoutCalendar,
  MULTIPLE,
  NEUTRAL,
  parseActivity,
  plural,
  sampleActivity,
  selectAccounts,
  summarise,
} from "./forge-map-core.js"

const TIMEOUT = 20_000
/** How far the calendar fades at an edge with more weeks beyond it, in pixels. */
const FADE = 28
/** A page's own colour for an account, numbered from 0 as in activity.json. */
const account = (i) => `var(--forge-account-${i})`
const accountKey = (i, colour) => `var(--forge-account-${i},${colour})`
// Colours a page can replace through custom properties, with their defaults.
const INACTIVE = `var(--forge-inactive,${NEUTRAL})`
const SEVERAL = `var(--forge-multiple,${MULTIPLE})`
const ACCENT = "var(--forge-accent,#163f38)"
const BASE = "var(--forge-intensity-base,#fff)"
const mixed = (colour, mix, base) => `color-mix(in srgb,${colour} ${mix}%,${base})`
// The legend fades to transparent, so that it sits on any background, until a
// page chooses what the days are mixed with.
const LEGEND = LEVELS.slice(1, -1).map(({ mix }, i) => ({
  mix,
  level: `.scale [data-level="${i + 1}"]`,
}))
const legendShades = LEGEND.map(
  ({ mix, level }) =>
    `${level}{background:${mixed("var(--key)", mix, "var(--forge-intensity-base,transparent)")}}`,
).join("\n")
const forcedLegend = LEGEND.map(
  ({ mix, level }) => `${level}{background:var(--key);opacity:${mix / 100}}`,
).join("")

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties)
  node.append(...children)
  return node
}

const STYLE = `
/* Every --forge-* property is optional; see docs/theming.md. */
:host{display:block;color:var(--forge-text,var(--ink,#183c36));font:15px/1.5 system-ui;background:var(--forge-background,transparent);border-radius:var(--forge-radius,0)}
/* Set here too, so that a property still applies where a page styles the element itself. */
.status,.content{font-family:var(--forge-font-family,inherit);color:var(--forge-text,inherit)}
.summary,.grid span,.hint,#date-hint,caption,small{color:var(--forge-muted,inherit)}
[hidden]{display:none!important}
header,footer,nav,.day-picker{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
header{justify-content:space-between}
strong{font-size:clamp(24px,4vw,36px);letter-spacing:-.04em}
button{cursor:pointer;color:inherit;background:none;border:0;font:inherit}
nav{padding:4px;background:var(--forge-control-background,#edf2ef);border-radius:var(--forge-radius,12px);gap:2px}
nav button{padding:7px 12px;border-radius:var(--forge-radius,9px);font-size:14px;color:var(--forge-control-text,inherit)}
nav button[aria-pressed=false]:hover{background:var(--forge-control-hover-background,transparent)}
nav button[aria-pressed=true]{background:var(--forge-control-active-background,${ACCENT});color:var(--forge-control-active-text,#fff)}
select,input{min-height:32px;font:inherit;padding:5px;border:1px solid var(--forge-control-border,#6f857d);border-radius:var(--forge-radius,6px);background:var(--forge-control-background,#fff);color:var(--forge-control-text,inherit);accent-color:var(--forge-accent,auto)}
/* The header is the container, so that the component's own width still counts its contents. */
header{container-type:inline-size}
${[
  [4, 28],
  [6, 40],
  [8, 52],
]
  .map(
    ([buttons, ems]) =>
      `@container (max-width:${ems}em){nav:has(button:nth-child(${buttons})){display:grid;grid-template-columns:repeat(2,minmax(0,1fr));width:100%}}`,
  )
  .join("\n")}
nav button{overflow-wrap:anywhere}
/* An odd one out takes the whole row. */
@container (max-width:52em){nav button:last-child:nth-child(odd){grid-column:1/-1}}
aside{margin-top:15px}
aside label{display:inline-block;margin:5px}
.status{margin:12px 0 0}
.status:empty{margin:0}
.scroll{overflow:auto;padding:6px;margin:24px -6px 16px;container-type:inline-size;scroll-padding-inline:${FADE + 6}px}
.scroll.more-left{mask-image:linear-gradient(to right,transparent,#000 ${FADE}px)}
.scroll.more-right{mask-image:linear-gradient(to left,transparent,#000 ${FADE}px)}
.scroll.more-left.more-right{mask-image:linear-gradient(to right,transparent,#000 ${FADE}px,#000 calc(100% - ${FADE}px),transparent)}
.scroll-hint{margin:-10px 0 14px;font-size:13px;color:var(--forge-muted,inherit)}
/* Whole-pixel columns, so that every day is painted at the same size. */
.grid{display:grid;grid-template-columns:34px repeat(var(--weeks),clamp(12px,round(down,(100cqi - 34px) / var(--weeks) - 3px,1px),18px));grid-template-rows:22px repeat(7,auto);gap:3px;width:max-content;font-size:12px}
.grid span{min-width:0;white-space:nowrap;line-height:1;align-self:center}
.day{appearance:none;width:100%;min-width:0;aspect-ratio:1;align-self:start;padding:0;border-radius:2px;--a:var(--upper);--b:var(--lower);background:var(--a)}
/* One gradient, so that neither colour shows through at the edges of the other.
   Its midline runs from the bottom-left corner to the top-right corner. */
.day[data-lower]{background:linear-gradient(to bottom right,var(--a) calc(50% - .5px),var(--b) calc(50% + .5px)) border-box}
:is(button,select,input,summary,.scroll):focus-visible,.day:hover{outline:2px solid var(--forge-focus,#101d31);outline-offset:1px;z-index:1}
footer{gap:16px;font-size:13px}
.swatch{display:inline-block;width:15px;height:15px;vertical-align:-2px;margin-right:6px;border-radius:2px;background:var(--key)}
.swatch.upper-left{background:linear-gradient(to bottom right,var(--key) 50%,${INACTIVE} 50%)}
.swatch.lower-right{background:linear-gradient(to bottom right,${INACTIVE} 50%,var(--key) 50%)}
.scale{display:flex;flex-wrap:wrap;gap:4px 14px;margin:10px 0 0;padding:0;list-style:none;font-size:13px}
.scale .swatch{--key:var(--_scale,${ACCENT})}
.scale [data-level="0"]{background:${INACTIVE}}
${legendShades}
.totals{display:flex;flex-wrap:wrap;gap:4px 18px;margin:8px 0 0;padding:0;list-style:none;font-size:14px}
.detail{margin:18px 0 0;padding:13px 0;border-top:1px solid var(--forge-border,#dae5de);font-variant-numeric:tabular-nums}
.day-picker{font-size:14px}
.day-picker label{display:flex;gap:10px;align-items:center}
/* Keeps its height when empty, so that nothing moves as a message appears. */
.date-error{min-height:1.5em;margin:4px 0 0;font-size:14px;color:var(--forge-error,#8c1d18)}
input[aria-invalid=true]{border:2px solid var(--forge-error,#8c1d18)}
details{margin-top:12px;font-size:14px}
summary{cursor:pointer;padding:4px 0}
.table-scroll{max-height:320px;overflow:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
caption{text-align:left;padding:6px 0}
th,td{padding:4px 8px;border-bottom:1px solid var(--forge-border,#dae5de);text-align:right}
th:first-child,td:first-child{text-align:left}
small{display:block;margin-top:10px}
.visually-hidden{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
@media (forced-colors:active){
  .day,.swatch{forced-color-adjust:none}
  .day{border:1px solid CanvasText;--a:color-mix(in srgb,CanvasText var(--upper-mix),Canvas);--b:color-mix(in srgb,CanvasText var(--lower-mix),Canvas)}
  .swatch{border:1px solid CanvasText;--key:CanvasText!important}
  .swatch.upper-left{background:linear-gradient(to bottom right,CanvasText 50%,Canvas 50%)}
  .swatch.lower-right{background:linear-gradient(to bottom right,Canvas 50%,CanvasText 50%)}
  .scale [data-level="0"]{background:Canvas}
  ${forcedLegend}
  nav button[aria-pressed=true]{forced-color-adjust:none;background:Highlight;color:HighlightText}
  .day:hover,.day:focus-visible{outline-color:Highlight}
}
`

const TEMPLATE = `
<style>${STYLE}</style>
<p class="status" role="status"></p>
<div class="content" hidden>
  <header><div><strong></strong><div class="summary"></div></div><nav aria-label="Activity source"></nav></header>
  <ul class="totals" aria-label="Totals for each account"></ul>
  <aside hidden><label>Upper left <select class="left"></select></label><label>Lower right <select class="right"></select></label></aside>
  <div class="scroll"><div class="grid" role="group" aria-label="Contributions by day" aria-describedby="help"></div></div>
  <p class="scroll-hint" hidden>Scroll sideways to see more weeks</p>
  <p id="help" class="visually-hidden">Use the up and down arrow keys to move by a day, left and right to move by a week, and Home or End for the first or last day.</p>
  <footer></footer>
  <ul class="scale" aria-label="Shading by number of contributions">
    ${LEVELS.map(({ label }, i) => `<li><span class="swatch" data-level="${i}" aria-hidden="true"></span>${label}</li>`).join("")}
  </ul>
  <p class="detail"></p>
  <div class="day-picker">
    <label>Show a day <input type="date" autocomplete="off" aria-describedby="date-hint date-error"></label>
    <span id="date-hint" hidden>Format: YYYY-MM-DD</span>
  </div>
  <p id="date-error" class="date-error" aria-live="polite"></p>
  <p class="announcement visually-hidden" aria-live="polite"></p>
  <details>
    <summary>Show activity as a table</summary>
    <div class="table-scroll" tabindex="0" role="region" aria-label="Activity table"><table></table></div>
  </details>
  <small></small>
</div>
`

const Base = globalThis.HTMLElement ?? class {}

export class ForgeMap extends Base {
  static observedAttributes = ["src", "demo", "extra", "diagonal"]

  #data
  #loadedKey
  #pendingKey
  #request
  #mode = "combined" // "combined", "diagonal" or an account number
  #pair = [0, 1]
  #cells = []
  #active = 0
  #tabs = []
  #observer = new ResizeObserver(() => this.#fit())
  // Where the calendar was scrolled to, as last seen at the width it then had.
  #place = { width: 0, left: 0, overflows: false, atEnd: true }

  constructor() {
    super()
    this.attachShadow({ mode: "open" }).innerHTML = TEMPLATE
    this.#el(".left").onchange = () => this.#choose(0)
    this.#el(".right").onchange = () => this.#choose(1)
    const input = this.#el("input")
    input.oninput = () => this.#pickDate()
    // Complaints wait until the reader has finished: on leaving the field or pressing Enter.
    input.onblur = () => this.#checkDate()
    input.onkeydown = (event) => {
      if (event.key === "Enter") this.#checkDate()
    }
    this.#el(".grid").onmouseleave = () => {
      if (this.#data) this.#describe(this.#active)
    }
    this.#el("details").ontoggle = () => this.#drawTable()
    const scroll = this.#el(".scroll")
    scroll.onscroll = () => {
      this.#showEdges()
      // A scroll caused by a change of width waits for #fit() to put it right.
      if (scroll.clientWidth === this.#place.width) this.#remember()
    }
  }

  #remember() {
    const scroll = this.#el(".scroll")
    this.#place = {
      width: scroll.clientWidth,
      left: scroll.scrollLeft,
      overflows: scroll.scrollWidth > scroll.clientWidth,
      atEnd: !scroll.classList.contains("more-right"),
    }
  }

  /** Runs when the calendar's size changes, and when the element is put into a page. */
  #fit() {
    const { width } = this.#place
    const now = this.#el(".scroll").clientWidth
    // Nothing to measure while hidden. Showing it again counts as a change of width.
    if (!now) {
      this.#place.width = 0
      return
    }
    if (now !== width) this.#reposition()
    this.#showEdges()
    this.#remember()
  }

  /**
   * A calendar that already scrolled keeps its place. One that newly does so shows
   * the latest weeks, or the chosen day if that would be out of sight there.
   */
  #reposition() {
    if (!this.#cells.length) return
    const scroll = this.#el(".scroll")
    const { overflows, atEnd, left } = this.#place
    scroll.scrollLeft = overflows && !atEnd ? left : scroll.scrollWidth
    if (!overflows) {
      const view = scroll.getBoundingClientRect()
      const day = this.#cells[this.#active].getBoundingClientRect()
      if (day.left < view.left + FADE) {
        scroll.scrollLeft -= view.left + view.width / 2 - (day.left + day.width / 2)
      }
    }
    const focused = this.shadowRoot.activeElement
    if (focused?.matches(".day:focus-visible")) this.#reveal(focused)
  }

  /** Marks the edges with more weeks beyond them, and hides month names cut by one. */
  #showEdges() {
    const scroll = this.#el(".scroll")
    const view = scroll.getBoundingClientRect()
    const grid = this.#el(".grid").getBoundingClientRect()
    if (!view.width) return
    // The scroller has 6px of padding on each side.
    const left = grid.left < view.left + 5
    const right = grid.right > view.right - 5
    scroll.classList.toggle("more-left", left)
    scroll.classList.toggle("more-right", right)
    this.#el(".scroll-hint").hidden = !left && !right
    for (const month of scroll.querySelectorAll(".month")) {
      const { left: start } = month.getBoundingClientRect()
      const cut =
        (left && start < view.left + FADE / 2) ||
        (right && start + month.scrollWidth > view.right - FADE / 2)
      month.style.visibility = cut ? "hidden" : ""
    }
  }

  /** Brings a day reached by keyboard or date field out from under a faded edge. */
  #reveal(cell) {
    const scroll = this.#el(".scroll")
    const view = scroll.getBoundingClientRect()
    const day = cell.getBoundingClientRect()
    const before = view.left + FADE - day.left
    const after = day.right - (view.right - FADE)
    if (before > 0) scroll.scrollLeft -= before
    else if (after > 0) scroll.scrollLeft += after
  }

  #el(selector) {
    return this.shadowRoot.querySelector(selector)
  }

  connectedCallback() {
    // Moving an element resets its scrolling, so treat the width as new.
    this.#place.width = 0
    this.#observer.observe(this.#el(".scroll"))
    this.#scheduleSync()
  }

  disconnectedCallback() {
    this.#observer.disconnect()
    // Moving an element disconnects and reconnects it at once; don't abort for that.
    queueMicrotask(() => {
      if (!this.isConnected) this.#cancel()
    })
  }

  attributeChangedCallback(name, previous, value) {
    if (name === "diagonal") {
      if (previous === null && value !== null) this.#mode = "diagonal"
      else if (value === null && this.#mode === "diagonal") this.#mode = "combined"
      if (this.#data) this.#draw()
    } else {
      this.#scheduleSync()
    }
  }

  #scheduleSync() {
    // Several attributes changed together should cause one load.
    queueMicrotask(() => this.#sync())
  }

  #cancel() {
    this.#request?.abort()
    this.#request = undefined
    this.#pendingKey = undefined
  }

  #sync() {
    if (!this.isConnected) return
    const demo = this.hasAttribute("demo")
    const extra = this.hasAttribute("extra")
    const src = this.getAttribute("src") || "/activity.json"
    const key = demo ? `demo:${extra}` : `src:${src}`
    if (key === this.#pendingKey) return
    if (key === this.#loadedKey) {
      // Back to what is already shown: drop any request for something else.
      if (this.#pendingKey !== undefined) {
        this.#cancel()
        this.#showState("ready")
      }
      return
    }
    this.#cancel()
    if (demo) this.#show(key, parseActivity(sampleActivity(extra)))
    else this.#load(key, src)
  }

  async #load(key, src) {
    const controller = new AbortController()
    this.#request = controller
    this.#pendingKey = key
    this.#showState("loading")
    let state = "unavailable"
    try {
      const signal = AbortSignal.any([controller.signal, AbortSignal.timeout(TIMEOUT)])
      const response = await fetch(src, { signal })
      if (!response.ok) throw Error("Request failed")
      const text = await response.text()
      state = "invalid"
      const data = parseActivity(JSON.parse(text))
      if (controller.signal.aborted) return
      this.#pendingKey = undefined
      this.#show(key, data)
    } catch {
      // A newer request or a removal replaced this one; say nothing.
      if (controller.signal.aborted) return
      this.#pendingKey = undefined
      this.#loadedKey = undefined
      this.#data = undefined
      this.#showState(state)
    }
  }

  #showState(state) {
    const messages = {
      loading: "Loading activity…",
      unavailable: "Activity unavailable.",
      invalid: "The activity data is not valid.",
      empty: "No contributions in this period.",
      ready: "",
    }
    if (state === "ready" && this.#data?.days.every((day) => !day.counts.some(Boolean))) {
      state = "empty"
    }
    this.dataset.state = state
    this.#el(".status").textContent = messages[state]
    // While reloading, keep what is on screen so that focus is not lost.
    const reloading = state === "loading" && this.#data !== undefined
    this.#el(".content").hidden = !reloading && state !== "ready" && state !== "empty"
  }

  #show(key, data) {
    const sameAccounts = JSON.stringify(data.labels) === JSON.stringify(this.#data?.labels)
    this.#data = data
    this.#loadedKey = key
    if (!sameAccounts) this.#buildControls()
    this.#buildGrid()
    this.#showState("ready")
    this.#draw()
    this.#el(".scroll").scrollLeft = this.#el(".grid").scrollWidth
    this.#showEdges()
    this.#remember()
  }

  /** Builds the parts that depend on which accounts exist. */
  #buildControls() {
    const { labels } = this.#data
    const nav = this.#el("nav")
    const focused = this.#tabs.indexOf(this.shadowRoot.activeElement)
    const modes = ["combined", ...labels.map((_, i) => i)]
    if (labels.length > 1) modes.push("diagonal")

    if (!modes.includes(this.#mode)) this.#mode = "combined"
    // On first load, the attribute decides which view opens.
    if (!this.#tabs.length && labels.length > 1 && this.hasAttribute("diagonal")) {
      this.#mode = "diagonal"
    }
    this.#pair = this.#pair.every((i) => i < labels.length) ? this.#pair : [0, 1]

    this.#tabs = modes.map((mode) => {
      const text =
        mode === "combined" ? "Combined" : mode === "diagonal" ? "Diagonal" : labels[mode]
      return element("button", {
        type: "button",
        textContent: text,
        onclick: () => {
          this.#mode = mode
          this.#draw()
        },
      })
    })
    nav.replaceChildren(...this.#tabs)
    if (focused >= 0) this.#tabs[Math.min(focused, this.#tabs.length - 1)].focus()

    for (const select of [this.#el(".left"), this.#el(".right")]) {
      select.replaceChildren(
        ...labels.map((label, i) => element("option", { value: String(i), textContent: label })),
      )
    }
  }

  /** Builds the month labels and day buttons. Modes only restyle them. */
  #buildGrid() {
    const { days } = this.#data
    const grid = this.#el(".grid")
    const sameDates = this.#cells.length === days.length && grid.dataset.first === days[0].date
    if (sameDates) return

    const hadFocus = this.#cells.includes(this.shadowRoot.activeElement)
    const activeDate = this.#cells[this.#active]?.dataset.date
    const layout = layoutCalendar(days)
    // Row 1 holds the months and column 1 the weekday names.
    const label = (text, column, row) => {
      const span = element("span", { textContent: text })
      span.style.gridArea = `${row} / ${column}`
      span.setAttribute("aria-hidden", "true")
      return span
    }
    const month = ({ name, week }) => {
      const span = label(name, 2 + week, 1)
      span.className = "month"
      return span
    }
    const labels = [
      ...layout.weekdays.map(({ name, weekday }) => label(name, 1, 2 + weekday)),
      ...layout.months.map(month),
    ]
    this.#cells = layout.cells.map(({ date, week, weekday }, i) => {
      const cell = element("button", { type: "button", className: "day" })
      cell.dataset.date = date
      cell.style.gridArea = `${2 + weekday} / ${2 + week}`
      cell.onmouseenter = () => this.#describe(i)
      // Not every browser focuses a clicked button, so a click selects explicitly.
      cell.onclick = () => this.#select(i)
      cell.onfocus = () => {
        this.#select(i)
        // Not after a click: moving the grid then would move the day from the pointer.
        if (cell.matches(":focus-visible")) this.#reveal(cell)
      }
      cell.onkeydown = (event) => this.#move(event, i)
      return cell
    })
    grid.style.setProperty("--weeks", layout.weeks)
    grid.dataset.first = days[0].date
    grid.replaceChildren(...labels, ...this.#cells)

    const kept = days.findIndex((day) => day.date === activeDate)
    this.#active = kept < 0 ? days.length - 1 : kept
    if (hadFocus) this.#cells[this.#active].focus()

    const input = this.#el("input")
    input.min = days[0].date
    input.max = days.at(-1).date
  }

  #selected() {
    return selectAccounts(this.#mode, this.#pair, this.#data.labels.length)
  }

  #detail(i) {
    return describeDay(this.#data.labels, this.#data.days[i], this.#selected())
  }

  #describe(i) {
    this.#el(".detail").textContent = this.#detail(i)
  }

  /** Makes a day the current one: reached by Tab, shown in the date field and described. */
  #select(i) {
    this.#cells[this.#active].tabIndex = -1
    this.#active = i
    this.#cells[i].tabIndex = 0
    this.#el("input").value = this.#data.days[i].date
    this.#dateError("")
    this.#describe(i)
  }

  #move(event, i) {
    if (event.altKey || event.ctrlKey || event.metaKey) return
    const last = this.#cells.length - 1
    const step = {
      ArrowDown: 1,
      ArrowUp: -1,
      ArrowRight: 7,
      ArrowLeft: -7,
      Home: -i,
      End: last - i,
    }
    if (!Object.hasOwn(step, event.key)) return
    event.preventDefault()
    this.#cells[i + step[event.key]]?.focus()
  }

  #dateError(message) {
    this.#el(".date-error").textContent = message
    if (message) this.#el("input").setAttribute("aria-invalid", "true")
    else this.#el("input").removeAttribute("aria-invalid")
  }

  /** Says what is wrong with a finished entry. An empty field is not an error. */
  #checkDate() {
    if (!this.#data) return
    const input = this.#el("input")
    const { value } = input
    const { days } = this.#data
    // A date picker reports a half-filled entry as empty, with badInput set.
    if (!value && !input.validity.badInput) return
    if (days.some((day) => day.date === value)) return
    if (!isDate(value)) {
      this.#dateError(
        input.type === "date" ? "Enter a complete date." : "Enter a date as YYYY-MM-DD.",
      )
      return
    }
    const long = (date) => formatDate(date, { dateStyle: "long" })
    this.#dateError(`Choose a date from ${long(days[0].date)} to ${long(days.at(-1).date)}.`)
  }

  #pickDate() {
    // Say nothing while a date is still being typed.
    this.#dateError("")
    const i = this.#data.days.findIndex((day) => day.date === this.#el("input").value)
    if (i < 0) return
    this.#select(i)
    this.#cells[i].scrollIntoView({ block: "nearest", inline: "nearest" })
    this.#reveal(this.#cells[i])
    this.#el(".announcement").textContent = this.#detail(i)
  }

  #choose(side) {
    const next = Number(this.#el(side ? ".right" : ".left").value)
    this.#pair = choosePair(this.#pair, side, next)
    this.#draw()
  }

  #draw() {
    const { labels, colours, days, generatedAt } = this.#data
    if (this.#mode === "diagonal" && labels.length < 2) this.#mode = "combined"
    const diagonal = this.#mode === "diagonal"
    const selected = this.#selected()
    this.#el("aside").hidden = !diagonal || labels.length <= 2
    this.#el(".left").value = String(this.#pair[0])
    this.#el(".right").value = String(this.#pair[1])
    const modes = ["combined", ...labels.map((_, i) => i), "diagonal"]
    for (const [i, tab] of this.#tabs.entries()) {
      tab.setAttribute("aria-pressed", String(modes[i] === this.#mode))
    }

    this.#cells.forEach((cell, i) => {
      const { upper, lower } = dayShades(days[i].counts, colours, selected, diagonal)
      // The colour each shade is made from, matching dayShades().
      const used = selected.filter((j) => days[i].counts[j])
      const several = !diagonal && used.length > 1
      const first = diagonal ? selected[0] : (used[0] ?? selected[0])
      cell.dataset.upper = upper.level
      this.#paint(cell, "upper", upper, colours[first], several ? undefined : first)
      // The mix is only used in forced colours, where the system chooses the colour.
      cell.style.setProperty("--upper-mix", `${upper.mix}%`)
      if (lower) {
        cell.dataset.lower = lower.level
        this.#paint(cell, "lower", lower, colours[selected[1]], selected[1])
        cell.style.setProperty("--lower-mix", `${lower.mix}%`)
      } else {
        delete cell.dataset.lower
      }
      cell.setAttribute("aria-label", this.#detail(i))
      cell.tabIndex = i === this.#active ? 0 : -1
    })

    const { total, activeDays, accountTotals } = summarise(days, selected)
    this.#el("strong").textContent = plural(total, "contribution")
    this.#el(".summary").textContent =
      `${plural(activeDays, "active day")} in the last ${days.length} days` +
      (diagonal && labels.length > 2 ? " · Selected pair only" : "")
    this.#el(".totals").replaceChildren(
      ...labels.map((label, j) =>
        element("li", { textContent: `${label}: ${formatNumber(accountTotals[j])}` }),
      ),
    )
    this.#drawLegend(selected)
    this.#select(this.#active)
    // Browsers without a date picker show a text box, which needs the format spelling out.
    this.#el("#date-hint").hidden = this.#el("input").type === "date"
    this.#drawTable()
    // What was loaded says whether this is a demonstration; a missing time does not.
    const updated = formatTimestamp(generatedAt)
    this.#el("small").textContent = this.#loadedKey.startsWith("demo:")
      ? "Sample data · No accounts connected"
      : updated
        ? `Updated ${updated} · Activity dates are in UTC`
        : "Dates in UTC"
  }

  /**
   * Sets one fill. The plain value is the hexadecimal colour. The private
   * properties each name a custom property with no fallback, so each is invalid,
   * and passed over, until a page sets it. CSS does the rest, including later
   * changes. `owner` is the account, or undefined for a day that several share.
   */
  #paint(cell, side, { level, mix, fill }, colour, owner) {
    const set = (name, value) => {
      if (value) cell.style.setProperty(name, value)
      else cell.style.removeProperty(name)
    }
    const several = owner === undefined
    const source = several ? MULTIPLE : colour
    set(`--_${side}-base`, level && mixed(source, mix, "var(--forge-intensity-base)"))
    set(
      `--_${side}-own`,
      level && mixed(several ? "var(--forge-multiple)" : account(owner), mix, BASE),
    )
    set(`--${side}`, level ? `var(--_${side}-own,var(--_${side}-base,${fill}))` : INACTIVE)
  }

  #drawLegend(selected) {
    const { labels, colours } = this.#data
    const diagonal = this.#mode === "diagonal"
    const key = (text, colour, shape = "") => {
      const swatch = element("span", { className: `swatch ${shape}` })
      swatch.style.setProperty("--key", colour)
      swatch.setAttribute("aria-hidden", "true")
      return element("span", {}, swatch, text)
    }
    const keys = selected.map((i, side) =>
      diagonal
        ? key(
            `${side ? "Lower right" : "Upper left"} · ${labels[i]}`,
            accountKey(i, colours[i]),
            side ? "lower-right" : "upper-left",
          )
        : key(labels[i], accountKey(i, colours[i])),
    )
    if (this.#mode === "combined" && labels.length > 1) keys.push(key("Multiple accounts", SEVERAL))
    // One account alone has a scale in its own colour; other views share a neutral one.
    const scale = this.#el(".scale")
    if (typeof this.#mode === "number") {
      scale.style.setProperty("--_scale", accountKey(this.#mode, colours[this.#mode]))
    } else {
      scale.style.removeProperty("--_scale")
    }
    const hint = diagonal ? "Each half darkens independently" : "Darker squares mean more activity"
    this.#el("footer").replaceChildren(
      ...keys,
      element("span", { className: "hint", textContent: hint }),
    )
  }

  /** Built only while open: active days, newest first. */
  #drawTable() {
    const table = this.#el("table")
    if (!this.#data || !this.#el("details").open) return table.replaceChildren()
    const { labels, days } = this.#data
    const selected = this.#selected()
    const row = (cells, header = false) =>
      element(
        "tr",
        {},
        ...cells.map((text, i) =>
          header || i === 0
            ? element("th", { textContent: text, scope: header ? "col" : "row" })
            : element("td", { textContent: text }),
        ),
      )
    const rows = days.toReversed().flatMap(({ date, counts }) => {
      const total = selected.reduce((n, j) => n + counts[j], 0)
      if (!total) return []
      return row([
        formatDate(date, { dateStyle: "medium" }),
        ...selected.map((j) => formatNumber(counts[j])),
        formatNumber(total),
      ])
    })
    table.replaceChildren(
      element("caption", { textContent: "Days with contributions, newest first" }),
      element("thead", {}, row(["Date", ...selected.map((j) => labels[j]), "Total"], true)),
      element("tbody", {}, ...rows),
    )
  }
}

if (globalThis.customElements && !customElements.get("forge-map")) {
  customElements.define("forge-map", ForgeMap)
}
