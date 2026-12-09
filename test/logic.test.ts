import { describe, expect, test } from "bun:test"
import {
  buildHintData,
  buildLeaderTable,
  DEFAULT_MAX_ITEMS,
  DEFAULT_SLOT,
  filterLeaderEntries,
  groupEntries,
  isVisible,
  parseOptions,
  UNKNOWN_GROUP,
} from "../src/logic.ts"

// Minimal mock of the public keymap surface (pending()/active()).
function mockKeymap(
  active: Array<{ key: string; title?: string; description?: string; group?: string; continues: boolean }>,
  pending: Array<{ key: string; token?: string }>,
) {
  return { active: () => active, pending: () => pending }
}

// Mock for buildLeaderTable (commands()/shortcuts()).
function mockCommands(
  commands: Array<{ id?: string; title?: string; description?: string; group?: string }>,
  shortcuts: Record<string, string[]>,
) {
  return { commands: () => commands, shortcuts: (id: string) => shortcuts[id] ?? [] }
}

describe("parseOptions", () => {
  test("uses defaults when no options given", () => {
    const o = parseOptions(undefined)
    expect(o.slot).toBe(DEFAULT_SLOT)
    expect(o.showDescription).toBe(true)
    expect(o.maxItems).toBe(DEFAULT_MAX_ITEMS)
    expect(o.onlyWhenLeader).toBe(true)
  })

  test("keeps valid slot", () => {
    expect(parseOptions({ slot: "sidebar.content" }).slot).toBe("sidebar.content")
    expect(parseOptions({ slot: "session.composer.top" }).slot).toBe("session.composer.top")
  })

  test("falls back to default for invalid slot", () => {
    expect(parseOptions({ slot: "nope" }).slot).toBe(DEFAULT_SLOT)
    expect(parseOptions({ slot: 123 }).slot).toBe(DEFAULT_SLOT)
  })

  test("clamps maxItems and honors booleans", () => {
    expect(parseOptions({ maxItems: 0 }).maxItems).toBe(1)
    expect(parseOptions({ maxItems: 9999 }).maxItems).toBe(100)
    expect(parseOptions({ maxItems: "abc" }).maxItems).toBe(DEFAULT_MAX_ITEMS)
    expect(parseOptions({ showDescription: false }).showDescription).toBe(false)
    expect(parseOptions({ onlyWhenLeader: false }).onlyWhenLeader).toBe(false)
  })

  test("toggleBind defaults to <leader>h and accepts a custom value", () => {
    expect(parseOptions({}).toggleBind).toBe("<leader>h")
    expect(parseOptions({ toggleBind: "ctrl+alt+k" }).toggleBind).toBe("ctrl+alt+k")
    expect(parseOptions({ toggleBind: "  " }).toggleBind).toBe("<leader>h")
  })

  test("locale defaults to both and accepts zh/en", () => {
    expect(parseOptions({}).locale).toBe("both")
    expect(parseOptions({ locale: "zh" }).locale).toBe("zh")
    expect(parseOptions({ locale: "en" }).locale).toBe("en")
    expect(parseOptions({ locale: "xx" }).locale).toBe("both")
  })

  test("localeBind defaults to <leader>L and accepts a custom value", () => {
    expect(parseOptions({}).localeBind).toBe("<leader>L")
    expect(parseOptions({ localeBind: "ctrl+alt+l" }).localeBind).toBe("ctrl+alt+l")
    expect(parseOptions({ localeBind: "  " }).localeBind).toBe("<leader>L")
  })
})

describe("localization", () => {
  test("buildHintData localizes titles/groups when locale=zh, passes unknown through", () => {
    const km = mockKeymap(
      [
        { key: "<leader>b", title: "Toggle sidebar", group: "Session", continues: false },
        { key: "<leader>1", title: "Switch to session in quick slot 1", group: "Session", continues: false },
        { key: "<leader>z", title: "Some Custom Thing", group: "Weird Group", continues: false },
      ],
      [{ key: "<leader>" }],
    )
    const byKey = Object.fromEntries(buildHintData(km, "zh").entries.map((e) => [e.key, e]))
    expect(byKey["<leader>b"]!.label).toBe("切换侧边栏")
    expect(byKey["<leader>b"]!.group).toBe("会话")
    expect(byKey["<leader>1"]!.label).toBe("切换到快捷槽 1 的会话")
    // unknown strings pass through unchanged
    expect(byKey["<leader>z"]!.label).toBe("Some Custom Thing")
    expect(byKey["<leader>z"]!.group).toBe("Weird Group")
  })

  test("locale=en leaves titles/groups untouched", () => {
    const km = mockKeymap(
      [{ key: "<leader>b", title: "Toggle sidebar", group: "Session", continues: false }],
      [{ key: "<leader>" }],
    )
    const data = buildHintData(km, "en")
    expect(data.entries[0]!.label).toBe("Toggle sidebar")
    expect(data.entries[0]!.english).toBe("Toggle sidebar")
    expect(data.entries[0]!.group).toBe("Session")
  })

  test("bilingual: zh label on top, english retained for the same line", () => {
    const km = mockKeymap(
      [{ key: "<leader>b", title: "Hide sidebar", group: "Session", continues: false }],
      [{ key: "<leader>" }],
    )
    const [entry] = buildHintData(km, "both").entries // explicit both
    expect(entry!.label).toBe("隐藏侧边栏") // Chinese
    expect(entry!.english).toBe("Hide sidebar") // English
    expect(entry!.group).toBe("会话")
    expect(entry!.groupEnglish).toBe("Session")
  })
})

describe("buildHintData", () => {
  test("maps active keys and builds labels/pending", () => {
    const km = mockKeymap(
      [
        { key: "<leader>b", title: "Toggle sidebar", group: "Navigation", continues: false },
        { key: "<leader>n", title: "New session", group: "Session", continues: false },
      ],
      [{ key: "<leader>", token: "leader" }],
    )
    const data = buildHintData(km, "en")
    expect(data.hasPending).toBe(true)
    expect(data.pending).toBe("<leader>")
    // Sorted by label: "New session" < "Toggle sidebar".
    expect(data.entries.map((e) => e.key)).toEqual(["<leader>n", "<leader>b"])
    const sidebar = data.entries.find((e) => e.key === "<leader>b")!
    expect(sidebar.label).toBe("Toggle sidebar")
    expect(sidebar.group).toBe("Navigation")
  })

  test("prefixes continuations with '+' and sorts them first", () => {
    const km = mockKeymap(
      [
        { key: "a", title: "Alpha", group: "G", continues: false },
        { key: "t", title: "Terminal", group: "G", continues: true },
      ],
      [{ key: "<leader>", token: "leader" }],
    )
    const data = buildHintData(km, "en")
    expect(data.entries[0]!.key).toBe("t")
    expect(data.entries[0]!.label).toBe("+Terminal")
    expect(data.entries[0]!.continues).toBe(true)
  })

  test("uses description then key as label fallback, and UNKNOWN_GROUP for missing group", () => {
    const km = mockKeymap(
      [
        { key: "x", description: "Do X", continues: false },
        { key: "y", continues: false },
      ],
      [{ key: "p", token: undefined }],
    )
    const data = buildHintData(km, "en")
    const byKey = Object.fromEntries(data.entries.map((e) => [e.key, e]))
    expect(byKey["x"]!.label).toBe("Do X")
    expect(byKey["y"]!.label).toBe("y")
    expect(byKey["x"]!.group).toBe(UNKNOWN_GROUP)
    expect(data.pending).toBe("p")
  })

  test("joins multiple pending parts and reports no pending when empty", () => {
    const km = mockKeymap([], [])
    const data = buildHintData(km, "en")
    expect(data.hasPending).toBe(false)
    expect(data.pending).toBe("")
    expect(data.entries.length).toBe(0)
  })
})

describe("groupEntries", () => {
  test("groups and sorts by label, preserving entry order", () => {
    const groups = groupEntries([
      { key: "b", label: "B", group: "Zeta", continues: false },
      { key: "a", label: "A", group: "Alpha", continues: false },
      { key: "c", label: "C", group: "Zeta", continues: false },
    ])
    expect(groups.map((g) => g.label)).toEqual(["Alpha", "Zeta"])
    expect(groups[1]!.entries.map((e) => e.key)).toEqual(["b", "c"])
  })
})

describe("buildLeaderTable (leader-only filter)", () => {
  test("keeps only commands whose binding contains <leader>, filters out ctrl/escape", () => {
    const km = mockCommands(
      [
        { id: "session.sidebar.toggle", title: "Toggle sidebar", group: "Navigation" },
        { id: "session.new", title: "New session", group: "Session" },
        { id: "command.palette.show", title: "Commands", group: "System" },
        { id: "prompt.paste", title: "Paste", group: "Input" },
        { id: "app.exit", title: "Exit" },
      ],
      {
        "session.sidebar.toggle": ["<leader>b"],
        "session.new": ["<leader>n"],
        "command.palette.show": ["ctrl+p"],
        "prompt.paste": ["ctrl+v"],
        "app.exit": ["ctrl+c", "ctrl+d", "<leader>q"],
      },
    )
    const entries = buildLeaderTable(km, "en")
    const keys = entries.map((e) => e.key).sort()
    expect(keys).toEqual(["<leader>b", "<leader>n", "<leader>q"])
    expect(entries.some((e) => e.key === "ctrl+p")).toBe(false)
    expect(entries.some((e) => e.key === "ctrl+v")).toBe(false)
    const exit = entries.find((e) => e.key === "<leader>q")!
    expect(exit.label).toBe("Exit")
  })

  test("localizes titles/groups in zh and passes unknown through", () => {
    const km = mockCommands(
      [
        { id: "session.sidebar.toggle", title: "Toggle sidebar", group: "Session" },
        { id: "custom.thing", title: "Some Custom Thing", group: "Weird Group" },
      ],
      { "session.sidebar.toggle": ["<leader>b"], "custom.thing": ["<leader>z"] },
    )
    const byKey = Object.fromEntries(buildLeaderTable(km).map((e) => [e.key, e]))
    expect(byKey["<leader>b"]!.label).toBe("切换侧边栏")
    expect(byKey["<leader>b"]!.group).toBe("会话")
    expect(byKey["<leader>z"]!.label).toBe("Some Custom Thing")
    expect(byKey["<leader>z"]!.group).toBe("Weird Group")
  })

  test("dedupes by key, ignores commands without id", () => {
    const km = mockCommands(
      [
        { id: "a", title: "Alpha", group: "Zeta" },
        { id: "b", title: "Beta", group: "Zeta" },
        { title: "NoId", group: "Alpha" },
      ],
      { a: ["<leader>z"], b: ["<leader>z"] },
    )
    const entries = buildLeaderTable(km, "en")
    const z = entries.filter((e) => e.key === "<leader>z")
    expect(z.length).toBe(1)
    expect(z[0]!.label).toBe("Alpha") // first wins
  })
})

describe("filterLeaderEntries", () => {
  test("keeps only entries whose key contains <leader>", () => {
    const entries = [
      { key: "ctrl+p", label: "Commands", group: "System", continues: false },
      { key: "<leader>b", label: "Toggle sidebar", group: "Session", continues: false },
      { key: "escape", label: "Interrupt", group: "Session", continues: false },
      { key: "<leader>n", label: "New session", group: "Session", continues: false },
    ]
    const filtered = filterLeaderEntries(entries)
    expect(filtered.map((e) => e.key)).toEqual(["<leader>b", "<leader>n"])
  })
})

describe("isVisible (onlyWhenLeader toggle semantics)", () => {
  const withEntriesNoPending = buildHintData(mockKeymap([{ key: "b", title: "B", continues: false }], []))
  const withEntriesPending = buildHintData(
    mockKeymap([{ key: "b", title: "B", continues: false }], [{ key: "<leader>" }]),
  )

  test("onlyWhenLeader=true: hidden without pending, shown with pending", () => {
    expect(isVisible(withEntriesNoPending, { onlyWhenLeader: true })).toBe(false)
    expect(isVisible(withEntriesPending, { onlyWhenLeader: true })).toBe(true)
  })

  test("onlyWhenLeader=false: shown whenever there are reachable commands", () => {
    expect(isVisible(withEntriesNoPending, { onlyWhenLeader: false })).toBe(true)
    expect(isVisible(withEntriesPending, { onlyWhenLeader: false })).toBe(true)
  })

  test("hidden when there are no entries regardless of flag", () => {
    const empty = buildHintData(mockKeymap([], [{ key: "<leader>" }]))
    expect(isVisible(empty, { onlyWhenLeader: true })).toBe(false)
    expect(isVisible(empty, { onlyWhenLeader: false })).toBe(false)
  })
})
