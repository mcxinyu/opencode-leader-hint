/** @jsxImportSource @opentui/solid */
import { RGBA, TextAttributes } from "@opentui/core"
import { Plugin, usePlugin } from "@opencode/plugin/tui"
import type { Context } from "@opencode/plugin/tui/context"
import { For, Show, createEffect, createMemo, createSignal, onCleanup, onMount, untrack } from "solid-js"
import { buildHintData, buildLeaderTable, filterLeaderEntries, groupEntries, isVisible, parseOptions, type KeyEntry, type Options, type SlotPath } from "./logic.ts"
import { cycleLocale, localeLabel, type Locale } from "./localize.ts"
import { ensureAnnotatedConfig, updatePluginOptions } from "./annotate.ts"

type Color = RGBA | string

// -------------------------------------------------------------------
// Theme helpers
// -------------------------------------------------------------------

// Palette fallbacks used only when a semantic token is unavailable. Separate
// sets so the panel stays legible under both light and dark themes.
const FALLBACK_DARK = {
  text: "#e6e6e6",
  muted: "#8a8a8a",
  key: "#ffd75f",
  accent: "#5f87ff",
  panel: "#1c1c1c",
  border: "#5f5f5f",
}
const FALLBACK_LIGHT = {
  text: "#1f2328",
  muted: "#5c6370",
  key: "#9a6700",
  accent: "#0a66c2",
  panel: "#f3f4f6",
  border: "#c9ced6",
}

function themeColor(ctx: Context, name: string, fallback: string): Color {
  const value = (ctx.theme as unknown as Record<string, unknown>)?.[name]
  if (typeof value === "string") return value
  if (value instanceof RGBA) return value
  return fallback
}

// -------------------------------------------------------------------
// Panel component
// -------------------------------------------------------------------

function LeaderHint(props: { ctx: Context; options: Options; onlyWhenLeader: boolean; locale: Locale; tableEntries: () => KeyEntry[] }) {
  const look = createMemo(() => {
    // ctx.theme already resolves semantic tokens for the active light/dark mode;
    // we only pick a matching fallback palette for any missing token.
    const fb = props.ctx.themeMode === "light" ? FALLBACK_LIGHT : FALLBACK_DARK
    return {
      text: themeColor(props.ctx, "text", fb.text),
      muted: themeColor(props.ctx, "textMuted", fb.muted),
      key: themeColor(props.ctx, "warning", fb.key),
      accent: themeColor(props.ctx, "primary", fb.accent),
      panel: themeColor(props.ctx, "backgroundMenu", fb.panel),
      border: themeColor(props.ctx, "borderSubtle", fb.border),
    }
  })

  const showEnglish = createMemo(() => props.locale === "both")

  // ONE snapshot memo returning the SAME reference while visible content is
  // unchanged, so the <For>/<Show> tree is not rebuilt on every keymap tick
  // (which would flood the host with DOM effects). Live mode reads the cheap
  // active()/pending(); persistent mode reads the precomputed table only.
  const snap = createMemo(
    () => {
      const maxItems = props.options.maxItems
      const showDesc = props.options.showDescription
      if (props.onlyWhenLeader) {
        const data = buildHintData(props.ctx.keymap, props.locale)
        const entries = data.entries.slice(0, maxItems)
        const groups = groupEntries(entries)
        const visible = isVisible(data, { onlyWhenLeader: true }) && entries.length > 0
        const signature = JSON.stringify([
          "live",
          data.pending,
          showDesc,
          entries.map((e) => [e.key, e.label, e.english, e.continues, showDesc ? e.description : ""]),
          groups.map((g) => [g.label, g.english]),
        ])
        return { signature, visible, entries, groups, pending: data.pending, total: data.entries.length }
      }
      // persistent: read the precomputed table (does NOT track keymap signals)
      const all = props.tableEntries()
      const entries = all.slice(0, maxItems)
      const groups = groupEntries(entries)
      const signature = JSON.stringify([
        "table",
        showDesc,
        entries.map((e) => [e.key, e.label, e.english, e.continues, showDesc ? e.description : ""]),
        groups.map((g) => [g.label, g.english]),
      ])
      return { signature, visible: entries.length > 0, entries, groups, pending: "", total: all.length }
    },
    undefined,
    { equals: (a, b) => a.signature === b.signature },
  )

  const groups = () => snap().groups
  const visible = () => snap().visible
  const total = () => snap().total
  const headerLabel = () => snap().pending || "<leader>"
  const scrollHeight = () => {
    const e = snap().entries
    const g = snap().groups
    const desc = props.options.showDescription ? e.filter((x) => x.description).length : 0
    return Math.min(e.length + g.length + desc, props.options.maxItems)
  }
  const countText = () => (props.locale === "en" ? `${total()} shortcuts` : `${total()} 个快捷键`)
  const pinnedText = () =>
    props.locale === "en" ? `always-on (${props.options.toggleBind} to close)` : `常驻（${props.options.toggleBind} 关闭）`

  return (
    <Show when={visible()}>
      <box
        flexDirection="column"
        flexShrink={0}
        width="100%"
        paddingLeft={1}
        paddingRight={1}
        border={["top"]}
        borderColor={look().border}
        backgroundColor={look().panel}
      >
        <box flexDirection="column" flexShrink={0}>
          <text wrapMode="word">
            <span style={{ fg: look().key, attributes: TextAttributes.BOLD }}>{headerLabel()}</span>
            <span style={{ fg: look().muted }}>{`  · ${countText()} · ${localeLabel(props.locale)}`}</span>
            <Show when={!props.onlyWhenLeader}>
              <span style={{ fg: look().accent }}>{`  · ${pinnedText()}`}</span>
            </Show>
          </text>
        </box>
        <scrollbox height={scrollHeight()} flexShrink={0}>
          <For each={groups()}>
            {(group) => (
              <box flexDirection="column" flexShrink={0}>
                <text wrapMode="none" attributes={TextAttributes.BOLD}>
                  <span style={{ fg: look().text }}>{group.label}</span>
                  <Show when={showEnglish() && group.english && group.english !== group.label}>
                    <span style={{ fg: look().muted }}>{`  ${group.english}`}</span>
                  </Show>
                </text>
                <For each={group.entries}>
                  {(entry) => (
                    <box flexDirection="column" paddingLeft={1} flexShrink={0}>
                      {/* One line: key + 中文 + (英文 same line when locale=both) */}
                      <text wrapMode="word">
                        <span style={{ fg: entry.continues ? look().accent : look().key }}>{entry.key}</span>
                        <span style={{ fg: look().text }}>{`  ${entry.label}`}</span>
                        <Show when={showEnglish() && entry.english && entry.english !== entry.label}>
                          <span style={{ fg: look().muted }}>{`  ${entry.english}`}</span>
                        </Show>
                      </text>
                      <Show when={props.options.showDescription && entry.description}>
                        <text fg={look().muted} wrapMode="word" paddingLeft={2}>
                          {entry.description}
                        </text>
                      </Show>
                    </box>
                  )}
                </For>
              </box>
            )}
          </For>
        </scrollbox>
      </box>
    </Show>
  )
}

// Tracks whether a slot contribution is actually mounted so a fallback slot
// can take over when the primary (e.g. sidebar) slot is unavailable/hidden.
function TrackMount(props: { onMount: () => void; onCleanup: () => void; children?: any }) {
  onMount(() => props.onMount())
  onCleanup(() => props.onCleanup())
  return <>{props.children}</>
}

// Keeps literal slot paths type-safe for the public slot() claim union.
function makeClaim(path: SlotPath, render: () => any) {
  switch (path) {
    case "sidebar.content":
      return { append: "sidebar.content" as const, render }
    case "session.composer.top":
      return { append: "session.composer.top" as const, render }
    case "sidebar.footer":
      return { append: "sidebar.footer" as const, render }
    case "prompt.footer":
    default:
      return { append: "prompt.footer" as const, render }
  }
}

// -------------------------------------------------------------------
// Plugin definition
// -------------------------------------------------------------------

const TOGGLE_ID = "leader-hint.toggle"
const LOCALE_ID = "leader-hint.locale"

export default Plugin.define({
  id: "opencode-leader-hint",
  setup(context: Context) {
    const options = parseOptions(context.options)

    // Auto-annotate: if this plugin has no options in cli.json, write documented
    // defaults (with *Notes). Fire-and-forget, fully guarded — never blocks render.
    if (options.autoAnnotate) {
      void ensureAnnotatedConfig("opencode-leader-hint")
    }

    // Runtime state (initialized from options) that the keybinds flip.
    const [onlyWhenLeader, setOnlyWhenLeader] = createSignal(options.onlyWhenLeader)
    const [locale, setLocale] = createSignal<Locale>(options.locale)
    const [primaryMounted, setPrimaryMounted] = createSignal(false)
    // Leader cheat sheet is built off the reactive hot-path (see refreshTable):
    // reading shortcuts() for every command on each keypress would exceed the
    // host's watch limit and flood it. We build it once, then only on
    // mount / locale change / entering persistent mode.
    const [leaderTable, setLeaderTable] = createSignal<KeyEntry[]>([])
    const releases: Array<() => void> = []

    const refreshTable = () => {
      const loc = locale()
      const table = untrack(() => buildLeaderTable(context.keymap, loc))
      setLeaderTable(table)
    }

    // Build the table on mount and whenever the language changes (labels differ).
    createEffect(() => {
      locale()
      refreshTable()
    })

    // Register both keybinds: toggle onlyWhenLeader, and cycle display language.
    try {
      context.keymap.layer(() => ({
        mode: "global",
        priority: 900,
        commands: [
          {
            id: TOGGLE_ID,
            title: "Toggle Leader hint (leader-only / always-on)",
            group: "Leader Hint",
            bind: options.toggleBind,
            palette: true,
            run: () => {
              setOnlyWhenLeader((prev) => {
                const next = !prev
                // Refresh the cheat sheet when switching into persistent mode.
                if (!next) refreshTable()
                if (options.persistOptions) void updatePluginOptions("opencode-leader-hint", { onlyWhenLeader: next })
                return next
              })
            },
          },
          {
            id: LOCALE_ID,
            title: "Cycle language (bilingual / Chinese / English)",
            group: "Leader Hint",
            bind: options.localeBind,
            palette: true,
            run: () => {
              setLocale((prev) => {
                const next = cycleLocale(prev)
                if (options.persistOptions) void updatePluginOptions("opencode-leader-hint", { locale: next })
                return next
              })
            },
          },
        ],
        bindings: [TOGGLE_ID, LOCALE_ID],
      }))
    } catch {
      // keymap layer registration is best-effort; the slot still renders.
    }

    const renderPanel = () => (
      <LeaderHint
        ctx={context}
        options={options}
        onlyWhenLeader={onlyWhenLeader()}
        locale={locale()}
        tableEntries={leaderTable}
      />
    )

    if (options.slot === "prompt.footer") {
      releases.push(context.ui.slot(makeClaim("prompt.footer", renderPanel) as any))
    } else {
      releases.push(
        context.ui.slot(
          makeClaim(options.slot, () => (
            <TrackMount onMount={() => setPrimaryMounted(true)} onCleanup={() => setPrimaryMounted(false)}>
              {renderPanel()}
            </TrackMount>
          )) as any,
        ),
      )
      releases.push(
        context.ui.slot(
          makeClaim("prompt.footer", () => (
            <Show when={!primaryMounted()}>{renderPanel()}</Show>
          )) as any,
        ),
      )
    }

    return () => {
      for (const release of releases) {
        try {
          release?.()
        } catch {
          // ignore cleanup errors
        }
      }
    }
  },
})

// Re-exported for consumers who prefer context injection inside custom sub-components.
export { usePlugin }
// Exported for headless render tests.
export { LeaderHint }
