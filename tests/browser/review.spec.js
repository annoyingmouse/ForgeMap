// Regressions for the findings of the 0.3.0 independent review.
import { activity, expect, mount, serveData, test } from "./fixtures.js"

async function open(page, data = activity()) {
  await serveData(page, "a", data)
  const map = await mount(page, { src: "/a.json" })
  await expect(map).toHaveAttribute("data-state", /ready|empty/)
  return map
}

test("leaving the calendar restores the chosen day's description", async ({ page }) => {
  const map = await open(page)
  const detail = map.locator(".detail")
  await map.locator(".day").nth(10).click()
  const chosen = await detail.textContent()
  await map.locator(".day").nth(40).hover()
  await expect(detail).not.toHaveText(chosen)
  await page.mouse.move(0, 0)
  await expect(detail).toHaveText(chosen)
  await expect(map.getByLabel("Show a day")).toHaveValue("2026-10-24")
  await expect(map.locator('.day[tabindex="0"]')).toHaveAttribute("data-date", "2026-10-24")
})

test("only the demonstration is called sample data", async ({ page }) => {
  const map = await open(page) // Valid external data with no generatedAt.
  await expect(map.locator("small")).toHaveText("Dates in UTC")
  await map.evaluate((m) => m.setAttribute("demo", ""))
  await expect(map.locator("small")).toHaveText("Sample data · No accounts connected")
  await map.evaluate((m) => m.removeAttribute("demo"))
  await expect(map.locator("small")).toHaveText("Dates in UTC")
  await serveData(page, "b", { ...activity(), generatedAt: "2026-12-22T04:17:00Z" })
  await map.evaluate((m) => m.setAttribute("src", "/b.json"))
  await expect(map.locator("small")).toHaveText(
    "Updated 22 December 2026 at 04:17 UTC · Activity dates are in UTC",
  )
})

test("the format hint appears only when the date field is a text box", async ({ page }) => {
  const map = await open(page)
  const field = map.getByLabel("Show a day")
  const native = (await field.evaluate((f) => f.type)) === "date"
  await expect(map.getByText("Format: YYYY-MM-DD")).toBeVisible({ visible: !native })
})

/** Makes the field behave as it does in a browser without a date picker. */
async function asTextBox(map) {
  await map.getByLabel("Show a day").evaluate((field) => {
    field.type = "text"
  })
  await map.locator("nav").getByRole("button", { name: "Combined" }).click()
}

test("a text-box date field explains its format and accepts partial typing", async ({ page }) => {
  const map = await open(page)
  await asTextBox(map)
  const field = map.getByLabel("Show a day")
  const error = map.locator(".date-error")
  await expect(map.getByText("Format: YYYY-MM-DD")).toBeVisible()
  await expect(field).toHaveAccessibleDescription("Format: YYYY-MM-DD")

  await field.fill("")
  await field.pressSequentially("2026-11-0")
  await expect(error).toHaveText("")
  await expect(field).not.toHaveAttribute("aria-invalid", "true")
  await field.pressSequentially("1")
  await expect(map.locator(".detail")).toContainText("1 November 2026")
  await expect(error).toHaveText("")
})

for (const textBox of [false, true]) {
  const kind = textBox ? "text box" : "native field"
  test(`explains a date outside the calendar: ${kind}`, async ({ page }) => {
    const map = await open(page)
    if (textBox) await asTextBox(map)
    const field = map.getByLabel("Show a day")
    const error = map.locator(".date-error")
    const detail = await map.locator(".detail").textContent()

    await field.fill("2030-01-01")
    await field.press("Enter")
    await expect(error).toHaveText("Choose a date from 14 October 2026 to 22 December 2026.")
    await expect(field).toHaveAttribute("aria-invalid", "true")
    await expect(field).toHaveAccessibleDescription(/Choose a date from/)
    await expect(map.locator(".detail")).toHaveText(detail)

    await field.fill("2026-11-01")
    await expect(error).toHaveText("")
    await expect(field).not.toHaveAttribute("aria-invalid", "true")
  })
}

for (const entry of ["tomorrow", "2026-02-30", "2026-1"]) {
  test(`explains "${entry}" once the reader leaves the field`, async ({ page }) => {
    const map = await open(page)
    await asTextBox(map)
    const field = map.getByLabel("Show a day")
    await field.fill(entry)
    await expect(map.locator(".date-error")).toHaveText("")
    await field.blur()
    await expect(map.locator(".date-error")).toHaveText("Enter a date as YYYY-MM-DD.")
    // Choosing a day any other way clears the message.
    await map.locator(".day").nth(3).click()
    await expect(map.locator(".date-error")).toHaveText("")
    await expect(field).toHaveValue("2026-10-17")
  })
}

// The page fixture fails a test on any uncaught error.
test("leaving the field or calendar after a failed reload does not throw", async ({ page }) => {
  const map = await open(page)
  await serveData(page, "broken", "not json")
  await map.locator(".day").nth(5).hover()
  await map.getByLabel("Show a day").focus()
  await map.evaluate((m) => m.setAttribute("src", "/broken.json"))
  await expect(map).toHaveAttribute("data-state", "invalid")
  await map.evaluate((m) => {
    m.shadowRoot.querySelector(".grid").dispatchEvent(new MouseEvent("mouseleave"))
    m.shadowRoot.querySelector("input").dispatchEvent(new FocusEvent("blur"))
  })
})

test("typing into the date field raises no complaint before it is finished", async ({ page }) => {
  const map = await open(page)
  const field = map.getByLabel("Show a day")
  await field.focus()
  for (const digit of "11012026") {
    await page.keyboard.press(digit)
    await expect(map.locator(".date-error")).toHaveText("")
  }
})
