import fs from 'node:fs'
import { loadConfig, HISTORY_FILE, ensureDirs, appendLog } from './config.mjs'
import { chat } from './qwen.mjs'
import { TOOL_DEFS, SUBAGENT_TOOL_NAMES, executeTool } from './tools.mjs'
import { buildSystemPrompt, SUBAGENT_SYSTEM_PROMPT } from './prompt.mjs'

export function loadHistory() {
  try {
    const h = JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8'))
    return Array.isArray(h) ? h : []
  } catch {
    return []
  }
}

export function saveHistory(list) {
  ensureDirs()
  fs.writeFileSync(HISTORY_FILE, JSON.stringify(list, null, 2), 'utf8')
}

export function appendHistory(userText, reply, cfg = loadConfig()) {
  let list = loadHistory()
  list.push({ role: 'user', content: userText, ts: Date.now() })
  list.push({ role: 'assistant', content: reply, ts: Date.now() })
  const keep = Math.max(2, Number(cfg.historyTurns || 6)) * 2
  list = list.slice(-keep)
  saveHistory(list)
  return list
}

function cleanReply(text) {
  return String(text || '')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/\*\*(.+?)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^\s*[-*·]\s+/gm, '')
    .replace(/\n{2,}/g, '\n')
    .trim()
}

function parseArgs(raw) {
  if (raw && typeof raw === 'object') return raw
  try {
    const v = JSON.parse(String(raw || '{}'))
    return v && typeof v === 'object' ? v : {}
  } catch {
    return {}
  }
}

const toolsFor = (cfg, subagent = false) => {
  if (cfg.handsEnabled === false) return []
  return TOOL_DEFS.filter((t) => {
    const n = t.function.name
    if (n === 'subagent') return !subagent && cfg.subagentEnabled !== false
    if (subagent) return SUBAGENT_TOOL_NAMES.includes(n)
    return true
  })
}

export async function runAgent({ userText, memoryBlock, history = [], onTool, onStage, cfg = loadConfig() }) {
  const system = buildSystemPrompt(memoryBlock, cfg)
  const messages = [{ role: 'system', content: system }]
  for (const h of history) messages.push({ role: h.role, content: h.content })
  messages.push({ role: 'user', content: userText })

  const tools = toolsFor(cfg, false)
  const toolLog = []
  const onT = (s) => {
    toolLog.push(s)
    if (onTool) onTool(s)
  }
  const ctx = {
    onTool: onT,
    runSubagent: async ({ task, context }) => runSubagent({ task, context, cfg, onTool: onT }),
  }

  const maxRounds = Math.max(1, Number(cfg.maxToolRounds || 5))
  let lastContent = ''
  for (let round = 0; round < maxRounds; round++) {
    const msg = await chat(messages, tools, { model: cfg.brainModel, temperature: 0.5, maxTokens: 700, cfg })
    const content = cleanReply(msg.content || '')
    if (content) lastContent = content
    const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
    if (!calls.length) return { reply: content || lastContent || '嗯，我在。', toolLog, rounds: round + 1 }
    messages.push({ role: 'assistant', content: msg.content || '', tool_calls: calls })
    for (const c of calls) {
      const name = c?.function?.name || ''
      const args = parseArgs(c?.function?.arguments)
      if (onStage) onStage({ stage: 'tool', name, args: clipArgs(args) })
      const out = await executeTool(name, args, ctx)
      messages.push({ role: 'tool', tool_call_id: c.id || `call_${round}_${name}`, content: out.text || (out.ok ? '' : '失败') })
    }
  }
  return { reply: lastContent || '我这边工具调了几次还没收住，先停一下。', toolLog, rounds: maxRounds }
}

function clipArgs(args) {
  try {
    const s = JSON.stringify(args)
    return s.length > 90 ? s.slice(0, 90) + '…' : s
  } catch {
    return ''
  }
}

export async function runSubagent({ task, context = '', cfg = loadConfig(), onTool, depth = 1 }) {
  const messages = [
    { role: 'system', content: SUBAGENT_SYSTEM_PROMPT + (context ? `\n\n背景：${context}` : '') },
    { role: 'user', content: task },
  ]
  const tools = toolsFor(cfg, true)
  const ctx = { onTool: (s) => onTool && onTool('子智能体·' + s) }
  let last = ''
  for (let round = 0; round < 5; round++) {
    const msg = await chat(messages, tools, { model: cfg.brainModel, temperature: 0.3, maxTokens: 600, cfg })
    const content = cleanReply(msg.content || '')
    if (content) last = content
    const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : []
    if (!calls.length) return last || '子智能体没给出结果。'
    messages.push({ role: 'assistant', content: msg.content || '', tool_calls: calls })
    for (const c of calls) {
      const name = c?.function?.name || ''
      const args = parseArgs(c?.function?.arguments)
      const out = await executeTool(name, args, ctx)
      messages.push({ role: 'tool', tool_call_id: c.id || `sub_${round}_${name}`, content: out.text || '' })
    }
  }
  return last || '子智能体跑到上限也没收尾。'
}
