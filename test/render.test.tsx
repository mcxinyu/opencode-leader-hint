/** @jsxImportSource @opentui/solid */
import { describe, expect, test } from "bun:test"
import { testRender } from "@opentui/solid"
import { createSignal } from "solid-js"
import { parseOptions } from "../src/logic.ts"
import { LeaderHint } from "../src/tui.tsx"

type ActiveItem = { key: string; title?: string; description?: string; group?: string; continues: boolean }
type PendingItem = { key: string; token?: string }
type CmdItem = { id?: string; title?: string; description?: string; group?: string }

function fakeContext() {
  const [active, setActive] = createSignal<ActiveItem[]>([])
  const [pending, setPending] = createSignal<PendingItem[]>([])
  const [commands, setCommands] = createSignal<CmdItem[]>([])
  const [shortcuts, setShortcuts] = createSignal<Record<string, string[]>>({})
  const ctx = {
    keymap: {
      active,
      pending,
      commands: () => commands(),
      shortcuts: (id: string) => shortcuts()[id] ?? [],
    },
    theme: {
      text: "#e6e6e6",
      textMuted: "#8a8a8a",
      warning: "#ffd75f",
      primary: "#5f87ff",
      backgroundMenu: "#1c1c1c",
      borderSubtle: "#5f5f5f",
    },
  }
  return { ctx: ctx as any, setActive, setPending, setCommands, setShortcuts }
}

async function render(optionsRaw: Record<string, any> = {}, onlyWhenLeaderOverride?: boolean) {
  const fake = fakeContext()
  const options = parseOptions({ locale: "en", ...optionsRaw })
  const onlyWhenLeader = onlyWhenLeaderOverride ?? options.onlyWhenLeader
  const app = await testRender(
    () => (
      <box width={80} height={24}>
        <LeaderHint ctx={fake.ctx} options={options} onlyWhenLeader={onlyWhenLeader} locale={options.locale} />
      </box>
    ),
    { width: 80, height: 24 },
  )
  return { ...fake, options, app }
}

describe("LeaderHint onlyWhenLeader = true (default)", () => {
  test("renders nothing before a leader prefix is pending", async () => {
    const { app } = await render()
    try {
      await app.renderOnce()
      expect(app.captureCharFrame()).not.toContain("shortcuts")
    } finally {
      app.renderer.destroy()
    }
  })

  test("shows pending prefix, grouped entries and titles while leader is held", async () => {
    const { app, setActive, setPending } = await render()
    try {
      setPending([{ key: "<leader>", token: "leader" }])
      setActive([
        { key: "<leader>b", title: "Toggle sidebar", group: "Navigation", continues: false },
        { key: "<leader>n", title: "New session", group: "Session", continues: false },
      ])
      await app.renderOnce()
      const frame = app.captureCharFrame()
      expect(frame).toContain("<leader>")
      expect(frame).toContain("<leader>b")
      expect(frame).toContain("Toggle sidebar")
      expect(frame).toContain("Navigation")
      expect(frame).toContain("shortcuts")
    } finally {
      app.renderer.destroy()
    }
  })

  test("narrows to deeper prefix reachable keys only", async () => {
    const { app, setActive, setPending } = await render()
    try {
      setPending([{ key: "<leader>" }, { key: "t" }])
      setActive([{ key: "<leader>t 1", title: "Terminal 1", group: "Terminal", continues: false }])
      await app.renderOnce()
      const frame = app.captureCharFrame()
      expect(frame).toContain("Terminal 1")
      expect(frame).not.toContain("Toggle sidebar")
    } finally {
      app.renderer.destroy()
    }
  })

  test("hides panel again when the sequence ends", async () => {
    const { app, setActive, setPending } = await render()
    try {
      setPending([{ key: "<leader>" }])
      setActive([{ key: "<leader>b", title: "Toggle sidebar", group: "Navigation", continues: false }])
      await app.renderOnce()
      expect(app.captureCharFrame()).toContain("Toggle sidebar")

      setPending([])
      setActive([])
      await app.renderOnce()
      expect(app.captureCharFrame()).not.toContain("Toggle sidebar")
      expect(app.captureCharFrame()).not.toContain("shortcuts")
    } finally {
      app.renderer.destroy()
    }
  })
})

describe("LeaderHint onlyWhenLeader = false (toggled to persistent)", () => {
  test("shows leader-only table with no pending prefix, plus an always-on badge", async () => {
    const { app, setCommands, setShortcuts } = await render({ onlyWhenLeader: false })
    try {
      setCommands([
        { id: "session.sidebar.toggle", title: "Toggle sidebar", group: "Navigation" },
        { id: "command.palette.show", title: "Commands", group: "System" },
      ])
      setShortcuts({ "session.sidebar.toggle": ["<leader>b"], "command.palette.show": ["ctrl+p"] })
      await app.renderOnce()
      const frame = app.captureCharFrame()
      expect(frame).toContain("<leader>b")
      expect(frame).toContain("Toggle sidebar")
      expect(frame).toContain("always-on")
      // non-leader shortcut filtered out
      expect(frame).not.toContain("ctrl+p")
      expect(frame).not.toContain("Commands")
    } finally {
      app.renderer.destroy()
    }
  })

  test("still shows leader sub-keys while a prefix is held (falls back to live when table empty)", async () => {
    const { app, setActive, setPending } = await render({ onlyWhenLeader: false })
    try {
      // no commands() -> table empty -> fallback to filtering live entries
      setPending([{ key: "<leader>" }])
      setActive([
        { key: "<leader>n", title: "New session", group: "Session", continues: false },
        { key: "ctrl+p", title: "Commands", group: "System", continues: false },
      ])
      await app.renderOnce()
      const frame = app.captureCharFrame()
      expect(frame).toContain("New session")
      expect(frame).not.toContain("Commands")
    } finally {
      app.renderer.destroy()
    }
  })

  test("hidden when there are no leader commands", async () => {
    const { app, setCommands, setShortcuts } = await render({ onlyWhenLeader: false })
    try {
      setCommands([{ id: "command.palette.show", title: "Commands", group: "System" }])
      setShortcuts({ "command.palette.show": ["ctrl+p"] })
      await app.renderOnce()
      expect(app.captureCharFrame()).not.toContain("shortcuts")
    } finally {
      app.renderer.destroy()
    }
  })
})

describe("LeaderHint display options", () => {
  test("respects showDescription=false", async () => {
    const { app, setActive, setPending } = await render({ showDescription: false })
    try {
      setPending([{ key: "<leader>" }])
      setActive([
        { key: "<leader>b", title: "Toggle sidebar", description: "SECRET_DESC", group: "Navigation", continues: false },
      ])
      await app.renderOnce()
      const frame = app.captureCharFrame()
      expect(frame).toContain("Toggle sidebar")
      expect(frame).not.toContain("SECRET_DESC")
    } finally {
      app.renderer.destroy()
    }
  })
})

describe("LeaderHint locale rendering", () => {
  test("locale=both shows Chinese and English on the same line", async () => {
    const { app, setActive, setPending } = await render({ locale: "both" })
    try {
      setPending([{ key: "<leader>" }])
      setActive([{ key: "<leader>b", title: "Hide sidebar", group: "Session", continues: false }])
      await app.renderOnce()
      const frame = app.captureCharFrame()
      // Both languages present; header shows the 双语 label.
      expect(frame).toContain("隐藏侧边栏")
      expect(frame).toContain("Hide sidebar")
      expect(frame).toContain("双语")
    } finally {
      app.renderer.destroy()
    }
  })

  test("locale=zh hides English", async () => {
    const { app, setActive, setPending } = await render({ locale: "zh" })
    try {
      setPending([{ key: "<leader>" }])
      setActive([{ key: "<leader>b", title: "Hide sidebar", group: "Session", continues: false }])
      await app.renderOnce()
      const frame = app.captureCharFrame()
      expect(frame).toContain("隐藏侧边栏")
      expect(frame).not.toContain("Hide sidebar")
    } finally {
      app.renderer.destroy()
    }
  })
})
