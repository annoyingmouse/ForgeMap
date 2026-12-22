import { activity, expect, mount, serveData, test } from "./fixtures.js"

async function threeAccounts(page, attributes = {}) {
  await serveData(page, "a", activity())
  const map = await mount(page, { src: "/a.json", ...attributes })
  await expect(map).toHaveAttribute("data-state", "ready")
  return map
}
const tab = (map, name) => map.locator("nav").getByRole("button", { name, exact: true })

test("totals are correct in every mode", async ({ page }) => {
  const map = await threeAccounts(page)
  for (const [name, total] of [
    ["Combined", "840"],
    ["One", "140"],
    ["Two", "210"],
    ["Three", "490"],
    ["Diagonal", "350"],
  ]) {
    await tab(map, name).click()
    await expect(map.locator("strong")).toHaveText(`${total} contributions`)
    await expect(tab(map, name)).toHaveAttribute("aria-pressed", "true")
    await expect(map.locator('nav [aria-pressed="true"]')).toHaveCount(1)
  }
})

test("choosing the other side's account swaps the pair", async ({ page }) => {
  const map = await threeAccounts(page, { diagonal: "" })
  const left = map.getByLabel("Upper left")
  const right = map.getByLabel("Lower right")
  await right.selectOption({ label: "Three" })
  await expect(map.locator("strong")).toHaveText("630 contributions")
  await left.selectOption({ label: "Three" })
  await expect(left).toHaveValue("2")
  await expect(right).toHaveValue("0")
  await expect(map.locator("footer")).toContainText("Upper left · ThreeLower right · One")
})

test("two accounts need no selectors; one account has no diagonal", async ({ page }) => {
  await serveData(page, "two", activity(["A", "B"], [1, 1]))
  await serveData(page, "one", activity(["A"], [1]))
  const map = await mount(page, { src: "/two.json", diagonal: "" })
  await expect(tab(map, "Diagonal")).toHaveAttribute("aria-pressed", "true")
  await expect(map.locator("aside")).toBeHidden()
  await map.evaluate((m) => m.setAttribute("src", "/one.json"))
  await expect(map.locator("nav button")).toHaveText(["Combined", "A"])
  await expect(tab(map, "Combined")).toHaveAttribute("aria-pressed", "true")
})

test("each triangle is shaded on its own, split from bottom left to top right", async ({
  page,
}) => {
  await serveData(page, "a", activity(["A", "B"], [20, 0]))
  const map = await mount(page, { src: "/a.json", diagonal: "" })
  const day = map.locator(".day").last()
  await expect(day).toHaveAttribute("data-upper", "4")
  await expect(day).toHaveAttribute("data-lower", "0")
  await expect(day).toHaveCSS("background-image", /^linear-gradient\(to right bottom/)

  // Read the painted pixels: the neutral half must carry no trace of the other colour.
  const png = (await day.screenshot()).toString("base64")
  const pixels = await page.evaluate(async (png) => {
    const image = new Image()
    image.src = `data:image/png;base64,${png}`
    await image.decode()
    const { width: w, height: h } = image
    const context = Object.assign(document.createElement("canvas"), {
      width: w,
      height: h,
    }).getContext("2d")
    context.drawImage(image, 0, 0)
    const at = (x, y) => Array.from(context.getImageData(x, y, 1, 1).data.slice(0, 3))
    const middle = Math.floor(w / 2)
    return {
      upperLeft: at(2, 2),
      right: at(w - 2, middle),
      bottom: at(middle + 1, h - 2),
    }
  }, png)
  expect(pixels.upperLeft).toEqual([18, 131, 69])
  expect(pixels.right).toEqual([231, 237, 234])
  expect(pixels.bottom).toEqual([231, 237, 234])
})

test("custom colours reach the squares", async ({ page }) => {
  await serveData(page, "a", { ...activity(["A"], [20]), colours: ["#ff0000"] })
  const map = await mount(page, { src: "/a.json" })
  await expect(map.locator(".day").last()).toHaveCSS("background-color", "rgb(255, 0, 0)")
})

test("arrow keys, Home and End move one roving tab stop", async ({ page }) => {
  const map = await threeAccounts(page)
  const days = map.locator(".day")
  await days.last().focus()
  for (const [key, index] of [
    ["ArrowLeft", 62],
    ["ArrowUp", 61],
    ["ArrowDown", 62],
    ["ArrowRight", 69],
    ["ArrowRight", 69],
    ["Home", 0],
    ["ArrowUp", 0],
    ["End", 69],
  ]) {
    await page.keyboard.press(key)
    await expect(days.nth(index)).toBeFocused()
    await expect(days.nth(index)).toHaveAttribute("tabindex", "0")
    await expect(map.locator('.day[tabindex="0"]')).toHaveCount(1)
  }
  await expect(days.last()).toHaveAccessibleName(
    "Tuesday, 22 December 2026 · One 2 · Two 3 · Three 7 · Total 12",
  )
})

test("redraws keep focus and the chosen day", async ({ page }) => {
  const map = await threeAccounts(page)
  await map.locator(".day").nth(10).focus()
  await map.evaluate((m) => m.setAttribute("diagonal", ""))
  await expect(map.locator(".day").nth(10)).toBeFocused()
  await tab(map, "Two").focus()
  await page.keyboard.press("Enter")
  await expect(tab(map, "Two")).toBeFocused()
  await expect(map.locator('.day[tabindex="0"]')).toHaveAttribute("data-date", "2026-10-24")
  await serveData(page, "b", activity(["X", "Y"], [1, 1]))
  await map.evaluate((m) => m.setAttribute("src", "/b.json"))
  await expect(map.locator("nav button")).toHaveCount(4)
  await expect(map.locator(".totals li")).toHaveText(["X: 70", "Y: 70"])
  await expect(tab(map, "Y")).toBeFocused()
})

test("a day can be chosen with the date field", async ({ page }) => {
  const map = await threeAccounts(page)
  await map.getByLabel("Show a day").fill("2026-11-01")
  await expect(map.locator(".detail")).toContainText("Sunday, 1 November 2026")
  await expect(map.locator('.day[tabindex="0"]')).toHaveAttribute("data-date", "2026-11-01")
})

test("the table follows the selected accounts", async ({ page }) => {
  const map = await threeAccounts(page)
  await expect(map.locator("tr")).toHaveCount(0)
  await map.getByText("Show activity as a table").click()
  await expect(map.locator("tbody tr")).toHaveCount(70)
  await expect(map.locator("thead th")).toHaveText(["Date", "One", "Two", "Three", "Total"])
  await tab(map, "Two").click()
  await expect(map.locator("thead th")).toHaveText(["Date", "Two", "Total"])
  await expect(map.locator("tbody tr").first()).toHaveText("22 Dec 202633")
})

test("the demonstration page adds and removes the third account", async ({ page }) => {
  await page.goto("/")
  const map = page.locator("forge-map")
  await expect(map.locator(".totals li")).toHaveCount(2)
  const element = await map.elementHandle()
  await page.getByLabel("Try a third sample account").check()
  await expect(map.locator(".totals li")).toHaveCount(3)
  await page.getByLabel("Try a third sample account").uncheck()
  await expect(map.locator(".totals li")).toHaveCount(2)
  expect(await element.evaluate((e) => e.isConnected)).toBe(true)
})
