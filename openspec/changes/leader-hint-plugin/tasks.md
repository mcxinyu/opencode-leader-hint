# Tasks

## 1. 插件脚手架

- [x] 1.1 创建 `plugins/leader-hint/` 目录，添加 `package.json`（`name`、`type: module`、`exports: { "./tui": "./src/tui.tsx" }`，依赖 `@opencode/plugin`，`peerDependencies` 含 `@opentui/core`、`@opentui/solid`、`solid-js`）；验证：`node -e "console.log(require('./plugins/leader-hint/package.json').exports['./tui'])"` 能打印路径且 JSON 合法
- [x] 1.2 创建 `src/tui.tsx`，导出 `Plugin.define({ id, setup })` 空壳并在 setup 内 `context.ui.toast.show` 冒烟；验证：在 TUI 中加载后出现一条 toast（或 setup 无报错）

## 2. 核心：leader 状态驱动渲染

- [x] 2.1 在 `setup` 中用 `context.keymap.layer` 注册一个只读观察层，Solid 计算内读取 `context.keymap.pending()`；验证：按 leader（`ctrl+x`）时该计算返回非空、松开/完成后返回空（可临时用 toast/日志观察）
- [x] 2.2 用 `context.keymap.active()` 取当前前缀可达命令列表（`key/title/description/group`）；验证：按 leader 后返回含 `<leader>b`、`<leader>n` 等条目
- [x] 2.3 实现「无前缀不渲染」：`pending()` 为空时 slot render 返回空/不挂载；验证：空闲状态界面无任何占位，按 leader 才出现

## 3. 展示格式、分组与滚动

- [x] 3.1 每项渲染「格式化按键 + title（+ description 可选）」；按键把 leader 展开键统一映射显示为 `<leader>`（优先用 `shortcuts(id)`/`stringifyKeySequence`）；验证：提示中 `<leader>b` 显示为 `<leader>b` 而非 `ctrl+x b`
- [x] 3.2 按 `group` 分节渲染条目；验证：多 group 时界面出现分组标题
- [x] 3.3 条目超出可视高度时使用可滚动容器（OpenTUI scrollbox 或键盘滚动键）并可访问被隐藏项；验证：条目数超过 `maxItems`/一屏时能滚动到末尾条目

## 4. 落点选择、配置与回退

- [x] 4.1 读取 `context.options` 的 `slot`（默认 `prompt.footer`）、`showDescription`、`maxItems`、`onlyWhenLeader`，非法值回退默认；验证：分别用不同 options 加载，行为符合各配置
- [x] 4.2 默认以 `append: "prompt.footer"` 渲染；验证：不配置 slot 时提示出现在输入框下方
- [x] 4.3 支持 `sidebar.content` 与 `session.composer.top` 落点；验证：配置 `slot: "sidebar.content"`（且侧边栏可见）时提示出现在侧边栏
- [x] 4.4 落点不可用（如 `sidebar.content` 但侧边栏隐藏）时回退到 `prompt.footer`；验证：`session.sidebar=hide` + `slot=sidebar.content` 时提示仍在输入框下方出现，不报错

## 5. 加载与集成验证

- [x] 5.1 在 `~/.config/opencode/cli.json` 的 `plugins` 注册 `./plugins/leader-hint`（或经 `tui.json`）；验证：启动 `opencode` 后插件被加载（无加载错误）
- [x] 5.2 端到端：按 leader 出现提示 → 按 `b` 正常切换侧边栏且提示消失；验证：`<leader>b` 触发原命令、提示随序列结束隐藏（对应 spec「只读观察，不干扰按键分发」）
- [x] 5.3 端到端：深层前缀收窄正确；验证：`<leader>` 后再按某子键，提示只显示该更深前缀可达命令

## 6. 文档

- [x] 6.1 编写 `plugins/leader-hint/README.md`：用途、与内置 which-key 的区别、`cli.json` 配置示例（slot/options）、回退说明；验证：按 README 步骤在干净配置下能加载并看到提示

## Workflow follow-up

- 在满足项目评审要求后归档该变更（`openspec archive leader-hint-plugin`）。
- 归档后核对生成的 `openspec/specs/leader-hint/spec.md` 内容正确。
- 增强交互（在提示区内用方向键选择并回车触发）作为后续独立变更，不在本次范围。
