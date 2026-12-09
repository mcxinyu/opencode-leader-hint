// Pure, dependency-free logic for the leader-hint plugin.
// Kept separate from the TUI/JSX layer so it can be unit-tested without a renderer.

import type { Context } from "@opencode/plugin/tui/context"
import { localizeGroup, localizeTitle, type Locale } from "./localize.ts"

export type SlotPath = "prompt.footer" | "sidebar.content" | "session.composer.top" | "sidebar.footer"

export type Options = {
  slot: SlotPath
  showDescription: boolean
  maxItems: number
  /**
   * When true, the panel only shows while a leader prefix is pending
   * (`pending()` non-empty). When false, it shows whenever there are reachable
   * commands (`active()` non-empty). The toggle keybind flips this at runtime.
   */
  onlyWhenLeader: boolean
  /** Keybind that toggles `onlyWhenLeader`. "none" disables the default bind. */
  toggleBind: string
  /** Display language: both (中英双语) | zh (仅中文) | en (仅英文). */
  locale: Locale
  /** Keybind that cycles the display language at runtime. "none" disables it. */
  localeBind: string
  /** When true, write documented default options to cli.json if this plugin has none. */
  autoAnnotate: boolean
  /** When true, persist runtime toggles (onlyWhenLeader/locale) back to cli.json. */
  persistOptions: boolean
}

export type KeyEntry = {
  /** Formatted next-key stroke(s), e.g. "<leader>b" or "b". */
  key: string
  /** Primary (top-line) label: Chinese when available, else English. */
  label: string
  /** English label (bottom line, small/muted). */
  english: string
  /** Optional longer description. */
  description?: string
  /** Primary group heading (Chinese when available, else English). */
  group: string
  /** English group heading (small/muted, beside the primary group). */
  groupEnglish: string
  /** True when this key only extends the pending sequence (a sub-prefix). */
  continues: boolean
}

export type Group = {
  label: string
  english: string
  entries: KeyEntry[]
}

export type HintData = {
  entries: KeyEntry[]
  pending: string
  hasPending: boolean
}

export const SLOT_PATHS: readonly SlotPath[] = [
  "prompt.footer",
  "sidebar.content",
  "session.composer.top",
  "sidebar.footer",
]
export const DEFAULT_SLOT: SlotPath = "session.composer.top"
export const DEFAULT_MAX_ITEMS = 16
export const DEFAULT_TOGGLE_BIND = "<leader>h"
export const DEFAULT_LOCALE_BIND = "<leader>L"
export const UNKNOWN_GROUP = "其他"

/** Parse raw plugin options, falling back to defaults for missing/invalid values. */
export function parseOptions(raw: Readonly<Record<string, any>> | undefined): Options {
  const options = raw ?? {}

  const slotCandidate = typeof options.slot === "string" ? options.slot.trim() : ""
  const slot = (SLOT_PATHS as readonly string[]).includes(slotCandidate)
    ? (slotCandidate as SlotPath)
    : DEFAULT_SLOT

  const rawMax = Number(options.maxItems)
  const maxItems = Number.isFinite(rawMax) ? Math.min(100, Math.max(1, Math.floor(rawMax))) : DEFAULT_MAX_ITEMS

  const toggleBind =
    typeof options.toggleBind === "string" && options.toggleBind.trim() ? options.toggleBind.trim() : DEFAULT_TOGGLE_BIND

  const localeBind =
    typeof options.localeBind === "string" && options.localeBind.trim() ? options.localeBind.trim() : DEFAULT_LOCALE_BIND

  const locale: Locale =
    options.locale === "zh" || options.locale === "en" || options.locale === "both" ? options.locale : "both"

  return {
    slot,
    showDescription: options.showDescription !== false,
    maxItems,
    onlyWhenLeader: options.onlyWhenLeader !== false,
    toggleBind,
    locale,
    localeBind,
    autoAnnotate: options.autoAnnotate !== false,
    persistOptions: options.persistOptions !== false,
  }
}

/**
 * Turn the reactive keymap state into render-ready hint data.
 * Accepts the public keymap surface (`pending()`/`active()`) so it is trivial to
 * mock in tests and mirrors the documented `@opencode/plugin/tui` shapes.
 */
export function buildHintData(
  keymap: Pick<Context["keymap"], "pending" | "active">,
  locale: Locale = "both",
): HintData {
  const active = keymap.active()
  const pending = keymap.pending()

  // Primary label is Chinese when available (both/zh), else English (en).
  const primaryTitle = (en: string) => (locale === "en" ? en : localizeTitle(en) || en)
  const primaryGroup = (en: string) => (locale === "en" ? en : localizeGroup(en) || en)

  const entries: KeyEntry[] = active.map((item) => {
    const enTitle = item.title?.trim() || item.description?.trim() || item.key
    const rawGroup = item.group?.trim() || ""
    return {
      key: item.key,
      label: (item.continues ? "+" : "") + primaryTitle(enTitle),
      english: enTitle,
      description: item.description?.trim() || undefined,
      group: primaryGroup(rawGroup) || UNKNOWN_GROUP,
      groupEnglish: rawGroup,
      continues: item.continues,
    }
  })

  // Deterministic order: continuations (sub-prefixes) first, then by label/key.
  entries.sort(
    (a, b) => Number(b.continues) - Number(a.continues) || a.label.localeCompare(b.label) || a.key.localeCompare(b.key),
  )

  const pendingText = pending
    .map((part) => part.key)
    .filter(Boolean)
    .join(" ")

  return { entries, pending: pendingText, hasPending: pending.length > 0 }
}

/** Group entries by their `group` label, preserving entry order, groups sorted by label. */
export function groupEntries(entries: KeyEntry[]): Group[] {
  const map = new Map<string, KeyEntry[]>()
  for (const entry of entries) {
    const list = map.get(entry.group)
    if (list) list.push(entry)
    else map.set(entry.group, [entry])
  }
  return [...map.entries()]
    .map(([label, items]) => ({ label, english: items[0]?.groupEnglish ?? "", entries: items }))
    .sort((a, b) => a.label.localeCompare(b.label))
}

/** Whether the hint panel should be shown for the current state. */
export function isVisible(data: HintData, options: Pick<Options, "onlyWhenLeader">): boolean {
  return options.onlyWhenLeader ? data.hasPending && data.entries.length > 0 : data.entries.length > 0
}

const LEADER_TOKEN = "<leader>"

function isLeaderKey(key: string): boolean {
  return key.toLowerCase().includes(LEADER_TOKEN)
}

/**
 * Build a leader-only reference table: every command whose formatted binding
 * contains `<leader>`, so the full combo (`<leader>b`) is shown even when no
 * prefix is pending. This filters OUT all non-leader shortcuts (ctrl+p, escape,
 * shift+tab, …) that appear at the root of `active()`. Used for persistent mode.
 */
export function buildLeaderTable(
  keymap: Pick<Context["keymap"], "commands" | "shortcuts">,
  locale: Locale = "both",
): KeyEntry[] {
  let commands: readonly { id?: string; title?: string; description?: string; group?: string }[] = []
  try {
    commands = keymap.commands()
  } catch {
    return []
  }

  const primaryTitle = (en: string) => (locale === "en" ? en : localizeTitle(en) || en)
  const primaryGroup = (en: string) => (locale === "en" ? en : localizeGroup(en) || en)

  const seen = new Set<string>()
  const entries: KeyEntry[] = []

  for (const cmd of commands) {
    if (!cmd.id) continue
    let shortcuts: readonly string[] = []
    try {
      shortcuts = keymap.shortcuts(cmd.id)
    } catch {
      continue
    }
    const leader = shortcuts.find((s) => typeof s === "string" && isLeaderKey(s))
    if (!leader) continue
    const key = leader.trim()
    if (!key || seen.has(key)) continue
    seen.add(key)
    const enTitle = cmd.title?.trim() || cmd.description?.trim() || cmd.id
    const rawGroup = cmd.group?.trim() || ""
    entries.push({
      key,
      label: primaryTitle(enTitle),
      english: enTitle,
      description: cmd.description?.trim() || undefined,
      group: primaryGroup(rawGroup) || UNKNOWN_GROUP,
      groupEnglish: rawGroup,
      continues: false,
    })
  }

  entries.sort(
    (a, b) => a.group.localeCompare(b.group) || a.label.localeCompare(b.label) || a.key.localeCompare(b.key),
  )
  return entries
}

/** Filter hint entries down to leader-only keys (fallback when the table is unavailable). */
export function filterLeaderEntries(entries: KeyEntry[]): KeyEntry[] {
  return entries.filter((entry) => isLeaderKey(entry.key))
}
