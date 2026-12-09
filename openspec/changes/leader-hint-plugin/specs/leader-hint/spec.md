# Spec Delta

## Purpose

在 leader 组合键进行中，向用户实时展示当前前缀可达的组合键提示，降低记忆负担、提升命令发现性；无前缀时不占用界面，且不干扰正常按键分发。

## ADDED Requirements

### Requirement: Leader 前缀驱动提示区显隐

提示区 SHALL 仅在 leader 组合键进行中（已按下 leader 且尚未完成/取消序列）显示；当没有待定前缀时 SHALL 完全不渲染、不占用界面空间。

#### Scenario: 按下 leader 后显示提示
- **WHEN** 用户按下 leader 键（默认 `ctrl+x`），处于待输入后续键的状态
- **THEN** 提示区出现，并反映当前待定前缀

#### Scenario: 序列结束或取消后隐藏
- **WHEN** leader 组合键序列被完成（命令触发）或被取消
- **THEN** 提示区立即隐藏，界面恢复原状

### Requirement: 展示当前前缀可达命令

提示区 SHALL 列出从当前待定前缀可达的命令，每项 MUST 包含格式化的按键序列（例如 `<leader>b`）以及该命令的标题；当命令提供描述时 SHALL 一并展示。

#### Scenario: 列出可达绑定及标题
- **WHEN** 待定前缀为 `<leader>`
- **THEN** 提示区列出如 `<leader>b 切换侧边栏`、`<leader>n 新建会话` 等条目，含按键与标题

#### Scenario: 深层前缀继续收窄
- **WHEN** 待定前缀继续增长（例如 `<leader>` 后又按下某个子键）
- **THEN** 提示区只展示该更深前缀下仍可达的命令

### Requirement: 分组与溢出滚动

提示区 SHALL 按命令的 group 分组展示条目；当条目数量超过可见区域时 SHALL 支持滚动以访问其余条目。

#### Scenario: 多条目按组展示
- **WHEN** 可达命令跨越多个 group
- **THEN** 提示区按 group 分节呈现条目

#### Scenario: 超出可视区域可滚动
- **WHEN** 可达条目多于提示区一屏可容纳的数量
- **THEN** 用户可滚动查看被隐藏的条目

### Requirement: 提示落点可配置

提示区的渲染位置 SHALL 可配置，至少支持 `prompt.footer`、`sidebar.content` 与 `session.composer.top` 三种落点；未配置时 SHALL 使用 `prompt.footer` 作为默认落点。

#### Scenario: 按配置渲染到指定落点
- **WHEN** 配置指定落点为 `sidebar.content`
- **THEN** 提示区渲染在侧边栏内容区域

#### Scenario: 默认落点
- **WHEN** 用户未配置落点
- **THEN** 提示区渲染在输入框下方（`prompt.footer`）

### Requirement: 只读观察，不干扰按键分发

插件 MUST 仅观察 keymap 状态（待定前缀与可达命令），MUST NOT 抢占或改写按键分发；leader 序列中后续按键 MUST 仍按 opencode 原生逻辑触发对应命令。

#### Scenario: 后续按键仍触发原命令
- **WHEN** 用户按下 leader 后接着按下 `b`（`<leader>b`）
- **THEN** 侧边栏切换命令照常触发，提示区随序列结束而隐藏

### Requirement: 落点不可用时优雅降级

当配置的落点不可用（例如侧边栏处于隐藏状态）时，插件 SHALL 回退到 `prompt.footer` 渲染，而非报错或静默丢失提示。

#### Scenario: 侧边栏隐藏时回退
- **WHEN** 配置落点为 `sidebar.content` 但当前侧边栏被隐藏
- **THEN** 提示区改为在 `prompt.footer` 展示，功能不丢失
