// English -> Chinese localization for opencode's built-in command titles and
// groups, so the leader-hint panel can display bilingual (zh top / en bottom)
// labels. Unknown strings pass through unchanged (graceful fallback).

export type Locale = "both" | "zh" | "en"

export const LOCALE_ORDER: readonly Locale[] = ["both", "zh", "en"]

export function cycleLocale(current: Locale): Locale {
  const index = LOCALE_ORDER.indexOf(current)
  return LOCALE_ORDER[(index + 1) % LOCALE_ORDER.length] ?? "both"
}

export function localeLabel(locale: Locale): string {
  return locale === "both" ? "双语" : locale === "zh" ? "中文" : "English"
}

const TITLE_ZH: Record<string, string> = {
  // Agent / model
  "Switch agent": "切换代理",
  "List agents": "列出代理",
  "Switch model": "切换模型",
  "List available models": "列出可用模型",
  "Next recently used model": "下一个最近使用的模型",
  "Previous recently used model": "上一个最近使用的模型",
  // Prompt
  "Queue prompt": "排队提示词",
  "Submit prompt": "提交提示词",
  "View image attachments": "查看图片附件",
  "Open editor": "打开编辑器",
  "Open external editor": "打开外部编辑器",
  "Clear editor context": "清除编辑器上下文",
  // Session
  "New session": "新建会话",
  "Create a new session": "新建会话",
  "Switch session": "切换会话",
  "List all sessions": "列出所有会话",
  "Close tab": "关闭标签页",
  "Close current session tab": "关闭当前会话标签",
  "Reopen last closed session tab": "重新打开上次关闭的标签",
  "Compact session": "压缩会话",
  "Compact the session": "压缩会话",
  "Copy last assistant message": "复制上一条助手消息",
  "Copy message": "复制消息",
  "Copy session ID": "复制会话 ID",
  "Copy session transcript": "复制会话记录",
  "Export session transcript": "导出会话记录",
  "Export session to editor": "导出会话到编辑器",
  "Find in session": "在会话中查找",
  "Hide sidebar": "隐藏侧边栏",
  "Toggle sidebar": "切换侧边栏",
  "Jump to message": "跳转到消息",
  "Show session timeline": "显示会话时间线",
  "View session media": "查看会话媒体",
  "Manage queued prompts": "管理排队的提示词",
  "Undo previous message": "撤销上一条消息",
  "Undo message": "撤销消息",
  "Redo message": "重做消息",
  "Interrupt current session": "中断当前会话",
  "Rename session": "重命名会话",
  "Delete session": "删除会话",
  "Move session": "移动会话",
  "Fork session from message": "从消息分叉会话",
  "Ask a side question": "顺带提一个问题",
  "Change working directory": "更改工作目录",
  "Toggle subagent picker": "切换子代理选择器",
  "Go to parent session": "前往父会话",
  "Pin or unpin session in the session list": "在会话列表中置顶/取消置顶",
  // Navigation / panes
  "Focus session pane": "聚焦会话面板",
  "Focus right pane": "聚焦右侧面板",
  "Select terminal": "选择终端",
  "Show terminal pane": "显示终端面板",
  "Toggle terminal pane": "切换终端面板",
  "Close terminal pane": "关闭终端面板",
  "Toggle session scrollbar": "切换会话滚动条",
  "View status": "查看状态",
  "View debug info": "查看调试信息",
  // App / system
  "Exit the app": "退出应用",
  "Exit the application": "退出应用",
  "Toggle debug panel": "切换调试面板",
  "Toggle console": "切换控制台",
  "Open scrap screen": "打开草稿屏",
  "Open documentation": "打开文档",
  "Open settings": "打开设置",
  "Reload configuration": "重新加载配置",
  "Restart service": "重启服务",
  "Pair device": "配对设备",
  "List available commands": "列出可用命令",
  "Open help dialog": "打开帮助对话框",
  // This plugin's own commands
  "Toggle Leader hint (leader-only / always-on)": "切换 Leader 提示（仅按 Leader 时 / 常驻）",
  "Cycle language (bilingual / Chinese / English)": "切换语言版本（双语 / 中文 / 英文）",
  // Media (picture-in-picture)
  "Play or pause the picture-in-picture video": "播放/暂停画中画视频",
  "Open the picture-in-picture video in the media viewer": "在媒体查看器中打开画中画",
  "Close the picture-in-picture video": "关闭画中画",
}

const GROUP_ZH: Record<string, string> = {
  Agent: "代理",
  Prompt: "提示词",
  Session: "会话",
  Sessions: "会话",
  System: "系统",
  Terminal: "终端",
  Model: "模型",
  Models: "模型",
  Navigation: "导航",
  Appearance: "外观",
  Input: "输入",
  Tabs: "标签页",
  Diffs: "差异",
  Debug: "调试",
  Alerts: "提醒",
  Integration: "集成",
  MCP: "MCP",
  Options: "选项",
  Projects: "项目",
  Transcript: "对话记录",
  "Connected accounts": "已连接账号",
  "OpenCode Go": "OpenCode Go",
  Suggested: "建议",
  "Leader Hint": "Leader 提示",
  "Leader hint": "Leader 提示",
}

export function localizeTitle(title: string): string {
  if (!title) return title
  const direct = TITLE_ZH[title]
  if (direct) return direct

  let m = /^Switch to session in quick slot (\d+)$/.exec(title)
  if (m) return `切换到快捷槽 ${m[1]} 的会话`
  m = /^Switch to session tab (\d+)$/.exec(title)
  if (m) return `切换到会话标签 ${m[1]}`
  m = /^Switch to tab (\d+)$/.exec(title)
  if (m) return `切换到标签 ${m[1]}`

  return title
}

export function localizeGroup(group: string): string {
  if (!group) return group
  return GROUP_ZH[group] ?? group
}
