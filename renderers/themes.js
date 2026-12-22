// Colours for the SVG widgets. `palette` colours accounts that have no configured
// colour; `base` and `mixes` shade them by intensity (see shade() in the core).
import { LEVELS, MULTIPLE, NEUTRAL, PALETTE } from "../public/forge-map-core.js"

const lightMixes = LEVELS.map(({ mix }) => mix)
// Dark backgrounds need a higher first step for quiet days to stand out.
const darkMixes = [0, 45, 62, 80, 100]

/** A dark theme mixes towards its own inactive colour, so levels rise out of it. */
const dark = (colours) => ({ ...colours, base: colours.neutral, mixes: darkMixes })
const light = (colours) => ({ ...colours, base: "#ffffff", mixes: lightMixes })

export const THEMES = {
  forgemap: light({
    background: "#ffffff",
    border: "#dbe4dc",
    heading: "#183c36",
    text: "#183c36",
    muted: "#4c655e",
    neutral: NEUTRAL,
    multiple: MULTIPLE,
    scale: "#163f38",
    palette: PALETTE,
  }),
  light: light({
    background: "#ffffff",
    border: "#d0d7de",
    heading: "#1f2328",
    text: "#1f2328",
    muted: "#59636e",
    neutral: "#ebedf0",
    multiple: "#9a6700",
    scale: "#1f2328",
    palette: ["#1a7f37", "#0969da", "#8250df", "#cf222e", "#bf3989"],
  }),
  dark: dark({
    background: "#0d1117",
    border: "#30363d",
    heading: "#e6edf3",
    text: "#e6edf3",
    muted: "#9198a1",
    neutral: "#21262d",
    multiple: "#e3b341",
    scale: "#e6edf3",
    palette: ["#3fd068", "#58a6ff", "#bc8cff", "#ff7b72", "#ff7eb6"],
  }),
  // Background, heading, text and border follow github-readme-stats "radical".
  radical: dark({
    background: "#141321",
    border: "#e4e2e2",
    heading: "#fe428e",
    text: "#a9fef7",
    muted: "#a9fef7",
    neutral: "#2a2840",
    multiple: "#f8d847",
    scale: "#e4e2e2",
    palette: ["#fe428e", "#a9fef7", "#b18cff", "#5ee06a", "#ff9e64"],
  }),
  dracula: dark({
    background: "#282a36",
    border: "#6272a4",
    heading: "#ff79c6",
    text: "#f8f8f2",
    muted: "#bfc1d0",
    neutral: "#3b3e50",
    multiple: "#8be9fd",
    scale: "#f8f8f2",
    palette: ["#50fa7b", "#bd93f9", "#ff79c6", "#ffb86c", "#f1fa8c"],
  }),
  nord: dark({
    background: "#2e3440",
    border: "#4c566a",
    heading: "#88c0d0",
    text: "#eceff4",
    muted: "#d8dee9",
    neutral: "#3f4759",
    multiple: "#ebcb8b",
    scale: "#eceff4",
    palette: ["#b5d99a", "#81a8e0", "#c99bd0", "#e8926f", "#8fdcd6"],
  }),
  gruvbox: dark({
    background: "#282828",
    border: "#504945",
    heading: "#fabd2f",
    text: "#ebdbb2",
    muted: "#bdae93",
    neutral: "#3c3836",
    multiple: "#fe8019",
    scale: "#ebdbb2",
    palette: ["#b8bb26", "#83a5d8", "#d3869b", "#fb4934", "#fabd2f"],
  }),
  // Navy, gold, borders and corner radius follow the drmsite.com stylesheet. Its
  // gold is too pale on white for data, so it only decorates: a darker gold counts.
  drmsite: {
    ...light({
      background: "#ffffff",
      border: "#e2ddd4",
      heading: "#1e2a38",
      text: "#1e2a38",
      muted: "#5f6e7d",
      neutral: "#f0ede6",
      multiple: "#1f7068",
      scale: "#1e2a38",
      palette: ["#2b5c8a", "#96701f", "#7a3e6d", "#a3462c", "#4c6b2a"],
    }),
    // A stronger first step than the other light themes, against a warm inactive day.
    mixes: [0, 42, 62, 80, 100],
    radius: 8,
    rule: "#c8a96a",
  },
}
