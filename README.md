# opencode-leader-hint

在 opencode TUI 的侧边栏 / 输入框区域，实时显示 **leader（默认 `ctrl+x`）组合键提示**。

数据来自运行时的 `keymap.active()`（当前 leader 前缀可达的下一个键）与 `keymap.pending()`（当前已按下的前缀）。默认**只在按下 leader、等待后续键时**显示；按一下切换键即可切换为**常驻**（有可达命令就显示）。

## 安装

从 npm 安装（推荐）：

```bash
opencode plugin add opencode-leader-hint
```

或在 `~/.config/opencode/cli.json` 的 `plugins` 里加入包名（可带版本）：

```jsonc
{
  "plugins": ["opencode-leader-hint"]
}
```

<sub>npm 包：<https://www.npmjs.com/package/opencode-leader-hint></sub>

备选：直接从 GitHub 安装（不走 npm registry）：

```bash
opencode plugin add github:mcxinyu/opencode-leader-hint
```

opencode 会把整仓克隆到本地缓存，读取**仓库根目录的 `package.json`** 的 `exports["./tui"]`（指向 `src/tui.tsx`）；首次加载会用 npm 安装依赖（`@opencode/plugin` 等）。

安装后重启 `opencode` 即生效。

## 与内置 which-key 的区别

| | 内置 which-key | 本插件 leader-hint |
|---|---|---|
| 触发 | 手动开关（`which-key.toggle`，默认 `ctrl+alt+k`），默认关闭 | 按 leader 时显示；可用切换键改为常驻 |
| 形态 | 浮层 / dock 面板 | 常驻 slot（侧边栏 / 输入框上/下方） |
| 后续按键 | 由内置 which-key 处理 | **不接管**，仍走 opencode 原生分发 |

> 二者不冲突，可只留其一。

## 显示逻辑（重要）

- `onlyWhenLeader`（默认 `true`）控制显隐与数据来源：
  - `true`（默认，live）：**仅当有 leader 前缀待输入时**才显示，内容为当前前缀下可达的下一个键（来自 `active()`/`pending()`）。
  - `false`（persistent/常驻）：显示一份**仅含 `<leader>` 组合的速查表**（枚举所有含 `<leader>` 的命令绑定，**自动过滤掉 `ctrl+p`、`escape` 等非 leader 快捷键**）。
- **切换键 `toggleBind`（默认 `<leader>h`）** 在运行时翻转 `onlyWhenLeader`：
  - 平时 `true`（按 leader 才显示）→ 按一次切到 `false`（常驻 leader 速查表）→ 再按一次切回。

## 配置

在 `~/.config/opencode/cli.json` 的 `plugins` 中注册（`package` 用 npm 包名；也可用 `github:` 规格或本机绝对路径）：

```jsonc title="cli.json"
{
  "plugins": [
    {
      "package": "opencode-leader-hint",
      "options": {
        "slot": "session.composer.top",
        "locale": "both",
        "toggleBind": "<leader>h",
        "localeBind": "<leader>L",
        "showDescription": true,
        "maxItems": 30,
        "onlyWhenLeader": true
      }
    }
  ]
}
```

> ⚠️ **Leader 超时需重启会话才生效（opencode 2.5.0）**：在 `cli.json` 里修改 `leader.timeout`（组合键等待时长）后，**必须完全重启会话 / 重开 `opencode` 才会生效**，`opencode reload` 无效（leader 的超时值在会话启动时固定）。本插件自身的 `options`（`slot`/`locale`/`toggleBind` 等）同样建议重启 opencode 后生效。
>
> 📌 上述为 **opencode 2.5.0** 的实测行为；若后续官方版本修复了该问题，此提醒可能不再适用。

### 选项

| 选项 | 取值 | 默认 | 说明 |
|---|---|---|---|
| `slot` | `prompt.footer` \| `sidebar.footer` \| `sidebar.content` \| `session.composer.top` | `session.composer.top` | 渲染落点（默认输入框上方，整行宽） |
| `toggleBind` | 键位字符串（如 `<leader>h`、`ctrl+alt+h`） | `<leader>h` | 切换 `onlyWhenLeader` 的快捷键；支持 `<leader>` 前缀；设 `none` 禁用 |
| `locale` | `both` \| `zh` \| `en` | `both` | `both`：双语（**同一行：中文在前、英文在后**）；`zh`：仅中文；`en`：仅英文 |
| `localeBind` | 键位字符串（如 `<leader>L`、`ctrl+alt+l`） | `<leader>L` | **循环切换语言版本**（both→zh→en）的快捷键；支持 `<leader>` 前缀；设 `none` 禁用 |
| `showDescription` | boolean | `true` | 是否显示命令描述 |
| `maxItems` | number(1–100) | `16` | 最多展示条目（超出用滚动容器） |
| `onlyWhenLeader` | boolean | `true` | 初始显隐模式：`true` 仅按 leader 时显示；`false` 常驻（仅 leader 组合） |
| `autoAnnotate` | boolean | `true` | 插件加载时若本插件在 `cli.json` 里**没有 options**，自动写入一份带 `*Notes` 注释字段的默认配置（幂等、失败静默） |
| `persistOptions` | boolean | `true` | 用快捷键切换 `onlyWhenLeader` / `locale` 时，把新值**写回 `cli.json` 的 options**，这样重载插件后保持（幂等、失败静默） |

> `locale: "both"`（默认）时每条命令**同一行**显示：`b  隐藏侧边栏  Hide sidebar`（中文在前、英文在后）；`zh` 只显示中文，`en` 只显示英文。未收录的命令中文位会回退成英文。

### 自动写入带注释的默认配置（autoAnnotate）

当插件加载、且 `cli.json` 里**本插件的 `plugins[]` 条目没有 `options`** 时，插件会自动写入一份带 `*Notes` 说明字段的默认 options（JSON 无注释，用 `slotNotes`/`localeNotes`/`toggleBindNotes`… 充当行内文档）。

- 只在**没有 options** 时写入；若已有（哪怕只写了一部分），**不会覆盖**你的值。
- 幂等（第二次加载检测到已存在即不动）；读取/解析/写入任何异常都**静默忽略**，绝不影响 TUI。
- 用 `autoAnnotate: false` 关闭此行为。
- `*Notes` 是普通字符串字段，插件会忽略未知键；它们仅作说明。

### 切换后写回配置（persistOptions）

用 `<leader>h` / `<leader>L` 切换后，插件会把新的 `onlyWhenLeader` / `locale` **写回 `cli.json` 对应插件的 `options`**（保留其它字段，幂等，失败静默），这样**重载插件/重启后仍保持**你切换后的状态，而不会回到旧默认值。

- 只写 `onlyWhenLeader` / `locale` 两个键，其它 options 原样保留。
- 若该插件在 `cli.json` 里没有 options，会用带注释的默认配置作为基底再写入。
- 用 `persistOptions: false` 关闭（此时切换只在本次会话内生效）。

非法值回退默认。

### 切换键与覆盖

- **常驻切换键** 默认 `<leader>h`，可在 `cli.json` 用 `"keybinds": { "leader-hint.toggle": "<leader>h" }` 覆盖。
- **语言循环键** 默认 `<leader>L`（循环 双语→中文→英文），可用 `"keybinds": { "leader-hint.locale": "<leader>L" }` 覆盖。
- 两个命令 ID（`leader-hint.toggle` / `leader-hint.locale`）都会出现在命令面板（`ctrl+p`，搜「Leader」）。

### 落点与宽度

- `prompt.footer`（输入框下方）/ `session.composer.top`（输入框上方）：**占满整行宽度**，适合看完整标题/描述。
- `sidebar.footer` / `sidebar.content`：侧边栏较窄，标题/描述会自动换行（`wrapMode=word`），不会被截断成 `Close c...ion`。

## 开发

```bash
bun test                     # 逻辑单测 + 无头渲染测试
npx tsc -p tsconfig.json     # 类型检查（需能解析 @opencode/plugin、@opentui/*、solid-js）
```

- `src/logic.ts`：纯函数（无渲染器依赖）：`parseOptions` / `buildHintData`（来自 active/pending）/ `groupEntries` / `isVisible`。
- `src/localize.ts`：英文→中文标题/分组映射（`locale: "zh"` 时生效，未知串透传）。
- `src/tui.tsx`：TUI/JSX 层，`Plugin.define({ id: "leader-hint", setup })`，读取 `keymap.active()/pending()` 渲染到 slot，并注册切换键。

## 已知限制

- 标题/分组翻译为内置映射表；opencode 新增命令若未收录会先显示英文，可补充到 `src/localize.ts`。
- 「在提示区内用方向键选择并回车触发」的增强交互不在当前范围。
