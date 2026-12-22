// <forge-map>: the browser view of a ForgeMap calendar.
// Calculations live in forge-map-core.js; copy both files onto your site.

import {
  choosePair,
  dayShades,
  describeDay,
  formatDate,
  formatNumber,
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

function element(tag, properties = {}, ...children) {
  const node = Object.assign(document.createElement(tag), properties)
  node.append(...children)
  return node
}

const STYLE = `
:host{display:block;color:var(--ink,#183c36);font:15px/1.5 system-ui}
[hidden]{display:none!important}
header,footer,nav,.day-picker{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
header{justify-content:space-between}
strong{font-size:clamp(24px,4vw,36px);letter-spacing:-.04em}
button{cursor:pointer;color:inherit;background:none;border:0;font:inherit}
nav{padding:4px;background:#edf2ef;border-radius:12px;gap:2px}
nav button{padding:7px 12px;border-radius:9px;font-size:14px}
nav button[aria-pressed=true]{background:#163f38;color:#fff}
select,input{min-height:32px;font:inherit;padding:5px;border:1px solid #6f857d;border-radius:6px;background:#fff;color:inherit}
aside{margin-top:15px}
aside label{display:inline-block;margin:5px}
.status{margin:12px 0 0}
.status:empty{margin:0}
.scroll{overflow:auto;padding:6px;margin:24px -6px 16px;container-type:inline-size}
/* Whole-pixel columns, so that every day is painted at the same size. */
.grid{display:grid;grid-template-columns:34px repeat(var(--weeks),clamp(12px,round(down,(100cqi - 34px) / var(--weeks) - 3px,1px),18px));grid-template-rows:22px repeat(7,auto);gap:3px;width:max-content;font-size:12px}
.grid span{min-width:0;white-space:nowrap;line-height:1;align-self:center}
.day{appearance:none;width:100%;min-width:0;aspect-ratio:1;align-self:start;padding:0;border-radius:2px;--a:var(--upper);--b:var(--lower);background:var(--a)}
/* One gradient, so that neither colour shows through at the edges of the other.
   Its midline runs from the bottom-left corner to the top-right corner. */
.day[data-lower]{background:linear-gradient(to bottom right,var(--a) calc(50% - .5px),var(--b) calc(50% + .5px)) border-box}
:is(button,select,input,summary,.scroll):focus-visible,.day:hover{outline:2px solid #101d31;outline-offset:1px;z-index:1}
footer{gap:16px;font-size:13px}
.swatch{display:inline-block;width:15px;height:15px;vertical-align:-2px;margin-right:6px;border-radius:2px;background:var(--key)}
.swatch.upper-left{background:linear-gradient(to bottom right,var(--key) 50%,${NEUTRAL} 50%)}
.swatch.lower-right{background:linear-gradient(to bottom right,${NEUTRAL} 50%,var(--key) 50%)}
.scale{display:flex;flex-wrap:wrap;gap:4px 14px;margin:10px 0 0;padding:0;list-style:none;font-size:13px}
.scale .swatch{--key:#163f38}
.scale [data-level="0"]{background:${NEUTRAL}}
.scale [data-level="1"]{opacity:.35}
.scale [data-level="2"]{opacity:.55}
.scale [data-level="3"]{opacity:.78}
.totals{display:flex;flex-wrap:wrap;gap:4px 18px;margin:8px 0 0;padding:0;list-style:none;font-size:14px}
.detail{margin:18px 0 0;padding:13px 0;border-top:1px solid #dae5de;font-variant-numeric:tabular-nums}
.day-picker{font-size:14px}
.day-picker label{display:flex;gap:10px;align-items:center}
/* Keeps its height when empty, so that nothing moves as a message appears. */
.date-error{min-height:1.5em;margin:4px 0 0;font-size:14px;color:#8c1d18}
input[aria-invalid=true]{border:2px solid #8c1d18}
details{margin-top:12px;font-size:14px}
summary{cursor:pointer;padding:4px 0}
.table-scroll{max-height:320px;overflow:auto}
table{border-collapse:collapse;width:100%;font-variant-numeric:tabular-nums}
caption{text-align:left;padding:6px 0}
th,td{padding:4px 8px;border-bottom:1px solid #dae5de;text-align:right}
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
  }

  #el(selector) {
    return this.shadowRoot.querySelector(selector)
  }

  connectedCallback() {
    this.#scheduleSync()
  }

  disconnectedCallback() {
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
    const labels = [
      ...layout.weekdays.map(({ name, weekday }) => label(name, 1, 2 + weekday)),
      ...layout.months.map(({ name, week }) => label(name, 2 + week, 1)),
    ]
    this.#cells = layout.cells.map(({ date, week, weekday }, i) => {
      const cell = element("button", { type: "button", className: "day" })
      cell.dataset.date = date
      cell.style.gridArea = `${2 + weekday} / ${2 + week}`
      cell.onmouseenter = () => this.#describe(i)
      // Not every browser focuses a clicked button, so a click selects explicitly.
      cell.onclick = () => this.#select(i)
      cell.onfocus = () => this.#select(i)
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
      cell.dataset.upper = upper.level
      cell.style.setProperty("--upper", upper.fill)
      // The mix is only used in forced colours, where the system chooses the colour.
      cell.style.setProperty("--upper-mix", `${upper.mix}%`)
      if (lower) {
        cell.dataset.lower = lower.level
        cell.style.setProperty("--lower", lower.fill)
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
    this.#el("small").textContent = this.#loadedKey.startsWith("demo:")
      ? "Sample data · No accounts connected"
      : generatedAt
        ? `Updated ${new Date(generatedAt).toLocaleString("en-GB")} · Dates in UTC`
        : "Dates in UTC"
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
            colours[i],
            side ? "lower-right" : "upper-left",
          )
        : key(labels[i], colours[i]),
    )
    if (this.#mode === "combined" && labels.length > 1)
      keys.push(key("Multiple accounts", MULTIPLE))
    const hint = diagonal ? "Each half darkens independently" : "Darker squares mean more activity"
    this.#el("footer").replaceChildren(...keys, element("span", { textContent: hint }))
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
