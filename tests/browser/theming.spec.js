import AxeBuilder from "@axe-core/playwright"
import { activity, expect, mount, serveData, test } from "./fixtures.js"

const DATA = { ...activity(["A", "B"], [20, 4]), generatedAt: "2026-12-22T11:04:59.500Z" }

async function open(page, data = DATA, attributes = {}) {
  await serveData(page, "a", data)
  const map = await mount(page, { src: "/a.json", ...attributes })
  await expect(map).toHaveAttribute("data-state", "ready")
  return map
}

const set = (map, properties) =>
  map.evaluate((m, properties) => {
    for (const [name, value] of Object.entries(properties)) m.style.setProperty(name, value)
  }, properties)

/** Any CSS colour as [r, g, b], whichever notation the browser reports it in. */
const channels = (page, colour) =>
  page.evaluate((colour) => {
    const context = document.createElement("canvas").getContext("2d")
    context.fillStyle = colour
    context.fillRect(0, 0, 1, 1)
    return Array.from(context.getImageData(0, 0, 1, 1).data.slice(0, 3))
  }, colour)

const painted = async (page, locator, property = "background-color") =>
  channels(
    page,
    await locator.evaluate((e, p) => getComputedStyle(e).getPropertyValue(p), property),
  )

async function expectColour(page, locator, expected, property) {
  const actual = await painted(page, locator, property)
  // Engines round mixed colours slightly differently.
  for (const [i, value] of (await channels(page, expected)).entries()) {
    expect(Math.abs(actual[i] - value), `${actual} against ${expected}`).toBeLessThanOrEqual(1)
  }
}

const pressed = (map) => map.locator('nav [aria-pressed="true"]')

test("keeps its own appearance when no property is set", async ({ page }) => {
  const map = await open(page)
  await expect(map).toHaveCSS("color", "rgb(24, 60, 54)")
  await expect(map).toHaveCSS("background-color", "rgba(0, 0, 0, 0)")
  await expect(map.locator("nav")).toHaveCSS("background-color", "rgb(237, 242, 239)")
  await expect(map.locator("nav")).toHaveCSS("border-top-left-radius", "12px")
  await expect(pressed(map)).toHaveCSS("background-color", "rgb(22, 63, 56)")
  await expect(map.locator("input")).toHaveCSS("border-top-color", "rgb(111, 133, 125)")
  await expect(map.locator(".day").last()).toHaveCSS("background-color", "rgb(0, 129, 138)")
})

test("keeps the older --ink property, below --forge-text", async ({ page }) => {
  const map = await open(page)
  await set(map, { "--ink": "#010203" })
  await expect(map.locator("strong")).toHaveCSS("color", "rgb(1, 2, 3)")
  await set(map, { "--forge-text": "#040506" })
  await expect(map.locator("strong")).toHaveCSS("color", "rgb(4, 5, 6)")
})

test("takes every property by inheritance from the page", async ({ page }) => {
  const map = await open(page)
  await page.evaluate(() => {
    const style = document.createElement("style")
    style.textContent = `body {
      --forge-font-family: monospace; --forge-text: #110000; --forge-muted: #220000;
      --forge-background: #330000; --forge-border: #440000; --forge-radius: 3px;
      --forge-error: #550000; --forge-control-background: #660000;
      --forge-control-text: #770000; --forge-control-border: #880000;
      --forge-control-active-background: #990000; --forge-control-active-text: #aa0000;
      --forge-control-hover-background: #bb0000; --forge-accent: #cc0000 }`
    document.head.append(style)
  })
  const colour = (selector, value, property = "color") =>
    expect(map.locator(selector).first()).toHaveCSS(property, value)
  await expect(map).toHaveCSS("background-color", "rgb(51, 0, 0)")
  await expect(map).toHaveCSS("border-top-left-radius", "3px")
  await expect(map.locator("strong")).toHaveCSS("font-family", "monospace")
  await colour("strong", "rgb(17, 0, 0)")
  for (const selector of [".summary", "small", ".hint", ".grid span"]) {
    await colour(selector, "rgb(34, 0, 0)")
  }
  await colour(".detail", "rgb(68, 0, 0)", "border-top-color")
  await colour("nav", "rgb(102, 0, 0)", "background-color")
  await colour("nav [aria-pressed=false]", "rgb(119, 0, 0)")
  await colour("nav [aria-pressed=true]", "rgb(153, 0, 0)", "background-color")
  await colour("nav [aria-pressed=true]", "rgb(170, 0, 0)")
  await colour("input", "rgb(102, 0, 0)", "background-color")
  await colour("input", "rgb(119, 0, 0)")
  await colour("input", "rgb(136, 0, 0)", "border-top-color")
  await map.locator("nav [aria-pressed=false]").first().hover()
  await colour("nav [aria-pressed=false]", "rgb(187, 0, 0)", "background-color")
  await map.getByLabel("Show a day").fill("2001-01-01")
  await map.getByLabel("Show a day").press("Enter")
  await colour(".date-error", "rgb(85, 0, 0)")
  await map.getByText("Show activity as a table").click()
  await colour("caption", "rgb(34, 0, 0)")
  await colour("tbody td", "rgb(68, 0, 0)", "border-bottom-color")
})

test("accent applies where nothing more specific does", async ({ page }) => {
  const map = await open(page)
  await set(map, { "--forge-accent": "#cc0000" })
  await expect(pressed(map)).toHaveCSS("background-color", "rgb(204, 0, 0)")
  await expectColour(page, map.locator('.scale [data-level="4"]'), "#cc0000")
})

test("colours days from the neutral, multiple and intensity properties", async ({ page }) => {
  const data = activity(["A", "B"], [0, 0])
  data.days.at(-1).counts = [4, 0]
  data.days.at(-2).counts = [2, 2]
  const map = await open(page, { ...data, colours: ["#ff0000", "#0000ff"] })
  const day = (i) => map.locator(".day").nth(i)
  await set(map, { "--forge-inactive": "#101010" })
  await expectColour(page, day(0), "#101010")
  await expectColour(page, map.locator('.scale [data-level="0"]'), "#101010")
  // Four contributions are level 2, mixed 55% with white until a base is chosen.
  await expectColour(page, day(69), "#ff7373")
  await set(map, { "--forge-intensity-base": "#000000" })
  await expectColour(page, day(69), "#8c0000")
  await expectColour(page, day(68), "#00474c")
  await expectColour(page, map.locator('.scale [data-level="2"]'), "#0c2320")
  await set(map, { "--forge-multiple": "#00ff00" })
  await expectColour(page, day(68), "#008c00")
  await expectColour(page, map.locator("footer .swatch").last(), "#00ff00")
  await map.evaluate((m) => m.style.removeProperty("--forge-intensity-base"))
  await expectColour(page, day(68), "#73ff73")
})

test("follows later changes, and returns to the defaults", async ({ page }) => {
  const map = await open(page, DATA, { diagonal: "" })
  const day = map.locator(".day").last()
  const before = await day.evaluate((d) => getComputedStyle(d).backgroundImage)
  await page.evaluate(() => document.body.style.setProperty("--forge-intensity-base", "#000000"))
  await expect.poll(() => day.evaluate((d) => getComputedStyle(d).backgroundImage)).not.toBe(before)
  await page.evaluate(() => document.body.removeAttribute("style"))
  await expect.poll(() => day.evaluate((d) => getComputedStyle(d).backgroundImage)).toBe(before)
})

test("themes two calendars on one page separately", async ({ page }) => {
  const map = await open(page)
  await page.evaluate(() => {
    const second = document.querySelector("forge-map").cloneNode()
    second.style.setProperty("--forge-control-active-background", "#990000")
    second.style.setProperty("--forge-inactive", "#000000")
    document.querySelector("main").append(second)
  })
  await expect(pressed(map.nth(1))).toHaveCSS("background-color", "rgb(153, 0, 0)")
  await expect(pressed(map.nth(0))).toHaveCSS("background-color", "rgb(22, 63, 56)")
})

test("never recolours an account", async ({ page }) => {
  const map = await open(page, { ...activity(["A"], [20]), colours: ["#ff0000"] })
  await set(map, {
    "--forge-accent": "#00ff00",
    "--forge-text": "#00ff00",
    "--forge-multiple": "#00ff00",
    "--forge-intensity-base": "#000000",
  })
  await expectColour(page, map.locator(".day").last(), "#ff0000")
  await expectColour(page, map.locator("footer .swatch"), "#ff0000")
})

test("shows a themed focus ring on controls and days", async ({ page }) => {
  const map = await open(page)
  await set(map, { "--forge-focus": "#cc0000" })
  await map.locator("nav button").first().focus()
  await page.keyboard.press("Tab")
  const ring = async (locator) => {
    await expect(locator).toBeFocused()
    await expect(locator).toHaveCSS("outline-style", "solid")
    await expect(locator).toHaveCSS("outline-color", "rgb(204, 0, 0)")
  }
  // Safari does not Tab to buttons, so move focus from the keyboard where it does not.
  await map.locator("nav button").nth(1).focus()
  await ring(map.locator("nav button").nth(1))
  await map.locator(".day").last().focus()
  await page.keyboard.press("ArrowUp")
  await ring(map.locator(".day").nth(68))
})

test("leaves forced colours to the system", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" })
  const data = activity(["A"], [0])
  data.days.at(-1).counts = [1]
  const map = await open(page, data)
  const day = map.locator(".day").first()
  const before = await painted(page, day)
  const button = await painted(page, pressed(map))
  await set(map, {
    "--forge-inactive": "#cc0000",
    "--forge-control-active-background": "#cc0000",
    "--forge-intensity-base": "#cc0000",
  })
  expect(await painted(page, day)).toEqual(before)
  expect(await painted(page, pressed(map))).toEqual(button)
})

for (const timezoneId of ["UTC", "Pacific/Kiritimati", "America/Los_Angeles"]) {
  test.describe(`in ${timezoneId}`, () => {
    test.use({ timezoneId })
    test("states the collection time in UTC", async ({ page }) => {
      const map = await open(page)
      await expect(map.locator("small")).toHaveText(
        "Updated 22 December 2026 at 11:04 UTC · Activity dates are in UTC",
      )
    })
  })
}

test("the themed example applies its tokens and passes an audit", async ({ page }) => {
  await page.goto("/themed.html")
  const map = page.locator("forge-map")
  await expect(map).toHaveAttribute("data-state", "ready")
  await expect(pressed(map)).toHaveCSS("background-color", "rgb(30, 42, 56)")
  await expect(map).toHaveCSS("background-color", "rgb(255, 255, 255)")
  await map.getByText("Show activity as a table").click()
  const { violations } = await new AxeBuilder({ page }).analyze()
  expect(violations.map((v) => v.id)).toEqual([])
  for (const width of [320, 1200]) {
    await page.setViewportSize({ width, height: 800 })
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
      width,
    )
  }
})

const many = (count) =>
  activity(
    Array.from({ length: count }, (_, i) => `Account ${i + 1}`),
    Array(count).fill(20),
  )
const boxes = (map) =>
  map.locator("nav button").evaluateAll((buttons) =>
    buttons.map((button) => {
      const { x, y, width } = button.getBoundingClientRect()
      return { x: Math.round(x), y: Math.round(y), width: Math.round(width) }
    }),
  )
const columns = (all) => new Set(all.map((box) => box.x)).size
const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

for (const [accounts, buttons] of [
  [2, 4],
  [3, 5],
  [12, 14],
]) {
  test(`arranges ${buttons} view buttons in two columns when narrow`, async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 })
    const map = await open(page, many(accounts))
    const all = await boxes(map)
    expect(all).toHaveLength(buttons)
    expect(columns(all)).toBe(2)
    expect(new Set(all.slice(0, buttons - (buttons % 2)).map((box) => box.width)).size).toBe(1)
    if (buttons % 2) expect(all.at(-1).width).toBeGreaterThan(all[0].width * 1.9)
    expect(await overflow(page)).toBeLessThanOrEqual(0)
  })
}

test("follows the component's width, not the window's", async ({ page }) => {
  await page.setViewportSize({ width: 1200, height: 800 })
  const map = await open(page)
  expect(new Set((await boxes(map)).map((box) => box.y)).size).toBe(1)
  await map.evaluate((m) => m.style.setProperty("width", "300px"))
  await expect.poll(async () => columns(await boxes(map))).toBe(2)
})

test("leaves two view buttons in a row", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 800 })
  const map = await open(page, many(1))
  expect(new Set((await boxes(map)).map((box) => box.y)).size).toBe(1)
})

/** Month names that are showing but not wholly inside the scroller. */
const cutMonths = (map) =>
  map.locator(".scroll").evaluate((scroll) => {
    const view = scroll.getBoundingClientRect()
    return [...scroll.querySelectorAll(".month")]
      .filter((month) => month.style.visibility !== "hidden")
      .filter((month) => {
        const { left } = month.getBoundingClientRect()
        const right = left + month.scrollWidth
        const partly = right > view.left && left < view.right
        return partly && (left < view.left || right > view.right)
      })
      .map((month) => month.textContent)
  })

const hint = (map) => map.getByText("Scroll sideways to see more weeks")
const YEAR = activity(["A", "B"], [1, 1], 365)

/** Whether a day is wholly inside the scroller and clear of any faded edge. */
const clear = (day) =>
  day.evaluate((cell) => {
    const scroll = cell.closest(".scroll")
    const view = scroll.getBoundingClientRect()
    const box = cell.getBoundingClientRect()
    const left = scroll.classList.contains("more-left") ? 27 : 0
    const right = scroll.classList.contains("more-right") ? 27 : 0
    return box.left >= view.left + left && box.right <= view.right - right
  })

test("shows that a narrow calendar scrolls, without cutting month names", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const map = await open(page, YEAR)
  const scroll = map.locator(".scroll")
  await expect(hint(map)).toBeVisible()
  await expect(scroll).toHaveClass("scroll more-left")
  expect(await cutMonths(map)).toEqual([])
  expect(await clear(map.locator(".day").last())).toBe(true)

  for (const [position, classes] of [
    [200, "scroll more-left more-right"],
    [0, "scroll more-right"],
  ]) {
    await scroll.evaluate((s, position) => s.scrollTo(position, 0), position)
    await expect(scroll).toHaveClass(classes)
    expect(await cutMonths(map)).toEqual([])
  }
  const { violations } = await new AxeBuilder({ page }).include("forge-map").analyze()
  expect(violations.map((v) => v.id)).toEqual([])
})

test("drops the signs of scrolling when the year fits", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const map = await open(page, YEAR)
  await expect(hint(map)).toBeVisible()
  await page.setViewportSize({ width: 1200, height: 800 })
  await expect(hint(map)).toBeHidden()
  await expect(map.locator(".scroll")).toHaveClass("scroll")
  await expect(map.locator(".month").first()).toBeVisible()
})

test("keeps days chosen by keyboard or date field clear of the fade", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 })
  const map = await open(page, YEAR)
  const days = map.locator(".day")
  await days.last().focus()
  for (let i = 0; i < 25; i++) await page.keyboard.press("ArrowLeft")
  await expect(days.nth(364 - 175)).toBeFocused()
  await expect.poll(() => clear(days.nth(364 - 175))).toBe(true)
  for (const [key, index] of [
    ["Home", 0],
    ["ArrowRight", 7],
    ["End", 364],
  ]) {
    await page.keyboard.press(key)
    await expect(days.nth(index)).toBeFocused()
    await expect.poll(() => clear(days.nth(index))).toBe(true)
  }
  await map.getByLabel("Show a day").fill(YEAR.days[120].date)
  await expect.poll(() => clear(days.nth(120))).toBe(true)
})

test("recolours accounts in every view and its keys", async ({ page }) => {
  const data = activity(["A", "B"], [0, 0])
  data.days.at(-1).counts = [20, 0]
  data.days.at(-2).counts = [0, 4]
  data.days.at(-3).counts = [2, 2]
  const map = await open(page, { ...data, colours: ["#ff0000", "#0000ff"] })
  const day = (fromEnd) => map.locator(".day").nth(70 - fromEnd)
  const keys = map.locator("footer .swatch")
  const view = (name) => map.locator("nav").getByRole("button", { name, exact: true }).click()
  await set(map, { "--forge-account-0": "#00ff00", "--forge-account-1": "#ff00ff" })

  await expectColour(page, day(1), "#00ff00")
  // Four contributions: 55% of the colour over white.
  await expectColour(page, day(2), "#ff73ff")
  await expectColour(page, keys.nth(0), "#00ff00")
  await expectColour(page, keys.nth(1), "#ff00ff")
  await expectColour(page, keys.nth(2), "#00818a")
  await expectColour(page, day(3), "#73b9be")

  await view("B")
  await expectColour(page, day(2), "#ff73ff")
  await expectColour(page, keys, "#ff00ff")

  await view("Diagonal")
  const gradient = () => day(1).evaluate((d) => getComputedStyle(d).backgroundImage)
  expect(await gradient()).toMatch(/0 1 0|0, 255, 0/)
  expect(await keys.nth(1).evaluate((k) => getComputedStyle(k).backgroundImage)).toContain(
    "255, 0, 255",
  )

  await view("A")
  await set(map, { "--forge-intensity-base": "#000000", "--forge-account-0": "#ffffff" })
  await expectColour(page, day(3), "#595959")
  await map.evaluate((m) => m.removeAttribute("style"))
  await expectColour(page, day(1), "#ff0000")
  await expectColour(page, keys, "#ff0000")
})

test("recolours any number of accounts, from anywhere above the component", async ({ page }) => {
  const data = many(12)
  data.days.at(-1).counts = Array.from({ length: 12 }, (_, i) => (i === 11 ? 20 : 0))
  const map = await open(page, data)
  await page.evaluate(() => document.body.style.setProperty("--forge-account-11", "#123456"))
  await expectColour(page, map.locator(".day").last(), "#123456")
  await expectColour(page, map.locator("footer .swatch").nth(11), "#123456")
  await expectColour(page, map.locator("footer .swatch").nth(0), "#128345")
})

test("ignores account colours in forced colours", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" })
  const map = await open(page)
  const day = map.locator(".day").last()
  const before = await painted(page, day)
  await set(map, { "--forge-account-0": "#cc0000", "--forge-account-1": "#cc0000" })
  expect(await painted(page, day)).toEqual(before)
})

/** Counts the component's observers, and which of them are watching something. */
async function countObservers(page) {
  await page.addInitScript(() => {
    const Real = window.ResizeObserver
    window.observers = { made: 0, watching: new Set() }
    window.ResizeObserver = class extends Real {
      constructor(callback) {
        super(callback)
        window.observers.made++
      }
      observe(target) {
        window.observers.watching.add(this)
        super.observe(target)
      }
      disconnect() {
        window.observers.watching.delete(this)
        super.disconnect()
      }
    }
  })
  return () =>
    page.evaluate(() => [window.observers.made, window.observers.watching.size].join(" "))
}

const resize = (page, width) => page.setViewportSize({ width, height: 800 })
const position = (map) => map.locator(".scroll").evaluate((s) => Math.round(s.scrollLeft))
const atEnd = (map) =>
  map.locator(".scroll").evaluate((s) => s.scrollWidth - s.clientWidth - s.scrollLeft < 2)
const scrollTo = async (map, left) => {
  await map.locator(".scroll").evaluate((s, left) => s.scrollTo(left, 0), left)
  // Scroll events arrive with the next frame.
  await expect(map.locator(".scroll")).toHaveClass(/more-left more-right/)
}
const frames = (page) =>
  page.evaluate(
    () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
  )

test("watches its size only while in the page, with one observer", async ({ page }) => {
  const count = await countObservers(page)
  await resize(page, 1200)
  const map = await open(page, YEAR)
  expect(await count()).toBe("1 1")
  await map.evaluate((m) => {
    window.removed = m
    m.remove()
  })
  expect(await count()).toBe("1 0")
  await page.evaluate(() => document.querySelector("main").append(window.removed))
  expect(await count()).toBe("1 1")
  await map.evaluate((m) => {
    const box = document.createElement("div")
    box.style.width = "320px"
    document.querySelector("main").append(box)
    box.append(m)
  })
  expect(await count()).toBe("1 1")
  // Still watching after the move: the narrower parent makes it scroll.
  await expect(hint(map)).toBeVisible()
  await expect.poll(() => atEnd(map)).toBe(true)
})

test("keeps its place when moved, or hidden and shown", async ({ page }) => {
  await resize(page, 375)
  const map = await open(page, YEAR)
  await scrollTo(map, 200)
  await map.evaluate((m) => {
    const box = document.createElement("div")
    document.querySelector("main").append(box)
    box.append(m)
  })
  await expect.poll(() => position(map)).toBe(200)
  await map.evaluate((m) => m.style.setProperty("display", "none"))
  await frames(page)
  await map.evaluate((m) => m.style.removeProperty("display"))
  await expect.poll(() => position(map)).toBe(200)
})

test("shows the latest weeks when a wide calendar becomes narrow", async ({ page }) => {
  await resize(page, 1200)
  const map = await open(page, YEAR)
  await resize(page, 375)
  await expect(hint(map)).toBeVisible()
  await expect.poll(() => atEnd(map)).toBe(true)
  expect(await cutMonths(map)).toEqual([])
})

for (const [how, choose] of [
  ["picked by date", (map) => map.getByLabel("Show a day").fill(YEAR.days[40].date)],
  [
    "reached by keyboard",
    async (map, page) => {
      await map.locator(".day").last().focus()
      await page.keyboard.press("Home")
      for (let i = 0; i < 40; i++) await page.keyboard.press("ArrowDown")
    },
  ],
]) {
  test(`keeps a day ${how} in view when a wide calendar becomes narrow`, async ({ page }) => {
    await resize(page, 1200)
    const map = await open(page, YEAR)
    await choose(map, page)
    await resize(page, 375)
    await expect.poll(() => clear(map.locator(".day").nth(40))).toBe(true)
    await expect(map.locator(".day").nth(40)).toHaveAttribute("tabindex", "0")
  })
}

test("leaves a manual scroll alone", async ({ page }) => {
  await resize(page, 375)
  const map = await open(page, YEAR)
  await scrollTo(map, 200)
  await resize(page, 360)
  await frames(page)
  expect(await position(map)).toBe(200)
  await map.locator("nav").getByRole("button", { name: "A", exact: true }).click()
  // A day already in view, clicked and pointed at.
  const day = map.locator(".day").nth(160)
  await day.scrollIntoViewIfNeeded()
  const before = await position(map)
  await day.hover()
  await day.click()
  await frames(page)
  expect(await position(map)).toBe(before)
  await scrollTo(map, 200)
  await resize(page, 420)
  await frames(page)
  expect(await position(map)).toBe(200)
})

test("stays at the latest weeks through further changes of width", async ({ page }) => {
  await resize(page, 375)
  const map = await open(page, YEAR)
  for (const width of [320, 500, 375]) {
    await resize(page, width)
    await expect.poll(() => atEnd(map)).toBe(true)
  }
})

test("gives a single account its own intensity scale", async ({ page }) => {
  const map = await open(page, { ...activity(["A", "B"], [1, 1]), colours: ["#ff0000", "#0000ff"] })
  const level = (n) => map.locator(`.scale [data-level="${n}"]`)
  const view = (name) => map.locator("nav").getByRole("button", { name, exact: true }).click()
  const neutral = () => expectColour(page, level(4), "#163f38")

  await neutral()
  await view("B")
  await expectColour(page, level(4), "#0000ff")
  await set(map, { "--forge-account-1": "#00ff00" })
  await expectColour(page, level(4), "#00ff00")
  // With a base chosen, a pale step is a solid mix of the account's colour: 35%.
  await set(map, { "--forge-intensity-base": "#000000" })
  await expectColour(page, level(1), "#005900")
  await view("Diagonal")
  await neutral()
  await view("A")
  await expectColour(page, level(4), "#ff0000")
  await view("Combined")
  await neutral()
})

test("keeps the system's colours in a single account's scale", async ({ page }) => {
  await page.emulateMedia({ forcedColors: "active" })
  const map = await open(page)
  const swatch = map.locator('.scale [data-level="4"]')
  const before = await painted(page, swatch)
  await map.locator("nav").getByRole("button", { name: "A", exact: true }).click()
  await set(map, { "--forge-account-0": "#cc0000" })
  expect(await painted(page, swatch)).toEqual(before)
})
