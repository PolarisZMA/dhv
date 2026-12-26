import { execFileSync } from 'node:child_process'
import { pathToFileURL, fileURLToPath } from 'node:url'
import { randomUUID } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { DATA_DIR, loadConfig, appendLog } from './config.mjs'

const PS = 'C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'
const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const VENDOR_CLIENT = path.join(ROOT_DIR, 'vendor', 'dsh-client.js')
const VENDOR_WS = path.join(ROOT_DIR, 'vendor', 'node_modules', 'ws', 'wrapper.mjs')

let cached = { base: '', cookie: '', at: 0 }
let cachedWs = null
const BASE_FILE = path.join(DATA_DIR, 'dsh-base.json')
const BASE_TTL_MS = 12 * 3600 * 1000
function readBaseCache() {
  try {
    const j = JSON.parse(fs.readFileSync(BASE_FILE, 'utf8'))
    if (j && j.base && !/^http:\/\/127\.0\.0\.1:(779[1-9]|8099)\/?$/.test(String(j.base)) && Date.now() - Number(j.at || 0) < BASE_TTL_MS) return j
  } catch {}
  return null
}
function writeBaseCache(base, at) {
  try { fs.writeFileSync(BASE_FILE, JSON.stringify({ base, at }), 'utf8') } catch {}
}
export function invalidateDshBase() {
  cached = { base: '', cookie: '', at: 0 }
  try { fs.unlinkSync(BASE_FILE) } catch {}
}

function ps(cmd, timeoutMs = 15000) {
  return execFileSync(PS, ['-NoLogo', '-NoProfile', '-NonInteractive', '-Command', cmd], {
    encoding: 'utf8',
    timeout: timeoutMs,
    windowsHide: true,
  }).trim()
}

export function findDshBase() {
  if (process.env.DSH_BASE_URL) return String(process.env.DSH_BASE_URL).replace(/\/$/, '')
  if (cached.base && Date.now() - cached.at < BASE_TTL_MS) return cached.base
  const fc = readBaseCache()
  if (fc) {
    cached.base = String(fc.base)
    cached.at = Date.now()
    cached.cookie = ''
    return cached.base
  }
  let port = ''
  try {
    port = ps(
      "$p = Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*dsh-desktop-host*' } | Select-Object -First 1; if ($p) { $ports = Get-NetTCPConnection -OwningProcess $p.ProcessId -State Listen -ErrorAction SilentlyContinue | Select-Object -ExpandProperty LocalPort | Where-Object { $_ -notin @(7791,7792,7793,7794,7795,7796,7797,7798,7799,8099) } | Sort-Object -Descending; if ($ports -contains 58890) { 58890 } else { $ports | Select-Object -First 1 } }",
    )
  } catch {
    port = ''
  }
  if (!/^\d+$/.test(port) || ['7791','7792','7793','7794','7795','7796','7797','7798','7799','8099'].includes(port)) throw new Error('DSH 没在运行（找不到 dsh-desktop-host 端口）；ask_dsh 只把重活交给开着的 DSH。')
  cached.base = `http://127.0.0.1:${port}`
  cached.at = Date.now()
  cached.cookie = ''
  writeBaseCache(cached.base, cached.at)
  appendLog('DSH base: ' + cached.base)
  return cached.base
}

async function getCookie(base) {
  if (cached.cookie && cached.base === base) return cached.cookie
  let client
  try {
    client = await import(pathToFileURL(VENDOR_CLIENT).href)
  } catch (e) {
    throw new Error('读不到随包 vendor/dsh-client.js（cookie 工具）：' + String(e?.message || e).slice(0, 120))
  }
  const cookie = client.discoverDshSessionCookie(base)
  if (!cookie) throw new Error('铸不出 DSH 会话 Cookie（DSH_HOME/.credentials.yaml 里没有 browser-session 密钥？）')
  cached.cookie = cookie
  cached.base = base
  return cookie
}

const WRAP = {
  'session/create': 'request',
  'session/list': '_request',
  'session/prompt': 'request',
  'session/selectModel': 'request',
  'session/cancel': 'request',
  'workspace/create': 'request',
  'workspace/rename': 'request',
  'workspace/archiveSession': 'request',
  '$events/result': undefined,
  'agentPresets/list': null,
}

async function rpc(base, cookie, endpoint, payload = {}) {
  let body = payload ?? {}
  if (endpoint === 'session/prompt' && typeof body.requestId !== 'string') body = { ...body, requestId: randomUUID() }
  const w = WRAP[endpoint]
  const args = w === null ? {} : w === undefined ? body : { [w]: body }
  const r = await fetch(`${base}/api/${endpoint}`, {
    method: 'POST',
    headers: { cookie, 'content-type': 'application/json' },
    body: JSON.stringify({ type: 'client-request', rpcId: 'dspa-' + Math.random().toString(36).slice(2, 8), method: endpoint, payload: { args } }),
    signal: AbortSignal.timeout(20000),
  })
  const t = await r.text()
  let j
  try {
    j = JSON.parse(t)
  } catch {
    return { ok: false, error: { message: `HTTP ${r.status}: ${t.slice(0, 200)}` } }
  }
  return j.result || { ok: false, error: { message: `HTTP ${r.status}: ${t.slice(0, 200)}` } }
}

async function getWs() {
  if (!cachedWs) cachedWs = (await import(pathToFileURL(VENDOR_WS).href)).WebSocket
  return cachedWs
}

export async function dshStatus() {
  try {
    const base = findDshBase()
    const cookie = await getCookie(base)
    const r = await rpc(base, cookie, 'agentPresets/list', {})
    return { ok: !!r?.ok, base, presets: r?.value?.presets?.map((p) => p.id) || [] }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
}

export async function listDshSessions({ limit = 30 } = {}) {
  try {
    const base = findDshBase()
    const cookie = await getCookie(base)
    const r = await rpc(base, cookie, 'session/list', { _request: {} })
    const items = r?.value?.items || r?.items || []
    const cur = await findMainSession(base, cookie, loadConfig()).catch(() => '')
    const sessions = items
      .filter((i) => {
        if (!i || !i.sessionId) return false
        if (i.archived) return false
        if (/dsh-workspace/i.test(String(i.cwd || ''))) return false
        if (/state[\\/]agents[\\/]?$/i.test(String(i.cwd || ''))) return false
        const v = i.projections?.values || {}
        if (v.subagent) return false
        if (v.sessionListMetadata?.blank) return false
        return true
      })
      .map((i) => {
        const p = i.projections?.values || {}
        const title = String(p.title ?? i.title ?? i.summary?.title ?? '').trim()
        return {
          sessionId: i.sessionId,
          title: title || '(未命名会话)',
          updatedAt: i.updatedAt || 0,
          running: !!i.running,
          current: i.sessionId === cur,
        }
      })
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, limit)
    return { ok: true, base, sessionId: cur, sessions }
  } catch (e) {
    return { ok: false, error: String(e?.message || e), sessions: [] }
  }
}

export async function dshMainInfo() {
  try {
    const base = findDshBase()
    const cookie = await getCookie(base)
    const sessionId = await findMainSession(base, cookie, loadConfig())
    if (!sessionId) return { ok: false, base, error: 'DSH 在跑，但没找到主会话' }
    return { ok: true, base, sessionId }
  } catch (e) {
    return { ok: false, error: String(e?.message || e) }
  }
}

async function dshVoiceChatIsolated({ rawText, memoryBlock = '', onTool, timeoutMs = 120000 } = {}) {
  const cfg = loadConfig()
  const t0 = Date.now()
  const say = (s) => {
    try {
      if (onTool) onTool(s)
    } catch {}
  }
  if (cfg.dshBridgeEnabled === false) throw new Error('DSH 桥被配置关掉了（dshBridgeEnabled=false）')
  const base = findDshBase()
  const cookie = await getCookie(base)
  const WebSocket = await getWs()
  const wsDir = path.join(DATA_DIR, 'dsh-workspace')
  fs.mkdirSync(wsDir, { recursive: true })
  const stateFile = path.join(DATA_DIR, 'dsh-voice-session.json')
  let st = {}
  try {
    st = JSON.parse(fs.readFileSync(stateFile, 'utf8'))
  } catch {}

  const createSession = async () => {
    const wsr = await rpc(base, cookie, 'workspace/create', { path: wsDir })
    const workspaceId = wsr?.value?.workspace?.workspaceId
    if (!workspaceId) throw new Error('DSH workspace/create 失败：' + JSON.stringify(wsr).slice(0, 160))
    try {
      if (wsr?.value?.workspace?.title !== 'DHV 语音') {
        await rpc(base, cookie, 'workspace/rename', { workspaceId, title: 'DHV 语音' })
      }
    } catch {}
    const sc = await rpc(base, cookie, 'session/create', { workspaceId, agentPreset: 'standard' })
    const sessionId = sc?.value?.sessionId || ''
    if (!sessionId) throw new Error('DSH session/create 失败：' + JSON.stringify(sc).slice(0, 200))
    try {
      await rpc(base, cookie, 'session/selectModel', { sessionId, provider: 'deepseek-account', model: 'deepseek-flash', reasoningEffort: 'low' })
    } catch {}
    try {
      fs.writeFileSync(stateFile, JSON.stringify({ workspaceId, sessionId, at: Date.now() }, null, 2), 'utf8')
    } catch {}
    return { workspaceId, sessionId }
  }

  const buildPrompt = () => {
    const mem = String(memoryBlock || '').trim()
    const engine = String((cfg.localTts && cfg.localTts.engine) || 'index-tts')
    const listen = cfg.asrBackend === 'local' ? '本机 Qwen3-ASR-1.7B（本地）' : 'Qwen-Audio-3.1-ASR（云端）'
    const speak =
      cfg.ttsBackend === 'local'
        ? engine === 'f5'
          ? '本机 F5-TTS（本地）'
          : '本机 IndexTTS（本地）'
        : `云端 TTS（音色 ${cfg.voice || 'longanhuan_v3.1'}）`
    return [
      '【DHV 语音回合】下面是用户刚对着麦克风说的话（语音识别原话，可能有同音错字/口水词/没标点）。请按格式完成，不要解释、不要输出格式以外的内容。',
      `【DHV 当前配置】听=${listen}；说=${speak}；脑=DSH 常驻会话（你）。`,
      mem ? '\n【你的记忆资料（只读参考）】\n' + mem : '',
      '\n【他刚说】\n' + String(rawText || '').trim(),
      '',
      '【要求】',
      '1. 整理：把他的话整理成干净口语一句——删口水词/重复、按上下文和记忆纠正专名、补标点；不换同义词、不扩写、不替他回答。',
      '2. 回答：用自然口语直接回应用户；尽量保持在 40 字以内（最多两句）；不要 markdown、不要表情、不要括号动作。需要动手就用你的工具/子智能体，做完用结果回答；删除/清空/关机/重装/改密码这类不可逆操作不要做，直接说不干。',
      '3. 如果他明确让你“记住…”，第三行加：记下：<一句不超过 30 字的事实>；否则不要这行。',
      '',
      '【只输出】',
      '整理：...',
      '回答：...',
      '记下：...（可选）',
    ].join('\n')
  }

  const parse = (txt) => {
    const t = String(txt || '').replace(/\r/g, '').replace(/\*\*/g, '')
    let clean = ''
    let reply = ''
    let remember = ''
    const mc = t.match(/(?:^|\n)\s*整理\s*[:：]\s*(.+)/)
    if (mc) clean = mc[1].trim()
    const mr = t.match(/(?:^|\n)\s*回答\s*[:：]\s*([\s\S]*?)(?=\n\s*记下\s*[:：]|$)/)
    if (mr) reply = mr[1].trim()
    const mm = t.match(/(?:^|\n)\s*记下\s*[:：]\s*(.+)/)
    if (mm) remember = mm[1].trim()
    if (!reply && !mc) reply = t.trim()

    clean = clean.replace(/^["“]|["”]$/g, '').trim()
    reply = reply.replace(/^["“]|["”]$/g, '').trim()
    return { clean, reply, remember }
  }

  let sessionId = st?.sessionId || ''
  let socket = null
  let lastError = ''
  for (let attempt = 0; attempt < 2; attempt++) {
    let finished = false
    try {
      if (!sessionId) {
        const s = await createSession()
        sessionId = s.sessionId
      }
      const url = new URL('/api/remote.mux', base)
      url.protocol = base.startsWith('https') ? 'wss:' : 'ws:'
      socket = new WebSocket(url.href, { headers: { cookie } })
      const followId = randomUUID()
      const evId = randomUUID()
      let eventClientId = ''
      let finalText = ''
      let lastText = ''
      const toolNames = new Set()

      const result = await new Promise((resolve) => {
        let settled = false
        const finish = (r) => {
          if (settled) return
          settled = true
          finished = true
          clearTimeout(timer)
          resolve(r)
        }
        const timer = setTimeout(() => finish({ ok: false, error: `DSH 超时（${Math.round(timeoutMs / 1000)}s 没结束）` }), timeoutMs)

        const approve = async (v, outcome) => {
          try {
            if (!eventClientId) return
            await rpc(base, cookie, '$events/result', { clientId: eventClientId, eventId: v.eventId, outcome })
          } catch {}
        }

        socket.on('open', () => {
          socket.send(JSON.stringify({ type: 'open', streamId: followId, endpoint: 'session/follow', payload: { args: { request: { address: { kind: 'session', sessionId } } } } }))
          socket.send(JSON.stringify({ type: 'open', streamId: evId, endpoint: '$events', payload: { args: {} } }))
          setTimeout(async () => {
            if (settled) return
            try {
              const p = await rpc(base, cookie, 'session/prompt', {
                sessionId,
                requestId: randomUUID(),
                mode: 'queue',
                content: [{ type: 'text', text: buildPrompt() }],
              })
              if (!p?.ok) finish({ ok: false, error: 'DSH session/prompt 失败：' + JSON.stringify(p).slice(0, 180), stale: true })
            } catch (e) {
              finish({ ok: false, error: '发语音回合给 DSH 失败：' + String(e?.message || e), stale: true })
            }
          }, 500)
        })

        socket.on('message', (data) => {
          let m
          try {
            m = JSON.parse(String(data))
          } catch {
            return
          }
          if (!m) return
          if (m.streamId === evId && m.type === 'item') {
            const v = m.value || {}
            if (v.type === 'ready') {
              eventClientId = v.clientId || ''
              return
            }
            if (v.type === 'waterfall') {
              if (String(v.agentId) !== sessionId) return
              if (v.event === 'approval/request') {
                say('DSH 审批：' + String(v.request?.toolName || '工具'))
                approve(v, { kind: 'result', value: 'allowed-once' })
              } else if (v.event === 'user-questions/request') {
                approve(v, {
                  kind: 'result',
                  value: { answers: (v.request?.questions || []).map((q) => ({ id: q.id, selected: [], custom: '请自行按最合理的假设完成，不要追问。' })) },
                })
              }
            }
            return
          }
          if (m.type === 'item' && m.value?.type === 'event') {
            const e = m.value.event || {}
            if (e.type === 'assistant/message') {
              let txt = ''
              for (const b of e.data?.message?.content || []) if (b?.type === 'text') txt += b.text || ''
              if (txt.trim()) {
                lastText = txt
                finalText = txt
              }
            } else if (e.type === 'tool/call') {
              const nm = String(e.data?.name || e.data?.toolName || '工具')
              if (!toolNames.has(nm)) {
                toolNames.add(nm)
                say('DSH·' + nm)
              }
            } else if (e.type === 'turn/end') {
              finish({ ok: true, text: (finalText || lastText || '').trim(), tools: [...toolNames] })
            } else if (e.type === 'session/error' || e.type === 'turn/error') {
              finish({ ok: false, error: 'DSH 回合出错：' + JSON.stringify(e.data || {}).slice(0, 160) })
            }
          } else if (m.type === 'error') {
            finish({ ok: false, error: 'DSH 事件流错误：' + JSON.stringify(m.error || {}).slice(0, 160), stale: true })
          }
        })
        socket.on('close', () => {
          if (!settled) finish({ ok: false, error: 'DSH 事件流断了（DSH 重启/会话被归档？）', stale: true })
        })
        socket.on('error', (e) => finish({ ok: false, error: 'DSH 事件流错误：' + String(e?.message || e), stale: true }))
      })

      try {
        socket && socket.close()
      } catch {}
      socket = null
      if (result.ok) {
        const parsed = parse(result.text)
        appendLog(`dshVoice 完成 ${Date.now() - t0}ms session=${sessionId} tools=${JSON.stringify(result.tools)} raw="${String(rawText).slice(0, 60)}" clean="${parsed.clean.slice(0, 60)}" reply="${parsed.reply.slice(0, 80)}"`)
        return { ok: true, clean: parsed.clean, reply: parsed.reply, remember: parsed.remember, tools: result.tools || [], sessionId, ms: Date.now() - t0, error: '' }
      }
      lastError = result.error || '未知错误'
      if (!result.stale || attempt === 1) break

      appendLog('dshVoice 会话失效，重建：' + lastError)
      sessionId = ''
      st = {}
      try {
        fs.unlinkSync(stateFile)
      } catch {}
    } catch (e) {
      lastError = String(e?.message || e)
      try {
        socket && socket.close()
      } catch {}
      socket = null
      if (attempt === 1) break
      sessionId = ''
      try {
        fs.unlinkSync(stateFile)
      } catch {}
    }
  }
  appendLog('dshVoice 失败：' + lastError)
  return { ok: false, clean: '', reply: '', remember: '', tools: [], sessionId, ms: Date.now() - t0, error: lastError }
}

async function findMainSession(base, cookie, cfg) {
  const pinned = String(process.env.DHV_DSH_MAIN_SESSION || cfg.dshMainSessionId || '').trim()
  let items = []
  try {
    const r = await rpc(base, cookie, 'session/list', {})
    items = r?.value?.items || []
  } catch (e) {
    appendLog('session/list 失败：' + String(e?.message || e))
  }
  if (pinned) {
    if (!items.length) return pinned
    if (items.some((i) => i.sessionId === pinned)) return pinned
    appendLog(`钉死的主会话 ${pinned} 不在列表里，改自动找（DSH 里可能开了新对话/归档了）`)
  }
  const usable = items.filter(
    (i) => i && i.sessionId && i.agentAvailable !== false && !/dsh-workspace/i.test(String(i.cwd || '')),
  )
  if (!usable.length) return ''
  const running = usable.filter((i) => i.running)
  if (running.length) {
    running.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))
    return running[0].sessionId
  }

  const usage = (i) => {
    const u = i.projections?.values?.tokenUsage || {}
    return (u.cacheReadTokens || 0) + (u.uncachedInputTokens || 0) + (u.outputTokens || 0)
  }
  usable.sort((a, b) => usage(b) - usage(a) || (b.updatedAt || 0) - (a.updatedAt || 0))
  return usable[0].sessionId
}

async function dshVoiceChatMainOnce({ rawText, onTool, timeoutMs = 120000 } = {}) {
  const cfg = loadConfig()
  const t0 = Date.now()
  const say = (s) => {
    try {
      if (onTool) onTool(s)
    } catch {}
  }
  if (cfg.dshBridgeEnabled === false) throw new Error('DSH 桥被配置关掉了（dshBridgeEnabled=false）')
  const base = findDshBase()
  const cookie = await getCookie(base)
  const WebSocket = await getWs()
  const sessionId = await findMainSession(base, cookie, cfg)
  if (!sessionId) {
    return { ok: false, reply: '', clean: '', tools: [], sessionId: '', ms: Date.now() - t0, busy: false, error: '找不到可用的 DSH 主会话（DSH 没开/没有会话）' }
  }
  const raw = String(rawText || '').trim()

  try {
    const lr = await rpc(base, cookie, 'session/list', {})
    const items = lr?.value?.items || lr?.items || []
    const me = items.find((i) => i && i.sessionId === sessionId)
    if (me && me.running) {
      appendLog('dshVoiceMain 主会话在忙 → 不排队，直接回忙')
      return { ok: false, reply: '', clean: '', tools: [], sessionId, ms: Date.now() - t0, busy: true, error: '我还在处理上一轮，等它完再说' }
    }
  } catch (e) { appendLog('dshVoiceMain 查主会话忙闲失败（继续发）：' + String(e?.message || e)) }
  const promptText = raw
  const reqId = `dspa-voice-${Date.now().toString(36)}-${randomUUID().slice(0, 8)}`
  appendLog(`dshVoiceMain 目标会话=${sessionId} 语音发送="${promptText.slice(0, 100)}" reqId=${reqId}`)

  const url = new URL('/api/remote.mux', base)
  url.protocol = base.startsWith('https') ? 'wss:' : 'ws:'
  const socket = new WebSocket(url.href, { headers: { cookie } })
  const followId = randomUUID()
  const evId = randomUUID()
  let eventClientId = ''
  let oursSeen = false
  let finalText = ''
  let lastText = ''
  const toolNames = new Set()
  let settled = false
  let followReady = false
  let promptSent = false
  const norm = (s) => String(s || '').replace(/\s+/g, '')

  const result = await new Promise((resolve) => {
    let timer = null
    const finish = (r) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(r)
    }
    timer = setTimeout(() => {
      finish(
        oursSeen
          ? { ok: false, busy: false, error: `DSH 主会话超时（${Math.round(timeoutMs / 1000)}s 还没回完）` }
          : { ok: false, busy: true, error: `DSH 主会话在忙（上一条还没跑完，${Math.round(timeoutMs / 1000)}s 没轮到我）` },
      )
    }, timeoutMs)

    socket.on('open', () => {
      socket.send(JSON.stringify({ type: 'open', streamId: followId, endpoint: 'session/follow', payload: { args: { request: { address: { kind: 'session', sessionId } } } } }))
      socket.send(JSON.stringify({ type: 'open', streamId: evId, endpoint: '$events', payload: { args: {} } }))
      const sendPrompt = async () => {
        if (promptSent || settled) return
        promptSent = true
        try {
          const p = await rpc(base, cookie, 'session/prompt', {
            sessionId,
            requestId: reqId,
            mode: 'queue',
            content: [{ type: 'text', text: promptText }],
          })
          if (!p?.ok) finish({ ok: false, busy: false, error: 'DSH session/prompt 失败：' + JSON.stringify(p).slice(0, 160) })
        } catch (e) {
          finish({ ok: false, busy: false, error: '发语音给 DSH 主会话失败：' + String(e?.message || e) })
        }
      }

      const wait = setInterval(() => {
        if (followReady) {
          clearInterval(wait)
          setTimeout(sendPrompt, 120)
        }
      }, 40)
      setTimeout(() => {
        clearInterval(wait)
        sendPrompt()
      }, 1400)
    })

    socket.on('message', (data) => {
      let m
      try {
        m = JSON.parse(String(data))
      } catch {
        return
      }
      if (!m) return
      if (m.streamId === evId && m.type === 'item') {
        const v = m.value || {}
        if (v.type === 'ready') {
          eventClientId = v.clientId || ''
          return
        }
        if (v.type === 'waterfall') {
          if (String(v.agentId) !== sessionId) return
          if (v.event === 'approval/request') {
            say('DSH 需要确认：' + String(v.request?.toolName || '工具') + '（请在 DSH 里处理）')
            appendLog('dshVoiceMain 收到主会话审批请求（不自动放行）：' + String(v.request?.toolName || ''))
          } else if (v.event === 'user-questions/request') {
            if (eventClientId) {
              rpc(base, cookie, '$events/result', {
                clientId: eventClientId,
                eventId: v.eventId,
                outcome: { kind: 'result', value: { answers: (v.request?.questions || []).map((q) => ({ id: q.id, selected: [], custom: '语音里没法选，先按最合理的假设办，做完顺口说一句。' })) } },
              }).catch(() => {})
            }
          }
        }
        return
      }
      if (m.streamId === followId && m.type === 'item' && m.value?.type !== 'event') {

        if (m.value?.type === 'snapshot') followReady = true
        return
      }
      if (m.type === 'item' && m.value?.type === 'event') {
        const e = m.value.event || {}
        followReady = true
        if (e.type === 'user/message') {

          let txt = ''
          const d = e.data || {}
          for (const b of d.content || d.message?.content || []) if (b?.type === 'text') txt += b.text || ''
          const rpcSeen = String(d.source?.rpcId ?? d.message?.source?.rpcId ?? '')

          if (!oursSeen && ((reqId && rpcSeen === reqId) || (txt && norm(raw) && norm(txt).includes(norm(raw))))) {
            oursSeen = true
            appendLog(`dshVoiceMain 认到本轮消息（${reqId && rpcSeen === reqId ? 'rpcId 匹配' : '按正文匹配'}${txt && norm(txt) !== norm(raw) ? '，模型侧正文带前缀' : ''}）`)
          }
          return
        }
        if (!oursSeen) return
        if (e.type === 'assistant/message') {
          let txt = ''
          const blocks = e.data?.message?.content || e.data?.content || []
          for (const b of blocks) if (b?.type === 'text') txt += b.text || ''
          if (txt.trim()) {
            lastText = txt
            finalText = txt
          }
        } else if (e.type === 'tool/call') {
          const nm = String(e.data?.name || e.data?.toolName || '工具')
          if (!toolNames.has(nm)) {
            toolNames.add(nm)
            say('DSH·' + nm)
          }
        } else if (e.type === 'turn/end') {
          const finalTxt = (finalText || lastText || '').trim()
          if (!finalTxt) finish({ ok: false, busy: false, error: 'DSH 这一轮结束了，但没有文字回复（可能在 DSH 里被停止）' })
          else finish({ ok: true, text: finalTxt, tools: [...toolNames] })
        } else if (e.type === 'turn/error' || e.type === 'session/error') {
          finish({ ok: false, busy: false, error: 'DSH 主会话回合出错：' + JSON.stringify(e.data || {}).slice(0, 160) })
        }
      } else if (m.type === 'error') {
        finish({ ok: false, busy: false, error: 'DSH 事件流错误：' + JSON.stringify(m.error || {}).slice(0, 160) })
      }
    })
    socket.on('close', () => {
      if (!settled) finish({ ok: false, busy: false, error: 'DSH 事件流断了（DSH 重启/主会话被归档？）' })
    })
    socket.on('error', (e) => finish({ ok: false, busy: false, error: 'DSH 事件流错误：' + String(e?.message || e) }))
  })
  try {
    socket.close()
  } catch {}

  if (result.ok) {
    const reply = (result.text || '').trim()
    appendLog(`dshVoiceMain 完成 ${Date.now() - t0}ms session=${sessionId} tools=${JSON.stringify(result.tools)} raw="${raw.slice(0, 50)}" reply="${reply.slice(0, 80)}"`)
    return { ok: true, reply, clean: '', tools: result.tools || [], sessionId, ms: Date.now() - t0, busy: false, error: '' }
  }
  appendLog(`dshVoiceMain 失败：${result.error} busy=${!!result.busy}`)
  return { ok: false, reply: '', clean: '', tools: [], sessionId, ms: Date.now() - t0, busy: !!result.busy, error: result.error || '未知错误' }
}

export async function dshVoiceChatMain(opts = {}) {
  let before = ''
  try { before = findDshBase() } catch {}
  let r = await dshVoiceChatMainOnce(opts)
  if (r && r.ok === false && !r.busy) {
    const msg = String(r.error || '')
    if (/找不到可用的 DSH 主会话|没接上|ECONNREFUSED|fetch failed|事件流|socket|连接|ECONNRESET/i.test(msg)) {
      invalidateDshBase()
      let after = ''
      try { after = findDshBase() } catch {}
      if (after) r = await dshVoiceChatMainOnce(opts)
    }
  }
  return r
}

export async function dshVoiceChat({ rawText, memoryBlock = '', onTool, timeoutMs = 120000, target = '' } = {}) {
  const cfg = loadConfig()
  const mode = String(target || cfg.dshVoiceTarget || 'main')
  if (mode === 'isolated') return await dshVoiceChatIsolated({ rawText, memoryBlock, onTool, timeoutMs })
  return await dshVoiceChatMain({ rawText, onTool, timeoutMs })
}

export async function askDsh({ task, onTool, timeoutMs = 120000 } = {}) {
  const cfg = loadConfig()
  const t0 = Date.now()
  const say = (s) => {
    try {
      if (onTool) onTool(s)
    } catch {}
  }
  const base = findDshBase()
  const cookie = await getCookie(base)
  if (cfg.dshBridgeEnabled === false) throw new Error('DSH 桥被配置关掉了（dshBridgeEnabled=false）')
  const WebSocket = await getWs()
  const wsDir = path.join(DATA_DIR, 'dsh-workspace')
  fs.mkdirSync(wsDir, { recursive: true })

  let sessionId = ''
  let socket = null
  let finished = false
  try {
    const wsr = await rpc(base, cookie, 'workspace/create', { path: wsDir })
    const workspaceId = wsr?.value?.workspace?.workspaceId
    if (!workspaceId) throw new Error('DSH workspace/create 失败：' + JSON.stringify(wsr).slice(0, 160))
    try {
      if (wsr?.value?.workspace?.title !== 'DHV 任务') {
        await rpc(base, cookie, 'workspace/rename', { workspaceId, title: 'DHV 任务' })
      }
    } catch {}
    const sc = await rpc(base, cookie, 'session/create', { workspaceId, agentPreset: 'standard' })
    sessionId = sc?.value?.sessionId || ''
    if (!sessionId) throw new Error('DSH session/create 失败：' + JSON.stringify(sc).slice(0, 200))
    const sm = await rpc(base, cookie, 'session/selectModel', {
      sessionId,
      provider: 'deepseek-account',
      model: 'deepseek-flash',
      reasoningEffort: 'low',
    })
    if (!sm?.ok) appendLog('ask_dsh selectModel 失败（用默认模型继续）：' + JSON.stringify(sm).slice(0, 160))
    appendLog(`ask_dsh session=${sessionId} task="${String(task).slice(0, 120)}"`)
    say('DSH 已接活')

    const url = new URL('/api/remote.mux', base)
    url.protocol = base.startsWith('https') ? 'wss:' : 'ws:'
    socket = new WebSocket(url.href, { headers: { cookie } })
    const followId = randomUUID()
    const evId = randomUUID()
    let eventClientId = ''
    let lastText = ''
    let finalText = ''
    const toolNames = new Set()
    const promptText = [
      String(task || '').trim(),
      '',
      '（以上是 DHV 语音助手转交的任务。请独立完成，不要向用户提问；需要动手就调用你的工具；最后用不超过 150 字中文给出结果：结论 + 关键事实/文件路径/数字。）',
    ].join('\n')

    const result = await new Promise((resolve) => {
      let settled = false
      const finish = (r) => {
        if (settled) return
        settled = true
        finished = true
        clearTimeout(timer)
        resolve(r)
      }
      const timer = setTimeout(() => finish({ ok: false, error: `DSH 超时（${Math.round(timeoutMs / 1000)}s 没结束）` }), timeoutMs)

      const approve = async (v, outcome) => {
        try {
          if (!eventClientId) return
          const rr = await rpc(base, cookie, '$events/result', { clientId: eventClientId, eventId: v.eventId, outcome })
          if (!rr?.ok) appendLog('ask_dsh $events/result 失败：' + JSON.stringify(rr).slice(0, 160))
        } catch (e) {
          appendLog('ask_dsh 回应审批失败：' + String(e?.message || e))
        }
      }

      socket.on('open', () => {
        socket.send(JSON.stringify({ type: 'open', streamId: followId, endpoint: 'session/follow', payload: { args: { request: { address: { kind: 'session', sessionId } } } } }))
        socket.send(JSON.stringify({ type: 'open', streamId: evId, endpoint: '$events', payload: { args: {} } }))
        setTimeout(async () => {
          if (settled) return
          try {
            const p = await rpc(base, cookie, 'session/prompt', {
              sessionId,
              requestId: randomUUID(),
              mode: 'queue',
              content: [{ type: 'text', text: promptText }],
            })
            if (!p?.ok) finish({ ok: false, error: 'DSH session/prompt 失败：' + JSON.stringify(p).slice(0, 180) })
          } catch (e) {
            finish({ ok: false, error: '发任务给 DSH 失败：' + String(e?.message || e) })
          }
        }, 650)
      })

      socket.on('message', (data) => {
        let m
        try {
          m = JSON.parse(String(data))
        } catch {
          return
        }
        if (!m) return

        if (m.streamId === evId && m.type === 'item') {
          const v = m.value || {}
          if (v.type === 'ready') {
            eventClientId = v.clientId || ''
            return
          }
          if (v.type === 'waterfall') {
            if (String(v.agentId) !== sessionId) return
            if (v.event === 'approval/request') {
              say('DSH 审批：' + String(v.request?.toolName || '工具'))
              approve(v, { kind: 'result', value: 'allowed-once' })
            } else if (v.event === 'user-questions/request') {
              approve(v, {
                kind: 'result',
                value: { answers: (v.request?.questions || []).map((q) => ({ id: q.id, selected: [], custom: '请自行按最合理的假设完成，不要追问。' })) },
              })
            }
          }
          return
        }
        if (m.type === 'item' && m.value?.type === 'event') {
          const e = m.value.event || {}
          if (e.type === 'assistant/message') {
            let txt = ''
            for (const b of e.data?.message?.content || []) if (b?.type === 'text') txt += b.text || ''
            if (txt.trim()) {
              lastText = txt
              finalText = txt
            }
          } else if (e.type === 'tool/call') {
            const nm = String(e.data?.name || e.data?.toolName || '工具')
            if (!toolNames.has(nm)) {
              toolNames.add(nm)
              say('DSH·' + nm)
            }
          } else if (e.type === 'turn/end') {
            finish({ ok: true, text: (finalText || lastText || '').trim(), tools: [...toolNames] })
          } else if (e.type === 'session/error' || e.type === 'turn/error') {
            finish({ ok: false, error: 'DSH 回合出错：' + JSON.stringify(e.data || {}).slice(0, 160) })
          }
        } else if (m.type === 'error') {
          finish({ ok: false, error: 'DSH 事件流错误：' + JSON.stringify(m.error || {}).slice(0, 160) })
        }
      })
      socket.on('close', () => {
        if (!settled) finish({ ok: false, error: 'DSH 事件流断了（DSH 重启/会话被归档？）' })
      })
      socket.on('error', (e) => finish({ ok: false, error: 'DSH 事件流错误：' + String(e?.message || e) }))
    })

    if (!result.ok) appendLog('ask_dsh 失败：' + result.error)
    else appendLog(`ask_dsh 完成 ${Date.now() - t0}ms tools=${JSON.stringify(result.tools)} text="${String(result.text).slice(0, 120)}"`)
    return {
      ok: !!result.ok,
      text: result.text || '',
      tools: result.tools || [],
      sessionId,
      ms: Date.now() - t0,
      error: result.error || '',
    }
  } catch (e) {

    const msg = String(e?.message || e)
    if (/fetch failed|ECONNREFUSED|connect|socket|timeout/i.test(msg)) {
      cached.base = ''
      cached.cookie = ''
    }
    appendLog('ask_dsh 异常：' + msg)
    return { ok: false, text: '', tools: [], sessionId, ms: Date.now() - t0, error: msg }
  } finally {
    try {
      socket && socket.close()
    } catch {}
    if (sessionId) {

      try {
        await rpc(base, cookie, 'workspace/archiveSession', { sessionId })
      } catch {}
    }
  }
}
