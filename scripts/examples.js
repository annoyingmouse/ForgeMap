// Regenerates the widgets shown in the README, from sample data: npm run examples
import { fileURLToPath } from "node:url"
import { render } from "../render.js"

export const EXAMPLES = [
  ["diagonal", "radical"],
  ["combined", "forgemap"],
  ["combined", "light"],
  ["individual", "dark", "--account", "0"],
]

const out = fileURLToPath(new URL("../docs/widgets", import.meta.url))
for (const [type, theme, ...rest] of EXAMPLES) {
  await render(["--demo", "--out", out, "--type", type, "--theme", theme, ...rest])
}
