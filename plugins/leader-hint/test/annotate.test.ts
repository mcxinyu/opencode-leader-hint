import { describe, expect, test } from "bun:test"
import { mergeAnnotatedOptions, mergePluginOptions, OPTIONS_DOC, resolveConfigPath } from "../src/annotate.ts"

function configWith(plugins: any[]) {
  return { mouse: true, plugins }
}

describe("mergeAnnotatedOptions", () => {
  test("writes documented options when the plugin has no options", () => {
    const cfg = configWith([{ package: "C:/x/y/leader-hint" }])
    const { changed, config } = mergeAnnotatedOptions(cfg, "leader-hint")
    expect(changed).toBe(true)
    expect(config.plugins[0].options.slot).toBe("session.composer.top")
    expect(config.plugins[0].options.slotNotes).toContain("prompt.footer")
    expect(config.plugins[0].options.localeNotes).toContain("both")
    // original object not mutated
    expect((cfg.plugins[0] as any).options).toBeUndefined()
  })

  test("writes when options is an empty object", () => {
    const cfg = configWith([{ package: "C:/x/y/leader-hint", options: {} }])
    const { changed } = mergeAnnotatedOptions(cfg, "leader-hint")
    expect(changed).toBe(true)
  })

  test("does not overwrite existing non-empty options", () => {
    const cfg = configWith([{ package: "C:/x/y/leader-hint", options: { slot: "prompt.footer" } }])
    const { changed, config } = mergeAnnotatedOptions(cfg, "leader-hint")
    expect(changed).toBe(false)
    expect(config.plugins[0].options.slot).toBe("prompt.footer")
    expect(config.plugins[0].options.slotNotes).toBeUndefined()
  })

  test("matches by directory basename or path substring; ignores others", () => {
    const cfg = configWith([
      { package: "C:/plugins/other" },
      { package: "file:///C:/x/leader-hint" },
    ])
    const { changed, config } = mergeAnnotatedOptions(cfg, "leader-hint")
    expect(changed).toBe(true)
    expect(config.plugins[0].options).toBeUndefined() // untouched
    expect(config.plugins[1].options.slot).toBe("session.composer.top")
  })

  test("no matching plugin -> unchanged", () => {
    const cfg = configWith([{ package: "C:/plugins/other" }])
    expect(mergeAnnotatedOptions(cfg, "leader-hint").changed).toBe(false)
  })

  test("invalid config shapes are a no-op", () => {
    expect(mergeAnnotatedOptions(null, "leader-hint").changed).toBe(false)
    expect(mergeAnnotatedOptions({}, "leader-hint").changed).toBe(false)
    expect(mergeAnnotatedOptions({ plugins: "x" }, "leader-hint").changed).toBe(false)
  })

  test("OPTIONS_DOC contains the documented keys and values", () => {
    expect(OPTIONS_DOC.slot).toBe("session.composer.top")
    expect(OPTIONS_DOC.locale).toBe("both")
    for (const key of ["slotNotes", "localeNotes", "toggleBindNotes", "localeBindNotes", "autoAnnotateNotes"]) {
      expect(typeof OPTIONS_DOC[key]).toBe("string")
    }
  })
})

describe("mergePluginOptions", () => {
  test("updates onlyWhenLeader, preserving other values and notes", () => {
    const cfg = configWith([
      { package: "C:/x/leader-hint", options: { slot: "sidebar.content", onlyWhenLeader: true, locale: "both" } },
    ])
    const { changed, config } = mergePluginOptions(cfg, "leader-hint", { onlyWhenLeader: false })
    expect(changed).toBe(true)
    expect(config.plugins[0].options.onlyWhenLeader).toBe(false)
    expect(config.plugins[0].options.slot).toBe("sidebar.content") // preserved
    expect(config.plugins[0].options.locale).toBe("both") // preserved
    expect((cfg.plugins[0] as any).options.onlyWhenLeader).toBe(true) // original untouched
  })

  test("updates locale", () => {
    const cfg = configWith([{ package: "C:/x/leader-hint", options: { locale: "both" } }])
    const { changed, config } = mergePluginOptions(cfg, "leader-hint", { locale: "en" })
    expect(changed).toBe(true)
    expect(config.plugins[0].options.locale).toBe("en")
  })

  test("creates options from OPTIONS_DOC when none exist", () => {
    const cfg = configWith([{ package: "C:/x/leader-hint" }])
    const { changed, config } = mergePluginOptions(cfg, "leader-hint", { onlyWhenLeader: false })
    expect(changed).toBe(true)
    expect(config.plugins[0].options.onlyWhenLeader).toBe(false)
    expect(config.plugins[0].options.slot).toBe("session.composer.top") // from doc
    expect(typeof config.plugins[0].options.slotNotes).toBe("string")
  })

  test("no change when value already equals patch", () => {
    const cfg = configWith([{ package: "C:/x/leader-hint", options: { onlyWhenLeader: true } }])
    expect(mergePluginOptions(cfg, "leader-hint", { onlyWhenLeader: true }).changed).toBe(false)
  })

  test("no matching plugin -> unchanged", () => {
    const cfg = configWith([{ package: "C:/plugins/other", options: {} }])
    expect(mergePluginOptions(cfg, "leader-hint", { locale: "en" }).changed).toBe(false)
  })
})

describe("resolveConfigPath", () => {
  test("uses XDG_CONFIG_HOME when set", () => {
    const p = resolveConfigPath({ XDG_CONFIG_HOME: "C:/cfg", USERPROFILE: "C:/Users/example" })
    expect(p.replace(/\\/g, "/")).toBe("C:/cfg/opencode/cli.json")
  })
  test("falls back to home/.config", () => {
    const p = resolveConfigPath({ USERPROFILE: "C:\\Users\\example" })
    expect(p.replace(/\\/g, "/").toLowerCase()).toBe("c:/users/example/.config/opencode/cli.json")
  })
})
