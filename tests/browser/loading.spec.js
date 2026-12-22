import { activity, expect, mount, serveData, test } from "./fixtures.js"

const headline = (map) => map.locator("strong")

test("loads src and shows the account totals", async ({ page }) => {
  await serveData(page, "a", activity())
  const map = await mount(page, { src: "/a.json" })
  await expect(headline(map)).toHaveText("840 contributions")
  await expect(map.locator(".totals li")).toHaveText(["One: 140", "Two: 210", "Three: 490"])
  await expect(map).toHaveAttribute("data-state", "ready")
})

for (const [state, body, message] of [
  ["invalid", "<html>", "The activity data is not valid."],
  ["invalid", { days: [] }, "The activity data is not valid."],
  ["empty", activity(["One"], [0]), "No contributions in this period."],
]) {
  test(`shows the ${state} state for ${JSON.stringify(body).slice(0, 20)}`, async ({ page }) => {
    await serveData(page, "a", body)
    const map = await mount(page, { src: "/a.json" })
    await expect(map.getByRole("status")).toHaveText(message)
    await expect(map).toHaveAttribute("data-state", state)
  })
}

test("shows loading, then unavailable without internal details", async ({ page }) => {
  let release
  const held = new Promise((resolve) => {
    release = resolve
  })
  await page.route("**/a.json", async (route) => {
    await held
    await route.fulfill({ status: 500, body: "secret stack trace" })
  })
  const map = await mount(page, { src: "/a.json" })
  await expect(map.getByRole("status")).toHaveText("Loading activity…")
  release()
  await expect(map.getByRole("status")).toHaveText("Activity unavailable.")
})

test("a change of src loads the new data", async ({ page }) => {
  await serveData(page, "a", activity(["One"], [1]))
  await serveData(page, "b", activity(["Other"], [2]))
  const map = await mount(page, { src: "/a.json" })
  await expect(headline(map)).toHaveText("70 contributions")
  await map.evaluate((m) => m.setAttribute("src", "/b.json"))
  await expect(headline(map)).toHaveText("140 contributions")
  await expect(map.locator("nav button")).toHaveText(["Combined", "Other"])
})

test("demo and extra can be switched after connection", async ({ page }) => {
  await serveData(page, "a", activity(["One"], [1]))
  const map = await mount(page, { src: "/a.json" })
  await expect(headline(map)).toHaveText("70 contributions")
  await map.evaluate((m) => m.setAttribute("demo", ""))
  await expect(map.locator("small")).toContainText("Sample data")
  await map.evaluate((m) => m.setAttribute("extra", ""))
  await expect(map.locator(".totals li")).toHaveCount(3)
  await map.evaluate((m) => m.removeAttribute("demo"))
  await expect(headline(map)).toHaveText("70 contributions")
})

test("presentation changes make no further request", async ({ page }) => {
  const requests = await serveData(page, "a", activity())
  const map = await mount(page, { src: "/a.json" })
  await expect(headline(map)).toHaveText("840 contributions")
  await map.evaluate((m) => {
    m.setAttribute("diagonal", "")
    m.setAttribute("extra", "")
    m.setAttribute("src", "/a.json")
    m.remove()
    document.querySelector("main").append(m)
  })
  await expect(headline(map)).toHaveText("350 contributions")
  await map.evaluate((m) => m.removeAttribute("diagonal"))
  await expect(headline(map)).toHaveText("840 contributions")
  expect(requests.count).toBe(1)
})

test("a slow, older response cannot replace a newer one", async ({ page }) => {
  let release
  const held = new Promise((resolve) => {
    release = resolve
  })
  await page.route("**/slow.json", async (route) => {
    await held
    await route.fulfill({ json: activity(["Old"], [1]) }).catch(() => {})
  })
  await serveData(page, "fast", activity(["New"], [2]))
  const map = await mount(page, { src: "/slow.json" })
  await expect(map).toHaveAttribute("data-state", "loading")
  await map.evaluate((m) => m.setAttribute("src", "/fast.json"))
  await expect(headline(map)).toHaveText("140 contributions")
  release()
  await page.waitForTimeout(200)
  await expect(headline(map)).toHaveText("140 contributions")
})

test("a response that ignores the abort is still discarded", async ({ page }) => {
  await page.goto("/blank")
  await page.evaluate(
    async (data) => {
      const pending = {}
      window.answer = (name) => pending[name](new Response(JSON.stringify(data[name])))
      window.fetch = (url) => new Promise((resolve) => (pending[url] = resolve))
      await customElements.whenDefined("forge-map")
      const map = document.createElement("forge-map")
      map.setAttribute("src", "old")
      document.querySelector("main").append(map)
      await new Promise((resolve) => setTimeout(resolve))
      map.setAttribute("src", "new")
      await new Promise((resolve) => setTimeout(resolve))
      window.answer("new")
      window.answer("old")
    },
    { old: activity(["Old"], [1]), new: activity(["New"], [2]) },
  )
  const map = page.locator("forge-map")
  await expect(headline(map)).toHaveText("140 contributions")
  await expect(map.locator("nav button")).toHaveText(["Combined", "New"])
})

test("removal aborts the request and reconnection retries it", async ({ page }) => {
  let requests = 0
  await page.route("**/a.json", async (route) => {
    if (++requests === 1) return // Never answered.
    await route.fulfill({ json: activity(["One"], [1]) })
  })
  const failed = page.waitForEvent("requestfailed")
  const map = await mount(page, { src: "/a.json" })
  await expect(map).toHaveAttribute("data-state", "loading")
  const handle = await map.elementHandle()
  await handle.evaluate((m) => m.remove())
  await failed
  await handle.evaluate((m) => document.querySelector("main").append(m))
  await expect(headline(map)).toHaveText("70 contributions")
  expect(requests).toBe(2)
})
