// Auto-annotation + persistence of this plugin's options in
// ~/.config/opencode/cli.json.
//
// - ensureAnnotatedConfig: if the plugin has no `options`, write a documented
//   default block (with *Notes fields acting as inline docs, since JSON has no
//   comments).
// - updatePluginOptions: write specific option values back (e.g. onlyWhenLeader
//   / locale toggled via keybinds) so a plugin reload keeps the new state.
//
// Both are idempotent and fully guarded: any failure is a silent no-op so the
// TUI is never affected.

/**
 * Documented default options written when a plugin has no `options` yet.
 * `*Notes` keys are plain documentation (the plugin ignores unknown keys).
 */
export const OPTIONS_DOC: Readonly<Record<string, unknown>> = {
  slot: "session.composer.top",
  slotNotes:
    "渲染落点。枚举：prompt.footer(输入框下方,整行) | session.composer.top(输入框上方,整行) | sidebar.content(侧边栏主区,窄) | sidebar.footer(侧边栏底部,窄)。默认 session.composer.top",
  locale: "both",
  localeNotes: "语言版本。枚举：both(双语,同一行中文在前英文在后) | zh(仅中文) | en(仅英文)。默认 both",
  toggleBind: "<leader>h",
  toggleBindNotes: "切换『仅按 Leader 时 / 常驻』的快捷键；支持 <leader> 前缀；设为 none 禁用。默认 <leader>h",
  localeBind: "<leader>L",
  localeBindNotes: "循环切换语言版本(双语→中文→英文)的快捷键；支持 <leader> 前缀；设为 none 禁用。默认 <leader>L",
  showDescription: true,
  showDescriptionNotes: "是否显示命令描述。默认 true",
  maxItems: 30,
  maxItemsNotes: "最多展示条目数(1-100)。默认 30",
  onlyWhenLeader: true,
  onlyWhenLeaderNotes: "true=仅按 Leader 时显示；false=常驻(仅显示 leader 组合)。可用 toggleBind 切换。默认 true",
  autoAnnotate: true,
  autoAnnotateNotes: "插件加载时若本插件 options 缺失，自动写入这份带注释的默认配置。默认 true",
  persistOptions: true,
  persistOptionsNotes:
    "运行时切换(onlyWhenLeader/locale)是否写回本文件的 options，以便重载插件后保持。默认 true",
}

function normalizePath(p: string): string {
  return p.replace(/\\/g, "/").toLowerCase()
}

function baseName(p: string): string {
  const n = normalizePath(p).replace(/\/+$/, "")
  const i = n.lastIndexOf("/")
  return i >= 0 ? n.slice(i + 1) : n
}

function findPluginIndex(config: any, matchKey: string): number {
  if (!config || typeof config !== "object" || !Array.isArray(config.plugins)) return -1
  return config.plugins.findIndex((entry: any) => {
    if (!entry || typeof entry.package !== "string") return false
    return baseName(entry.package) === matchKey || normalizePath(entry.package).includes(`/${matchKey}`)
  })
}

/**
 * Pure: annotate the plugin's options if it currently has none.
 * Returns { changed, config } (config cloned only when changed).
 */
export function mergeAnnotatedOptions(config: any, matchKey: string): { changed: boolean; config: any } {
  const idx = findPluginIndex(config, matchKey)
  if (idx < 0) return { changed: false, config }

  const existing = config.plugins[idx].options
  const hasOptions = existing && typeof existing === "object" && Object.keys(existing).length > 0
  if (hasOptions) return { changed: false, config }

  const clone = JSON.parse(JSON.stringify(config))
  clone.plugins[idx].options = { ...OPTIONS_DOC }
  return { changed: true, config: clone }
}

/**
 * Pure: set specific option keys on the plugin entry (creating the options
 * object from OPTIONS_DOC if absent), preserving all other keys/values.
 * Returns { changed, config }.
 */
export function mergePluginOptions(
  config: any,
  matchKey: string,
  patch: Readonly<Record<string, unknown>>,
): { changed: boolean; config: any } {
  const idx = findPluginIndex(config, matchKey)
  if (idx < 0) return { changed: false, config }

  const entry = config.plugins[idx]
  const existing =
    entry.options && typeof entry.options === "object" && !Array.isArray(entry.options) ? entry.options : null
  const base: Record<string, unknown> = existing ? { ...existing } : { ...OPTIONS_DOC }

  let changed = !existing
  for (const [k, v] of Object.entries(patch)) {
    if (base[k] !== v) changed = true
    base[k] = v
  }
  if (!changed) return { changed: false, config }

  const clone = JSON.parse(JSON.stringify(config))
  clone.plugins[idx].options = base
  return { changed: true, config: clone }
}

function joinPath(...parts: string[]): string {
  return parts
    .filter((p) => p !== "")
    .map((p, i) => (i === 0 ? p.replace(/[\\/]+$/, "") : p.replace(/^[\\/]+/, "").replace(/[\\/]+$/, "")))
    .join("/")
}

/** Resolve the cli.json path from env (XDG_CONFIG_HOME or ~/.config). Pure. */
export function resolveConfigPath(env: Record<string, string | undefined>): string {
  const home = env.USERPROFILE || env.HOME || ""
  const xdg = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim() ? env.XDG_CONFIG_HOME : null
  const base = xdg ?? joinPath(home, ".config")
  return joinPath(base, "opencode", "cli.json")
}

async function loadConfig(): Promise<{ path: string; config: any } | { skip: string }> {
  const env = ((globalThis as any).process?.env ?? {}) as Record<string, string | undefined>
  const path = resolveConfigPath(env)
  // Dynamic import via a variable specifier so the bundle doesn't inline fs.
  const fsSpec = "node:fs/promises"
  const fs: any = await import(/* @vite-ignore */ fsSpec)
  let raw: string
  try {
    raw = await fs.readFile(path, "utf8")
  } catch {
    return { skip: "skip-no-file" }
  }
  try {
    return { path, config: JSON.parse(raw) }
  } catch {
    return { skip: "skip-bad-json" }
  }
}

async function writeConfig(path: string, config: any): Promise<void> {
  const fsSpec = "node:fs/promises"
  const fs: any = await import(/* @vite-ignore */ fsSpec)
  await fs.writeFile(path, JSON.stringify(config, null, 2) + "\n", "utf8")
}

/**
 * Best-effort: if the plugin has no options, write documented defaults.
 * Returns "written" | "unchanged" | "skip-*" | "error". Never throws.
 */
export async function ensureAnnotatedConfig(matchKey: string): Promise<string> {
  try {
    const loaded = await loadConfig()
    if ("skip" in loaded) return loaded.skip
    const { changed, config } = mergeAnnotatedOptions(loaded.config, matchKey)
    if (!changed) return "unchanged"
    await writeConfig(loaded.path, config)
    return "written"
  } catch {
    return "error"
  }
}

/**
 * Best-effort: write specific option values back to cli.json so reloads keep
 * them. Returns "written" | "unchanged" | "skip-*" | "error". Never throws.
 */
export async function updatePluginOptions(
  matchKey: string,
  patch: Readonly<Record<string, unknown>>,
): Promise<string> {
  try {
    const loaded = await loadConfig()
    if ("skip" in loaded) return loaded.skip
    const { changed, config } = mergePluginOptions(loaded.config, matchKey, patch)
    if (!changed) return "unchanged"
    await writeConfig(loaded.path, config)
    return "written"
  } catch {
    return "error"
  }
}
