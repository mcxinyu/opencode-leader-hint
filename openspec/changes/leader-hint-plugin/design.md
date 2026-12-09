# Design

## Context

- 目标运行环境：opencode CLI **2.4.6**（V2）。终端 UI 使用 **V2 TUI 插件 API**（`@opencode/plugin` 的 `./tui` 部分，Solid + OpenTUI）。
- TUI 上下文提供响应式的 `keymap` 接口：`pending()`（当前已按下的前缀键，含 `key`/`token`）、`active()`（从该前缀可达的绑定，含 `key`/`title`/`description`/`group`/`continues`），以及 `commands()`、`shortcuts(id)`、`dispatch()`、`mode`。这些读取的是引擎真实状态。
- 可用 slot：`prompt.footer`、`prompt.footer.status`、`sidebar.content`、`session.composer.top`、`session.panel`、`app` 等；`slot()` 支持 `prepend/append/before/after/replace`。
- 内置 `which-key`（`which-key.toggle` 默认 `ctrl+alt+k`）存在，但是**手动浮层**；`leader` 配置仅有 `timeout`，没有「按 leader 自动弹出到侧边栏」的开关。
- 用户当前 `cli.json`：`session.sidebar = "hide"`，`prompt.hints = 默认开`（仅在输入框下显示静态 `tab agents / ctrl+p commands`）。

详见 proposal.md - Why。

## Goals / Non-Goals

**Goals:**
- 在 leader 组合键进行中，把「当前前缀 + 可达命令」实时渲染到可配置 slot。
- 纯客户端 UI 增强，只读 keymap 状态，绝不改写按键分发。
- 无前缀时不渲染、不占位；落点不可用时优雅回退。

**Non-Goals:**
- 不替换、不修改 opencode 内置 `which-key` 或任何内置 keybind。
- 不实现服务端/会话/工具层能力。
- 不追求与内置 which-key 完全等价的功能集（分组导航键、布局切换等由内置承担）。
- 不在本变更内实现「按 leader 自动打开内置 which-key」（若未来需要，另立变更）。

## Decisions

### D1. 采用 V2 TUI 插件，而非仅用内置 which-key
内置 which-key 无法「按 leader 自动显示」，也无法落进侧边栏/输入框下方常驻区。用 TUI 插件可同时满足「自动」与「可落点」。
- 备选：只用内置 which-key（零代码，但形态不符）；改配置/实验特性（不存在该开关）。→ 否决。

### D2. 数据源：响应式 `keymap.pending()` + `keymap.active()`
在 Solid 计算中读取二者即获得响应式更新；`pending()` 为空即代表无前缀 → 不渲染。`active()` 直接给出可达命令的 `key/title/description/group`，无需插件自行解析全部绑定。
- 备选：插件自建 leader 层并用 `mode` 跟踪（更复杂、易与内置分发冲突）→ 仅在 `active()` 数据不足时作为回退，不作为首选。

### D3. 渲染：slot claim，默认 `prompt.footer`，可配置并可回退
- 默认 `append: "prompt.footer"`（输入框下方，稳定且不依赖侧边栏可见性）。
- 配置可选 `sidebar.content` / `session.composer.top`。
- 回退：当落点为 `sidebar.content` 且侧边栏不可用/隐藏时，改用 `prompt.footer`，保证提示不丢失。
- 备选：用 `session.panel`（全屏/侧面板，重且需要显式 open）→ 过重，非「常驻提示」形态。

### D4. 展示内容与格式
- 每项显示：格式化按键序列 + `title`（+ 有则 `description`）。
- 按键格式化优先用上下文提供的 `shortcuts(id)`/`stringifyKeySequence`，把 leader 前缀统一显示为 `<leader>`；若 `pending()` 给出的是展开键（如 `ctrl+x`），映射回 `<leader>` 展示。
- 按 `group` 分节；条目超出可视高度时用可滚动容器（OpenTUI scrollbox / 键盘层滚动键）。

### D5. 配置入口：`cli.json` 插件 options
通过 `cli.json` 的 `plugins: [{ package, options }]` 传入：
- `slot`：`prompt.footer` | `sidebar.content` | `session.composer.top`（默认 `prompt.footer`）
- `showDescription`：布尔（默认 true）
- `maxItems`：数字（默认若干，超出滚动）
- `onlyWhenLeader`：布尔（默认 true；保留扩展为「总是显示命令面板」）
未知/非法值回退默认。

### D6. 打包与加载
- 独立本地插件目录 `plugins/leader-hint/`，`package.json` 声明 `name` 与 `exports: { "./tui": "./src/tui.tsx" }`，依赖 `@opencode/plugin`，`peerDependencies` 含 `@opentui/core`、`@opentui/solid`、`solid-js`。
- 加载：在 `~/.config/opencode/cli.json` 的 `plugins` 追加该目录（或经 `tui.json`），`opencode` 启动自动加载 TUI 部分。

## Risks / Trade-offs

- **`pending()/active()` 实际形状/时序与类型声明有偏差** → 先用最小渲染验证真实数据；若某字段缺失则降级（仅显示 key，或整体隐藏），不影响其他功能。
- **落点不可用（sidebar 隐藏/窄屏全屏）** → D3 回退到 `prompt.footer`；在无任何可用落点时安全 no-op。
- **与内置 which-key 视觉重叠** → 二者独立；文档说明差异（内置=手动浮层/完整 which-key；本插件=leader 期间常驻提示）。用户可按需只留其一。
- **每次按键重渲染的性能** → 仅在 `pending()` 非空时渲染且内容为轻量文本；条目数受 `maxItems` 限制。
- **leader 展示不一致（`ctrl+x` vs `<leader>`）** → 统一映射为 `<leader>`；以 `shortcuts()` 的权威格式为准。

## Migration Plan

1. 新增 `plugins/leader-hint/` 插件并本地构建（或直接 TS 由运行时加载）。
2. 在 `cli.json` 的 `plugins` 注册；重启/重载 TUI。
3. 验证：按 leader 出现提示、后续键正常触发、无前缀不渲染、sidebar 场景回退正常。
4. 回滚：移除 `cli.json` 中的插件条目即可，零残留（不改任何内置配置）。

## Open Questions

- 是否需要在提示区提供「用方向键在条目间选择并回车触发」的增强交互？当前范围仅「展示提示」，触发仍走原组合键；该增强可作为后续独立变更，不影响本规格。
