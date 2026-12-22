import assert from "node:assert/strict"
import { mkdir, mkdtemp, readdir, readFile, rename, rm, symlink, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import test from "node:test"
import { sampleActivity } from "../../public/forge-map-core.js"
import { DEMO_TIME, PartialWriteError, render } from "../../render.js"

async function project(t, data = sampleActivity(false, DEMO_TIME)) {
  const folder = await mkdtemp(join(tmpdir(), "forgemap-render-"))
  t.after(() => rm(folder, { recursive: true, force: true }))
  const input = join(folder, "activity.json")
  const out = join(folder, "widgets")
  if (data !== null) await writeFile(input, typeof data === "string" ? data : JSON.stringify(data))
  return { folder, input, out, args: (...rest) => ["--input", input, "--out", out, ...rest] }
}
const names = async (folder) => (await readdir(folder)).sort()

test("writes one widget, named for what it shows", async (t) => {
  const { out, args } = await project(t)
  await render(args("--type", "diagonal", "--theme", "radical"))
  await render(args("--type", "individual", "--account", "Codeberg"))
  await render(args())
  assert.deepEqual(await names(out), [
    "combined-forgemap.svg",
    "diagonal-radical.svg",
    "individual-1-forgemap.svg",
  ])
})

test("--all draws every type and theme", async (t) => {
  const { out, args } = await project(t)
  const written = await render(args("--all"))
  assert.equal(written.length, 28) // Combined, two individuals and diagonal, in seven themes.
  assert.equal((await names(out)).length, 28)
  const radical = await render(args("--all", "--theme", "radical"))
  assert.equal(radical.length, 4)
})

test("passes options through to the renderer", async (t) => {
  const { folder, args } = await project(t)
  const output = join(folder, "mine.svg")
  await render(
    args(
      "--output",
      output,
      "--title",
      "Mine",
      "--no-border",
      "--radius",
      "0",
      "--colour",
      "GitHub=#010203",
    ),
  )
  const svg = await readFile(output, "utf8")
  assert.match(svg, />Mine</)
  assert.match(svg, /#010203/)
  assert.doesNotMatch(svg, /stroke=/)
})

test("is repeatable", async (t) => {
  const { out, args } = await project(t)
  await render(args())
  const first = await readFile(join(out, "combined-forgemap.svg"))
  await render(args())
  assert.deepEqual(await readFile(join(out, "combined-forgemap.svg")), first)
})

test("demonstration widgets need no data file", async (t) => {
  const { out } = await project(t, null)
  await render(["--demo", "--extra", "--out", out, "--type", "individual", "--account", "Work"])
  assert.deepEqual(await names(out), ["individual-2-forgemap.svg"])
})

test("never substitutes sample data for missing data", async (t) => {
  const { out, args } = await project(t, null)
  await assert.rejects(render(args()), /No activity data at .*npm run collect.*--demo/)
  await assert.rejects(readdir(out), { code: "ENOENT" })
})

for (const [name, data, extra, message] of [
  ["data that is not JSON", "{", [], /not valid/],
  ["data that is invalid", { days: [] }, [], /not valid/],
  ["an unknown theme", undefined, ["--theme", "nope"], /Unknown theme/],
  ["an empty radius", undefined, ["--radius", ""], /radius/],
  ["a bad colour argument", undefined, ["--colour", "#000000"], /--colour takes/],
  ["a bad colour among --all", undefined, ["--all", "--background", "red"], /background/],
  ["--all with an account", undefined, ["--all", "--account", "0"], /cannot be combined/],
  ["an unknown argument", undefined, ["--colur", "x"], /Unknown option/],
  ["--demo with --input", undefined, ["--demo"], /not both/],
  ["--extra without --demo", undefined, ["--extra"], /needs --demo/],
]) {
  test(`keeps previous widgets after ${name}`, async (t) => {
    const { out, input, args } = await project(t)
    await render(args())
    const path = join(out, "combined-forgemap.svg")
    const before = await readFile(path, "utf8")
    if (data !== undefined)
      await writeFile(input, typeof data === "string" ? data : JSON.stringify(data))
    await assert.rejects(render(args(...extra)), message)
    assert.equal(await readFile(path, "utf8"), before)
    assert.deepEqual(await names(out), ["combined-forgemap.svg"])
  })
}

test("a write that fails part way leaves earlier files and no temporary ones", async (t) => {
  const { folder, out, args } = await project(t)
  await render(args())
  const before = await readFile(join(out, "combined-forgemap.svg"), "utf8")
  // A file where a folder is needed makes writing fail.
  const blocked = join(folder, "blocked")
  await writeFile(blocked, "")
  await assert.rejects(render(args("--output", join(blocked, "x.svg"))))
  assert.equal(await readFile(join(out, "combined-forgemap.svg"), "utf8"), before)
  assert.deepEqual(await names(folder), ["activity.json", "blocked", "widgets"])
})

const BATCH = ["--all", "--type", "combined"]

/** Every file in the folder and what is in it. */
const snapshot = async (folder) =>
  Object.fromEntries(
    await Promise.all(
      (await names(folder)).map(async (name) => [
        name,
        await readFile(join(folder, name), "utf8").catch((error) => error.code),
      ]),
    ),
  )

/** A project with earlier widgets, one of them missing, and a file that is not ours. */
async function earlierBatch(t) {
  const made = await project(t)
  await render(made.args(...BATCH, "--title", "Old"))
  await rm(join(made.out, "combined-dark.svg"))
  await writeFile(join(made.out, "notes.txt"), "mine")
  return made
}

test("a destination that cannot be replaced stops the batch before any change", async (t) => {
  const { out, args } = await earlierBatch(t)
  await rm(join(out, "combined-light.svg"))
  await mkdir(join(out, "combined-light.svg"))
  const before = await snapshot(out)
  await assert.rejects(render(args(...BATCH)), /combined-light\.svg/)
  assert.deepEqual(await snapshot(out), before)
})

// Widgets are replaced in theme order: forgemap, light, dark, radical and so on.
for (const failAt of [1, 2, 4, 7]) {
  test(`restores every widget when replacement ${failAt} fails`, async (t) => {
    const { out, args } = await earlierBatch(t)
    const before = await snapshot(out)
    let moves = 0
    const failing = async (from, to) => {
      if (from.endsWith(".tmp") && ++moves === failAt) throw Error("disk says no")
      return rename(from, to)
    }
    await assert.rejects(render(args(...BATCH), { rename: failing }), /disk says no/)
    assert.deepEqual(await snapshot(out), before)
  })
}

test("refuses to replace a link, leaving it and its target alone", async (t) => {
  const { folder, out, args } = await earlierBatch(t)
  const target = join(folder, "elsewhere")
  await mkdir(target)
  await rm(join(out, "combined-light.svg"))
  // A junction needs no special permission on Windows.
  await symlink(target, join(out, "combined-light.svg"), "junction")
  const before = await snapshot(out)
  await assert.rejects(render(args(...BATCH)), /not an ordinary file/)
  assert.deepEqual(await snapshot(out), before)
})

test("keeps the backup and says what happened when restoring fails too", async (t) => {
  const { out, args } = await earlierBatch(t)
  const before = await snapshot(out)
  let moves = 0
  const failing = async (from, to) => {
    if (from.endsWith(".tmp") && ++moves === 4) throw Error("disk says no")
    // The first widget cannot be put back.
    if (from.endsWith(".bak") && to.endsWith("combined-forgemap.svg")) throw Error("still no")
    return rename(from, to)
  }
  const error = await render(args(...BATCH), { rename: failing }).then(assert.fail, (e) => e)
  assert.ok(error instanceof PartialWriteError)
  const after = await snapshot(out)
  const [backup, ...others] = Object.keys(after).filter((name) => /\.(bak|tmp)$/.test(name))
  assert.deepEqual(others, [])
  assert.match(backup, /^combined-forgemap\.svg\..+\.bak$/)
  assert.equal(after[backup], before["combined-forgemap.svg"])
  assert.ok(error.message.includes(join(out, backup)))
  assert.match(error.message, /disk says no[\s\S]*still no/)
  assert.notEqual(after["combined-forgemap.svg"], before["combined-forgemap.svg"])
  delete after[backup]
  after["combined-forgemap.svg"] = before["combined-forgemap.svg"]
  assert.deepEqual(after, before)
})

test("says so when a new file cannot be removed", async (t) => {
  const { out, args } = await project(t)
  // With nothing there before, rollback removes; a directory in its place cannot be.
  const failing = async (from, to) => {
    if (to.endsWith("combined-light.svg")) {
      const first = join(out, "combined-forgemap.svg")
      await rm(first)
      await mkdir(first)
      throw Error("disk says no")
    }
    return rename(from, to)
  }
  await assert.rejects(render(args(...BATCH), { rename: failing }), /could not be removed/)
  assert.deepEqual(await names(out), ["combined-forgemap.svg"])
})
