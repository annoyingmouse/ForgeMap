// Regenerates the widgets shown in the README, from sample data: npm run examples
import { fileURLToPath } from "node:url"
import { render } from "../render.js"
import { CARD_TYPES } from "../renderers/options.js"

export const EXAMPLES = [
  ["diagonal", "radical"],
  ["diagonal", "drmsite"],
  ["stats", "drmsite"],
  ["combined", "forgemap"],
  ["combined", "light"],
  ["individual", "dark", "--account", "0"],
  ...CARD_TYPES.map((type) => [type, "radical"]),
]

const out = fileURLToPath(new URL("../docs/widgets", import.meta.url))
for (const [type, theme, ...rest] of EXAMPLES) {
  await render(["--demo", "--out", out, "--type", type, "--theme", theme, ...rest])
}
