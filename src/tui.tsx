/** @jsxImportSource @opentui/solid */
import { RGBA, TextAttributes } from "@opentui/core"
import { Plugin, usePlugin } from "@opencode/plugin/tui"
import type { Context } from "@opencode/plugin/tui/context"
import { For, Show, createMemo, createSignal, onCleanup, onMount } from "solid-js"
import { buildHintData, buildLeaderTable, filterLeaderEntries, groupEntries, isVisible, parseOptions, type Options, type SlotPath } from "./logic.ts"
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

function LeaderHint(props: { ctx: Context; options: Options; onlyWhenLeader: boolean; locale: Locale }) {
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

  // Data source depends on the mode:
  //   - onlyWhenLeader = true  (live):  next reachable keys while a leader prefix is held.
  //   - onlyWhenLeader = false (persistent): leader-only cheat sheet (filters out
  //     non-leader shortcuts like ctrl+p / escape). Falls back to filtering the
  //     live entries if the command table is unavailable.
  const data = createMemo(() => buildHintData(props.ctx.keymap, props.locale))
  const tableEntries = createMemo(() => buildLeaderTable(props.ctx.keymap, props.locale))
  const allEntries = createMemo(() => {
    if (props.onlyWhenLeader) return data().entries
    const table = tableEntries()
    return table.length > 0 ? table : filterLeaderEntries(data().entries)
  })
  const entries = createMemo(() => allEntries().slice(0, props.options.maxItems))
  const groups = createMemo(() => groupEntries(entries()))
  const visible = createMemo(() => {
    if (props.onlyWhenLeader) return isVisible(data(), { onlyWhenLeader: true }) && entries().length > 0
    return entries().length > 0
  })
  const descLines = createMemo(() => (props.options.showDescription ? entries().filter((e) => e.description).length : 0))
  const scrollHeight = createMemo(() =>
    Math.min(entries().length + groups().length + descLines(), props.options.maxItems),
  )
  const headerLabel = createMemo(() => data().pending || "<leader>")
  const countText = createMemo(() =>
    props.locale === "en" ? `${allEntries().length} shortcuts` : `${allEntries().length} 个快捷键`,
  )
  const pinnedText = createMemo(() =>
    props.locale === "en"
      ? `always-on (${props.options.toggleBind} to close)`
      : `常驻（${props.options.toggleBind} 关闭）`,
  )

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
  id: "leader-hint",
  setup(context: Context) {
    const options = parseOptions(context.options)

    // Auto-annotate: if this plugin has no options in cli.json, write documented
    // defaults (with *Notes). Fire-and-forget, fully guarded — never blocks render.
    if (options.autoAnnotate) {
      void ensureAnnotatedConfig("leader-hint")
    }

    // Runtime state (initialized from options) that the keybinds flip.
    const [onlyWhenLeader, setOnlyWhenLeader] = createSignal(options.onlyWhenLeader)
    const [locale, setLocale] = createSignal<Locale>(options.locale)
    const [primaryMounted, setPrimaryMounted] = createSignal(false)
    const releases: Array<() => void> = []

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
              const next = !onlyWhenLeader()
              setOnlyWhenLeader(next)
              if (options.persistOptions) void updatePluginOptions("leader-hint", { onlyWhenLeader: next })
            },
          },
          {
            id: LOCALE_ID,
            title: "Cycle language (bilingual / Chinese / English)",
            group: "Leader Hint",
            bind: options.localeBind,
            palette: true,
            run: () => {
              const next = cycleLocale(locale())
              setLocale(next)
              if (options.persistOptions) void updatePluginOptions("leader-hint", { locale: next })
            },
          },
        ],
        bindings: [TOGGLE_ID, LOCALE_ID],
      }))
    } catch {
      // keymap layer registration is best-effort; the slot still renders.
    }

    const renderPanel = () => (
      <LeaderHint ctx={context} options={options} onlyWhenLeader={onlyWhenLeader()} locale={locale()} />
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
