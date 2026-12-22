import assert from "node:assert/strict"
import test from "node:test"
import { resolveAccounts } from "../../config.js"
import { PALETTE } from "../../public/forge-map-core.js"

const resolve = (config) => resolveAccounts(config, ["github", "codeberg"])
const account = (username, extra) => ({ type: "github", username, ...extra })

test("shorthand, with different usernames", () => {
  assert.deepEqual(resolve({ github: "one", codeberg: "two" }), [
    {
      type: "github",
      username: "one",
      label: "GitHub",
      colour: PALETTE[0],
      colourSource: "default",
    },
    {
      type: "codeberg",
      username: "two",
      label: "Codeberg",
      colour: PALETTE[1],
      colourSource: "default",
    },
  ])
})

test("several accounts per provider keep their order, with default labels", () => {
  const accounts = resolve({ accounts: [account("b"), account("a")] })
  assert.deepEqual(
    accounts.map((a) => a.label),
    ["github / b", "github / a"],
  )
})

test("custom colours, and the palette repeating after five", () => {
  const list = Array.from({ length: 6 }, (_, i) => account(`user${i}`))
  list[1].colour = "#ABCDEF"
  assert.deepEqual(
    resolve({ accounts: list }).map((a) => a.colour),
    [PALETTE[0], "#ABCDEF", PALETTE[2], PALETTE[3], PALETTE[4], PALETTE[0]],
  )
})

for (const [name, config, message] of [
  ["no accounts", { accounts: [] }, /No accounts/],
  ["an empty object", {}, /No accounts/],
  ["a non-list", { accounts: "github" }, /No accounts/],
  ["an unknown provider", { accounts: [{ type: "gitlab", username: "a" }] }, /Unknown provider/],
  ["an inherited property name", { toString: "a" }, /Unknown provider/],
  ["a path as a username", { github: "../a" }, /Invalid username/],
  ["a missing username", { accounts: [{ type: "github" }] }, /Invalid username/],
  [
    "a repeated account",
    { accounts: [account("A"), account("a", { label: "x" })] },
    /Duplicate account/,
  ],
  [
    "repeated labels",
    { accounts: [account("a", { label: "Me" }), account("b", { label: "me " })] },
    /Duplicate label/,
  ],
  ["a numeric label", { accounts: [account("a", { label: 3 })] }, /label/],
  ["a short colour", { accounts: [account("a", { colour: "#fff" })] }, /Invalid colour/],
  ["a named colour", { accounts: [account("a", { colour: "green" })] }, /Invalid colour/],
  ["the American spelling", { accounts: [account("a", { color: "#000000" })] }, /colour/],
]) {
  test(`rejects ${name}`, () => assert.throws(() => resolve(config), message))
}

for (const [name, colour] of [
  ["an array holding a valid colour", ["#128345"]],
  ["an object that converts to a valid colour", { toString: () => "#128345" }],
  ["a String object", new String("#128345")],
  ["a number", 128345],
  ["a boolean", true],
  ["null", null],
]) {
  test(`rejects ${name} as a colour`, () => {
    assert.throws(() => resolve({ accounts: [account("a", { colour })] }), /Invalid colour/)
  })
}

test("records whether each colour was configured, even when it matches the default", () => {
  const accounts = resolve({ accounts: [account("a", { colour: PALETTE[0] }), account("b")] })
  assert.deepEqual(
    accounts.map((a) => a.colourSource),
    ["configured", "default"],
  )
})
