# Proposal

## Why

opencode 已经内置 `which-key`（默认 `ctrl+alt+k` 手动浮层）来展示组合键，但它**不会**在按下 leader（默认 `ctrl+x`）后自动提示，也不会把提示落到侧边栏/输入框下方这类常驻区域。用户在按下 leader 后往往记不住 `<leader>b`、`<leader>n` 等组合键含义，需要一处「跟随 leader 状态实时更新」的提示区来降低记忆成本、提升发现性。

## What Changes

- 新增一个 **TUI 插件**（V2 `@opencode/plugin` 的 `./tui` 部分），在 leader 组合键进行中，把「当前前缀 + 可达命令」实时渲染到指定 slot（默认 `prompt.footer`，可配置切到 `sidebar.content` 等）。
- 数据来源使用 TUI 上下文响应式的 `keymap.pending()` 与 `keymap.active()`，随按键实时变化；无 leader 前缀时不渲染（不占用界面）。
- 提示内容包含每项绑定的格式化按键（如 `<leader>b`）与其 `title`/`description`，按 group 分组，超长可滚动。
- 提供轻量配置（`cli.json` 插件 options）：提示落点 slot、是否显示描述、最多显示条数、是否仅在 leader 前缀时显示等。
- **不改动** opencode 内置 keybind 与内置 which-key；插件只读引擎状态、不抢键分发。

## Capabilities

### New Capabilities
- `leader-hint`: leader 组合键提示插件的行为——监听 leader 组合键前缀、计算并渲染可达命令提示区、按配置控制落点与展示内容、无前缀时隐藏。

### Modified Capabilities
<!-- 无：项目当前没有既有 specs，且不修改任何既有能力的需求。 -->

## Impact

- 新增插件包（建议独立目录，例如 `plugins/leader-hint/`，含 `package.json`、`src/tui.tsx`）。
- 依赖：`@opencode/plugin`（TUI 部分）、`@opentui/core`/`@opentui/solid`/`solid-js`（peer，用于 JSX 渲染）。
- 运行期通过 `~/.config/opencode/cli.json` 的 `plugins` 或 `tui.json` 加载；对 opencode 现有键位、内置 which-key 无破坏性影响。
- 不影响服务端/会话/工具行为，纯客户端 UI 增强。
